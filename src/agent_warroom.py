"""
DemandSense AI — Cross-Functional Decision Hub
=============================================
Implements Option C: Specialized agents that collaborate like a cross-functional operations team.

Architecture:
  1. Demand Planner Agent   — Forecasts, trends, seasonality analysis
  2. Inventory Controller   — Stock levels, safety stock, reorder decisions
  3. Risk Analyst           — Financial quantification, scenario comparison
  4. Executive Synthesizer  — Combines all specialist outputs into unified directive

Author: Anshul Silhare
"""

import asyncio
import json
import logging
import re
from typing import Optional

from src import gemini_client
from src.gemini_client import ENGINE_GEMINI, ENGINE_RULES

logger = logging.getLogger("demandsense.warroom")

SPECIALIST_TIMEOUT_SECONDS = 50
SYNTHESIS_TIMEOUT_SECONDS = 30

SYNTHESIS_PROMPT = """You are the Executive Synthesizer in a cross-functional supply chain decision review.
Combine the three specialist reports into one plan. Use only numbers found in the reports or metrics.
Where a report and the calculated metrics disagree, use the calculated metrics.
Reply with exactly three numbered lines and nothing else:
1. **Procurement**: ...
2. **Production Scheduling**: ...
3. **Risk Mitigation**: ..."""

SPECIALISTS = {
    "demand_planner": {
        "role": "Demand Planner",
        "icon": "🔮",
        "system_prompt": """You are the Demand Planning specialist in a cross-functional supply chain decision review.
Your expertise: demand forecasting, trend analysis, seasonality patterns, festival impact.
Focus strictly on demand-side metrics. Be concise with specific numbers.""",
        "tools": ["run_demand_forecast", "get_upcoming_festivals", "list_available_skus"],
    },
    "inventory_controller": {
        "role": "Inventory Controller",
        "icon": "📦",
        "system_prompt": """You are the Inventory Controller specialist in a cross-functional supply chain decision review.
Your expertise: warehouse stock levels, safety stock, reorder points, days of supply, PO timing.
Focus strictly on inventory coverage and replenishment. Be concise with specific quantities and dates.""",
        "tools": ["check_inventory_status", "list_available_skus"],
    },
    "risk_analyst": {
        "role": "Risk Analyst",
        "icon": "💰",
        "system_prompt": """You are the Risk Analyst specialist in a cross-functional supply chain decision review.
Your expertise: financial risk quantification, revenue at risk, holding costs, scenario comparison.
Focus strictly on rupee financial implications (₹ INR). Quantify everything in ₹.""",
        "tools": ["check_inventory_status", "run_whatif_scenario"],
    },
}


class MultiAgentWarRoom:
    """
    Orchestrates multiple specialist agents to collaboratively analyze
    a supply chain query, then synthesizes their outputs.
    """

    def __init__(self, tools, api_key: Optional[str] = None):
        self.tools = tools
        self._explicit_key = api_key

    async def analyze(self, query: str, session_context: dict = None) -> dict:
        session_context = session_context or {}
        api_key = gemini_client.get_api_key(self._explicit_key)

        specialist_reports = await asyncio.gather(*[
            self._run_specialist(spec_id, spec, query, session_context, api_key)
            for spec_id, spec in SPECIALISTS.items()
        ])

        synthesis = self._synthesize_reports(query, specialist_reports)
        synthesis_engine = ENGINE_RULES
        # If no specialist reached Gemini, the summary call would fail as well.
        if any(r["engine"] == ENGINE_GEMINI for r in specialist_reports):
            try:
                synthesis = await asyncio.wait_for(
                    self._synthesize_with_gemini(api_key, query, specialist_reports),
                    timeout=SYNTHESIS_TIMEOUT_SECONDS,
                )
                synthesis_engine = ENGINE_GEMINI
            except Exception as e:
                logger.error(f"[WarRoom] Summary: Gemini not used: {gemini_client.describe_error(e, api_key)}. Using the rule-based summary.")

        engines = {r["engine"] for r in specialist_reports} | {synthesis_engine}
        return {
            "query": query,
            "specialist_reports": specialist_reports,
            "synthesis": synthesis,
            "synthesis_engine": synthesis_engine,
            "tools_called": sorted({t for r in specialist_reports for t in r["tools_called"]}),
            "engine": engines.pop() if len(engines) == 1 else "mixed",
        }

    async def _run_specialist(self, spec_id, spec, query, session_context, api_key) -> dict:
        # The rule-based report is always built: its metrics are the calculated
        # figures on the card, whoever writes the text.
        report = self._run_offline_specialist(spec_id, spec, query, session_context)
        report["engine"] = ENGINE_RULES
        if not api_key:
            return report
        try:
            result = await asyncio.wait_for(
                self._run_gemini_specialist(api_key, spec, query, session_context),
                timeout=SPECIALIST_TIMEOUT_SECONDS,
            )
        except Exception as e:
            logger.error(f"[WarRoom] {spec['role']}: Gemini not used: {gemini_client.describe_error(e, api_key)}. Using the rule-based report.")
            return report
        report.update(
            analysis=result["text"],
            steps=result["steps"],
            tools_called=result["tools_called"],
            engine=ENGINE_GEMINI,
        )
        return report

    async def _run_gemini_specialist(self, api_key, spec, query, session_context):
        context = (
            f"[Context: SKU={session_context.get('sku_id', 'SKU001')}, "
            f"Stock={session_context.get('current_stock', 1500)} units] "
        )
        return await gemini_client.run_with_tools(
            api_key=api_key,
            system_prompt=spec["system_prompt"] + "\nUse your tools to get the numbers. Answer in at most 4 short bullet points.",
            message=context + query,
            registry=self.tools,
            tool_names=spec["tools"],
            max_steps=4,
        )

    async def _synthesize_with_gemini(self, api_key, query, reports) -> str:
        evidence = "\n\n".join(
            f"## {r['role']}\n{r['analysis']}\nCalculated metrics: {json.dumps(r.get('metrics', {}), ensure_ascii=False)}"
            for r in reports
        )
        return await gemini_client.generate_text(api_key, SYNTHESIS_PROMPT, f"Question: {query}\n\n{evidence}")

    def _run_offline_specialist(self, spec_id, spec, query, session_context=None):
        session_context = session_context or {}
        skus = re.findall(r'SKU\d{3}', query.upper())
        target_sku = skus[0] if skus else session_context.get("sku_id", "SKU001")
        stock = session_context.get("current_stock", 1500)

        tools_called = []
        metrics = {}

        if spec_id == "demand_planner":
            fc_raw = self.tools.call("run_demand_forecast", {"sku_id": target_sku})
            tools_called.append("run_demand_forecast")
            fc = json.loads(fc_raw) if isinstance(fc_raw, str) else fc_raw

            fest_raw = self.tools.call("get_upcoming_festivals", {"days_ahead": 60})
            tools_called.append("get_upcoming_festivals")
            fest = json.loads(fest_raw) if isinstance(fest_raw, str) else fest_raw

            upcoming_str = ""
            fest_list = fest.get("festivals", [])
            upcoming_festival = None
            if fest_list:
                top_f = fest_list[0]
                upcoming_str = f" Approaching festival **{top_f['festival_name']}** in {top_f['days_until']} days will create an expected surge ({top_f['demand_impact']})."
                upcoming_festival = {
                    "name": top_f.get("festival_name", ""),
                    "days_until": top_f.get("days_until", 0),
                    "demand_impact": top_f.get("demand_impact", ""),
                }

            analysis = (
                f"**Demand Forecast & Seasonality ({target_sku}):**\n"
                f"- **Winning Auto-ML Model:** **{fc.get('winning_model', 'XGBoost')}** (MAPE: **{fc.get('mape_pct', 0):.2f}%**)\n"
                f"- **30-Day Forward Demand:** **{int(fc.get('total_30d_forecast_units', 0)):,} units** (Avg: **{fc.get('avg_daily_forecast', 0):.1f} units/day**)\n"
                f"- **Trajectory:** **{fc.get('forecast_trend', 'stable').capitalize()}**.{upcoming_str}"
            )

            metrics = {
                "winning_model": fc.get("winning_model", "XGBoost"),
                "mape_pct": round(fc.get("mape_pct", 0), 2),
                "total_30d_forecast_units": int(fc.get("total_30d_forecast_units", 0)),
                "avg_daily_forecast": round(fc.get("avg_daily_forecast", 0), 1),
                "forecast_trend": fc.get("forecast_trend", "stable"),
                "upcoming_festival": upcoming_festival,
            }

        elif spec_id == "inventory_controller":
            inv_raw = self.tools.call("check_inventory_status", {"sku_id": target_sku, "current_stock": stock})
            tools_called.append("check_inventory_status")
            inv = json.loads(inv_raw) if isinstance(inv_raw, str) else inv_raw

            dos = inv.get("days_of_supply", 0)
            ss = inv.get("safety_stock_units", 0)
            rop = inv.get("reorder_point_units", 0)
            po_qty = inv.get("recommended_po_qty_units", 0)
            po_val = inv.get("recommended_po_value_inr", 0)
            status = inv.get("po_trigger_status", "STABLE")

            analysis = (
                f"**Inventory Coverage & Procurement ({target_sku}):**\n"
                f"- **Current Warehouse Stock:** **{stock:,} units** (**{dos} Days of Supply**)\n"
                f"- **Safety Stock Required ($SS$):** **{ss:,} units** | **Reorder Point ($ROP$):** **{rop:,} units**\n"
                f"- **Procurement Status:** **{status}** → Immediate PO recommendation for **{po_qty:,} units**."
            )

            metrics = {
                "current_stock": stock,
                "days_of_supply": round(float(dos), 1),
                "safety_stock_units": int(ss),
                "reorder_point_units": int(rop),
                "recommended_po_qty_units": int(po_qty),
                "recommended_po_value_inr": round(float(po_val), 2),
                "po_trigger_status": status,
            }

        elif spec_id == "risk_analyst":
            inv_raw = self.tools.call("check_inventory_status", {"sku_id": target_sku, "current_stock": stock})
            tools_called.append("check_inventory_status")
            inv = json.loads(inv_raw) if isinstance(inv_raw, str) else inv_raw

            risk_inr = inv.get("revenue_at_risk_inr", 0)
            po_val = inv.get("recommended_po_value_inr", 0)
            stockout_units = inv.get("stockout_risk_units", 0)

            analysis = (
                f"**Rupee Financial Risk Assessment ({target_sku}):**\n"
                f"- **Projected Revenue at Risk:** **₹{risk_inr:,.2f}** ({stockout_units:,} units at risk)\n"
                f"- **Required Capital Outlay:** **₹{po_val:,.2f}** for replenishment PO\n"
                f"- **ROI on Action:** Acting now preserves **₹{risk_inr:,.2f}** in gross margin against holding cost of <₹5,000."
            )

            metrics = {
                "revenue_at_risk_inr": round(float(risk_inr), 2),
                "required_capital_outlay_inr": round(float(po_val), 2),
                "stockout_risk_units": int(stockout_units),
                "holding_cost_inr": 5000,
            }

        return {
            "specialist_id": spec_id,
            "role": spec["role"],
            "icon": spec["icon"],
            "analysis": analysis,
            "metrics": metrics,
            "steps": [],
            "tools_called": tools_called,
        }

    def _synthesize_reports(self, query, reports):
        """Build a dynamic executive synthesis from the specialist reports' metrics."""
        # Extract key metrics from specialist reports for dynamic synthesis
        demand_m = {}
        inv_m = {}
        risk_m = {}
        for r in reports:
            m = r.get("metrics", {})
            if r.get("specialist_id") == "demand_planner":
                demand_m = m
            elif r.get("specialist_id") == "inventory_controller":
                inv_m = m
            elif r.get("specialist_id") == "risk_analyst":
                risk_m = m

        po_qty = inv_m.get("recommended_po_qty_units", 0)
        po_val = inv_m.get("recommended_po_value_inr", 0)
        status = inv_m.get("po_trigger_status", "STABLE")
        model = demand_m.get("winning_model", "Auto-ML")
        risk_inr = risk_m.get("revenue_at_risk_inr", 0)

        # Build dynamic actions
        actions = []
        if po_qty > 0:
            actions.append(f"1. **Procurement**: Authorize immediate PO for **{po_qty:,} units** (₹{po_val:,.0f}) — status: **{status}**.")
        else:
            actions.append(f"1. **Procurement**: No immediate PO required — stock coverage is healthy.")
        actions.append(f"2. **Production Scheduling**: Align daily burn rates with the **{model}** forecast trajectory.")
        if risk_inr > 0:
            actions.append(f"3. **Risk Mitigation**: Release capital outlay to protect **₹{risk_inr:,.0f}** in revenue-at-risk.")
        else:
            actions.append(f"3. **Risk Mitigation**: No significant financial risk identified — maintain current procurement cadence.")

        lines = [
            "### 🏛️ Unified SCM Directive & Action Plan",
            "**Consensus Action Plan:**",
        ] + actions
        return "\n".join(lines)


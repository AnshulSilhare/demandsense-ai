"""
DemandSense AI: product review on the Ask screen
================================================
Three short views of one product (demand, stock, money) and one summary. Gemini writes the
text if it is available, otherwise fixed rules do. The numbers always come from the tools.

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
1. **Order**: ...
2. **Stock**: ...
3. **Money**: ...
Simple English, one sentence each. Never call sales value profit or margin."""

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
        session_context = session_context if isinstance(session_context, dict) else {}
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
        sku, plan = self._target(query, session_context)
        context = (
            f"[Product {sku}, {plan['current_stock']} units in stock, delivery {plan['lead_time_days']} days, "
            f"service level {plan['service_level']}, region {plan['region']}] "
        )
        return await gemini_client.run_with_tools(
            api_key=api_key,
            system_prompt=spec["system_prompt"] + "\nUse your tools to get the numbers. Answer in at most 4 short bullet points.",
            message=context + query,
            registry=self.tools,
            tool_names=spec["tools"],
            max_steps=4,
            defaults={**plan, "sku_id": sku},
        )

    async def _synthesize_with_gemini(self, api_key, query, reports) -> str:
        evidence = "\n\n".join(
            f"## {r['role']}\n{r['analysis']}\nCalculated metrics: {json.dumps(r.get('metrics', {}), ensure_ascii=False)}"
            for r in reports
        )
        return await gemini_client.generate_text(api_key, SYNTHESIS_PROMPT, f"Question: {query}\n\n{evidence}")

    @staticmethod
    def _target(query, session_context):
        """The product named in the question, else the one on the page, plus the page's settings."""
        from src.agent_tools import get_product, page_settings
        named = re.search(r"SKU\d{3}", query.upper())
        sku = named.group(0) if named else session_context.get("sku_id") or "SKU001"
        return get_product(sku)["sku_id"], page_settings(session_context)

    def _run_offline_specialist(self, spec_id, spec, query, session_context=None):
        from src.chat_answers import METHOD_LABEL, day, num, rupees

        sku, plan = self._target(query, session_context or {})

        def use(tool, **args):
            data = json.loads(self.tools.call(tool, {"sku_id": sku, **args}))
            if "error" in data:
                raise RuntimeError(data["error"])
            return data

        if spec_id == "demand_planner":
            tools_called = ["run_demand_forecast", "get_upcoming_festivals"]
            fc = use("run_demand_forecast", region=plan["region"])
            festivals = [f for f in use("get_upcoming_festivals")["festivals"] if f["demand_multiplier"] != 1]
            method = METHOD_LABEL.get(fc["winning_model"], fc["winning_model"])
            analysis = (
                f"- Expected sales: **{num(fc['total_30d_forecast_units'])} units** in 30 days, after {num(fc['sold_last_30_days_units'])} in the last 30\n"
                f"- Method: {method}, {fc['mape_pct']:.1f}% average error"
            )
            if festivals:
                f = festivals[0]
                analysis += f"\n- {f['festival_name']} on {day(f['date'])}: sales ×{f['demand_multiplier']:.2f} at the peak"
            metrics = {
                "winning_model": fc["winning_model"],
                "mape_pct": round(fc["mape_pct"], 2),
                "total_30d_forecast_units": fc["total_30d_forecast_units"],
                "avg_daily_forecast": round(fc["avg_daily_forecast"], 1),
                "forecast_trend": fc["forecast_trend"],
                "upcoming_festival": festivals[0] if festivals else None,
            }
        else:
            tools_called = ["check_inventory_status"]
            inv = use("check_inventory_status", **plan)
            out, order = inv["runs_out_date"], inv["recommended_po_qty_units"]
            if spec_id == "inventory_controller":
                analysis = (
                    f"- **{num(inv['current_stock'])} units** in stock, enough for {inv['days_of_supply']:g} days\n"
                    f"- {'Runs out on ' + day(out) if out else 'Does not run out before ' + day(inv['forecast_end'])}\n"
                    f"- {'Order **' + num(order) + ' units**' if order else 'No order needed yet'}"
                )
                metrics = {k: inv[k] for k in (
                    "current_stock", "days_of_supply", "safety_stock_units", "reorder_point_units", "recommended_po_qty_units",
                    "recommended_po_value_inr", "po_trigger_status", "runs_out_date", "reaches_reorder_point_date", "forecast_start", "forecast_end")}
            else:
                short = inv["stockout_risk_units"]
                analysis = (
                    f"- Order value: **{rupees(inv['recommended_po_value_inr'])}** at the selling price\n"
                    f"- {num(short) + ' units short in 30 days without an order' if short else 'No units short in the next 30 days'}"
                )
                metrics = {
                    "revenue_at_risk_inr": inv["revenue_at_risk_inr"],
                    "required_capital_outlay_inr": inv["recommended_po_value_inr"],
                    "stockout_risk_units": short,
                    "holding_cost_inr": inv["monthly_holding_cost_inr"],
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
        """Three plain lines from the calculated numbers."""
        from src.chat_answers import RuleAnswers, day, num, rupees

        m = {r["specialist_id"]: r["metrics"] for r in reports}
        inv, money = m["inventory_controller"], m["risk_analyst"]
        order, out, short = inv["recommended_po_qty_units"], inv["runs_out_date"], money["stockout_risk_units"]
        return "\n".join([
            f"1. **Order**: {num(order)} units {RuleAnswers.order_when(inv)}." if order else "1. **Order**: nothing needed yet.",
            f"2. **Stock**: runs out on {day(out)}, after {inv['days_of_supply']:g} days." if out else f"2. **Stock**: lasts until {day(inv['forecast_end'])} or longer.",
            f"3. **Money**: the order is worth {rupees(money['required_capital_outlay_inr'])}. Without it, {num(short)} units are missing, worth {rupees(money['revenue_at_risk_inr'])} in sales." if order and short
            else f"3. **Money**: the order is worth {rupees(money['required_capital_outlay_inr'])}." if order else "3. **Money**: nothing to spend now.",
        ])

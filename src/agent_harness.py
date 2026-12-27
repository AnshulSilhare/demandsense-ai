"""
DemandSense AI: the chat on the Ask screen
==========================================
Gemini answers first, with the tools in agent_tools.py. If Gemini is not available, fixed
rules answer (chat_questions.py reads the question, chat_answers.py writes the answer).
Both use the same tools and the same settings from the page, so the numbers are the same.

Author: Anshul Silhare
"""

import asyncio
import json
import logging
import time
from dataclasses import replace
from typing import Callable, Dict, List, Optional

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from src import gemini_client
from src.gemini_client import ENGINE_GEMINI, ENGINE_RULES

logger = logging.getLogger("demandsense.agent")

CHAT_TIMEOUT_SECONDS = 80   # whole answer, including all tool calls
MEMORY_TURNS = 6            # earlier questions and answers sent to Gemini
MAX_SESSIONS = 500          # visitors kept in memory
SESSION_HOURS = 2

SYSTEM_PROMPT = """You answer questions in DemandSense AI, a demo app that forecasts demand and plans stock for 20 everyday Indian products.
The reader is a planner who wants a decision, in simple English.

How to answer:
1. First line: the decision or the direct answer in one short sentence, as a Markdown heading (###).
2. Then at most 4 bullets with the numbers that matter, then 1 or 2 short sentences with the reason.
3. Under 120 words. No greeting, no emoji, no table unless products are compared.

Rules:
- Every number must come from a tool result in this chat. Call a tool before you state a number. Never estimate, round loosely or invent one.
- Use the numbers from the question in run_whatif_scenario. If a number is missing, ask for it.
- Use the page settings below (product, stock, delivery time, service level, region) unless the question names others.
- Questions about several or all products: rank_products or compare_products.
- SARIMAX in a question means the ARIMA method.
- ARIMA here is ARIMA(1,1,1): it predicts each day only from the days just before. Never say that ARIMA uses seasonality, weekly or cyclical patterns, festivals or other outside factors.
- Dates come from the tools. The forecast covers only the 30 days given below.
- Write numbers the Indian way (3,32,381) and money with the rupee sign.
- Never promise savings, service or accuracy that a tool did not return. Order value is at the selling price, not cost.
- The data is generated sample data, not a real company. Say so if someone asks.
- For anything other than demand, stock, orders, prices or how this app works, say in one sentence that you can only help with those."""


class ToolRegistry:
    """Dynamic tool registration and dispatching container."""

    def __init__(self):
        self._tools: Dict[str, Dict[str, Any]] = {}

    def register(self, name: str, description: str, parameters: dict):
        """Decorator to register a function as an agent tool."""
        def decorator(func: Callable):
            self._tools[name] = {
                "func": func,
                "description": description,
                "parameters": parameters,
            }
            return func
        return decorator

    def get_tool_schemas(self) -> List[dict]:
        """Return schema definitions compatible with Gemini / OpenAPI."""
        schemas = []
        for name, data in self._tools.items():
            schemas.append({
                "name": name,
                "description": data["description"],
                "parameters": data["parameters"]
            })
        return schemas

    def get_tool_names(self) -> List[str]:
        """Return list of registered tool names."""
        return list(self._tools.keys())

    def call(self, name: str, arguments: dict) -> str:
        """Execute a registered tool and return JSON string response."""
        if name not in self._tools:
            return json.dumps({"error": f"Tool '{name}' is not registered."})

        func = self._tools[name]["func"]
        try:
            result = func(**arguments)
            return json.dumps(result, default=str, ensure_ascii=False)
        except ValueError as e:      # a wrong product, region or festival: the text says what is allowed
            return json.dumps({"error": str(e)}, ensure_ascii=False)
        except Exception as e:
            logger.error(f"Error executing tool '{name}': {e}", exc_info=True)
            return json.dumps({"error": f"Execution failed for '{name}': {str(e)}"})

    def get_tools_description_text(self) -> str:
        """Return human-readable tool documentation."""
        lines = []
        for name, data in self._tools.items():
            lines.append(f"- **{name}**: {data['description']}")
        return "\n".join(lines)


class AgentHarness:
    """Answers chat questions and remembers each visitor's own conversation."""

    def __init__(self, tools: ToolRegistry, api_key: str = None, max_steps: int = 8):
        self.tools = tools
        self.max_steps = max_steps
        self._explicit_key = api_key
        self._sessions = {}   # visitor -> {"active_sku", "last", "chat", "seen"}

    def get_session(self, session_id: str) -> dict:
        """The memory of one visitor. Old visitors are forgotten."""
        now = time.time()
        for sid in [k for k, v in self._sessions.items() if now - v["seen"] > SESSION_HOURS * 3600]:
            del self._sessions[sid]
        if session_id not in self._sessions:
            if len(self._sessions) >= MAX_SESSIONS:
                del self._sessions[min(self._sessions, key=lambda k: self._sessions[k]["seen"])]
            self._sessions[session_id] = {"active_sku": None, "last": None, "chat": []}   # chat: (question, answer) pairs for Gemini
        self._sessions[session_id]["seen"] = now
        return self._sessions[session_id]

    def reset_memory(self, session_id: str):
        """Forget one visitor's conversation. Never touches anyone else's."""
        self._sessions.pop(session_id, None)

    async def run(self, user_query: str, session_context: dict = None, session_id: str = "default") -> dict:
        """Answer with Gemini. If that is not possible, answer with fixed rules."""
        from src.agent_tools import get_product, page_settings
        from src.chat_questions import understand

        context = session_context if isinstance(session_context, dict) else {}
        sess = self.get_session(session_id)
        question = understand(user_query)
        try:
            page_sku = get_product(context["sku_id"])["sku_id"] if context.get("sku_id") else None
        except ValueError:
            page_sku = None
        sku = question.products[0] if question.products else page_sku or sess["active_sku"]
        settings = page_settings(context)

        api_key = gemini_client.get_api_key(self._explicit_key)
        if api_key:
            try:
                res = await asyncio.wait_for(self._run_gemini_agent(api_key, user_query, sku, settings, sess), timeout=CHAT_TIMEOUT_SECONDS)
                sess["active_sku"] = res["active_sku"]
                return res
            except Exception as e:
                logger.error(f"[Agent Harness] Gemini not used: {gemini_client.describe_error(e, api_key)}. Giving a rule-based answer.")
        return self._run_rules(question, sku, page_sku, settings, sess)

    async def _run_gemini_agent(self, api_key: str, user_query: str, sku: Optional[str], settings: dict, sess: dict) -> dict:
        from src.agent_tools import forecast_window, get_product
        from config import SERVICE_LEVELS

        start, end = forecast_window()
        product = get_product(sku) if sku else None
        context_prompt = (
            f"[Page settings: product {product['sku_id'] + ' ' + product['name'] if product else 'none chosen'}, "
            f"{settings['current_stock']} units in stock, delivery {settings['lead_time_days']} days, "
            f"service level {settings['service_level']} ({SERVICE_LEVELS[settings['service_level']]['target_pct']:g}%), region {settings['region']}. "
            f"Forecast period: {start:%d %b %Y} to {end:%d %b %Y}.]\n\n"
        )
        result = await gemini_client.run_with_tools(
            api_key=api_key,
            system_prompt=SYSTEM_PROMPT,
            message=context_prompt + user_query,
            registry=self.tools,
            history=sess["chat"],
            max_steps=self.max_steps,
            defaults={**settings, **({"sku_id": sku} if sku else {})},
        )
        sess["chat"] = (sess["chat"] + [(user_query, result["text"])])[-MEMORY_TURNS:]
        used = [s["args"].get("sku_id") for s in result["steps"] if s["type"] == "tool_call" and s["args"].get("sku_id")]
        try:
            sku = get_product(used[-1])["sku_id"] if used and len(set(used)) == 1 else sku
        except ValueError:
            pass
        return {
            "answer": result["text"],
            "steps": result["steps"],
            "tools_called": result["tools_called"],
            "active_sku": sku,
            "engine": ENGINE_GEMINI,
        }

    def _run_rules(self, question, sku: Optional[str], page_sku: Optional[str], settings: dict, sess: dict) -> dict:
        from src.chat_answers import RuleAnswers, to_text

        # "What about chips?" repeats the last question for another product or region
        if question.kind == "follow_up":
            last = sess["last"]
            if last and (question.products or question.region):
                question.kind, question.changes, question.festival, question.days, question.month, question.term, question.method, question.category = (
                    last.kind, last.changes, last.festival, last.days, last.month, last.term, last.method, last.category)
                question.region = question.region or last.region
                question.stock = last.stock if question.stock is None else question.stock
                question.service = question.service or last.service
                if question.products and (question.kind == "compare" or question.kind.startswith("rank_") or question.kind == "festival_rank"):
                    question.kind = "summary"      # a list of products cannot be repeated for one product
                elif not question.products and (len(last.products) > 1 or not page_sku):
                    question.products = last.products
                    sku = last.products[0] if last.products else sku
            else:
                question.kind = "summary"

        plan = dict(settings)
        for key, value in (("region", question.region), ("current_stock", question.stock), ("service_level", question.service)):
            if value is not None:
                plan[key] = value

        rules = RuleAnswers(self.tools, question, sku, plan)
        card = {k: v for k, v in rules.answer().items() if v}
        active = sku if len(question.products) < 2 else page_sku or sku
        sess["active_sku"] = active
        if question.kind not in ("help", "thanks", "off_topic", "unclear", "unknown_product", "data", "list", "what_if_missing",
                                 "author", "cannot_order", "no_costs", "date"):
            sess["last"] = replace(question)
        return {
            "answer": to_text(card),
            "card": card,
            "kind": question.kind,
            "steps": rules.steps,
            "tools_called": rules.tools_called,
            "active_sku": active,
            "engine": ENGINE_RULES,
        }

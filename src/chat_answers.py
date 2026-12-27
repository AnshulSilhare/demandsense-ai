"""
DemandSense AI: writes chat answers without AI
==============================================
Used when Gemini is not available. Every answer is a small card:

    title   the decision or the direct answer, one sentence
    facts   up to three key numbers
    table   rows, only when things are compared
    why     one to three short sentences
    note    which settings were used
    asks    follow-up questions for the buttons under the answer

All numbers come from the tools in agent_tools.py. If a question cannot be answered, the
card says so instead of showing something else.

Author: Anshul Silhare
"""

import json
import re
from datetime import timedelta
from typing import Optional

import pandas as pd

from config import INDIAN_FESTIVALS, PRODUCTS
from src.agent_tools import SEASON_NAMES, forecast_window
from src.chat_questions import Question

NAMES = {p["sku_id"]: p["name"] for p in PRODUCTS}
PRICES = {p["sku_id"]: p["base_price"] for p in PRODUCTS}
REGION_LABEL = {"ALL": "all India", "NORTH": "North India", "SOUTH": "South India", "WEST": "West India",
                "EAST": "East India", "CENTRAL": "Central India"}
METHOD_LABEL = {"ExponentialSmoothing": "Holt-Winters", "MovingAverage_14d": "14-day moving average"}

# For questions about one forecast method: its name in the results, what it uses, which patterns it looks for,
# and why it can be less accurate. Checked against the code in src/forecasting.
_LIKELY = "That is the likely reason, because the sample data was made with such patterns."
_OTHERS = "Other methods here do more: Holt-Winters follows the weekly pattern, and Seasonal + festival regression uses weekdays, the time of year and festivals."
METHOD_FACTS = {
    "arima": {
        "id": "ARIMA",
        "uses": "It predicts each day only from the days just before.",
        "patterns": ("ARIMA does not look for weekly patterns, seasons or festivals",
                     ["This app uses ARIMA(1,1,1), which predicts each day only from the days just before.", _OTHERS]),
        "gap": ["ARIMA predicts each day only from the days just before. It does not look for weekly patterns, seasons or festivals.", _LIKELY],
    },
    "moving_average": {
        "id": "MovingAverage_14d",
        "uses": "It uses the last two weeks, with more weight on recent days.",
        "patterns": ("The 14-day moving average does not look for weekly patterns, seasons or festivals",
                     ["It averages the last two weeks, with more weight on recent days, and expects that same number on every day of the forecast.", _OTHERS]),
        "gap": ["The 14-day moving average expects the same number on every day. It does not look for weekly patterns, seasons or festivals.", _LIKELY],
    },
    "holt_winters": {
        "id": "ExponentialSmoothing",
        "uses": "It follows the level, the trend and the weekly pattern.",
        "patterns": ("Holt-Winters follows the weekly pattern, but not seasons or festivals",
                     ["It follows the level, the trend and a pattern that repeats every 7 days.",
                      "Seasonal + festival regression also uses the time of year and festivals."]),
        "gap": ["Holt-Winters follows the weekly pattern, but it does not look for seasons or festivals.", _LIKELY],
    },
    "xgboost": {
        "id": "XGBoost",
        "uses": "It learns from past sales, weekdays, seasons and festivals.",
        "patterns": ("XGBoost learns weekly patterns, seasons and festivals, but does not look ahead to the next festival",
                     ["It learns from past sales, weekdays, seasons and festivals.",
                      "When it forecasts, it updates the weekday and the month for each day. The festival information stays as it was on the last day of sales."]),
        "gap": ["When XGBoost forecasts, it updates the weekday and the month for each day. The festival information and most of the past sales it uses stay as they were on the last day of sales.",
                "That can be a reason, but the test shows only how big the gap is, not why."],
    },
    "regression": {
        "id": "Seasonal + festival regression",
        "uses": "It uses the trend, weekday, time of year, festivals and salary days.",
        "patterns": ("Seasonal + festival regression uses weekly patterns, the time of year and festivals",
                     ["It adds up the effects of trend, weekday, time of year, festivals and salary days."]),
        "gap": ["Seasonal + festival regression uses the trend, weekday, time of year, festivals and salary days.",
                "The test shows only how big the gap is, not why."],
    },
}
METHOD_USES = {m["id"]: m["uses"] for m in METHOD_FACTS.values()}

TERM_TEXT = {
    "safety_stock": ("Safety stock is extra stock for busy days or late deliveries", "It grows when daily sales jump around more, when delivery takes longer, or when you want a higher service level."),
    "reorder_point": ("The reorder point is the stock level at which you should place an order", "It covers the sales expected while you wait for the delivery, plus the safety stock."),
    "days_of_stock": ("Days of stock says how many days your stock lasts at the expected sales", "It is the units in stock divided by the average daily sales in the forecast."),
    "service_level": ("The service level is how often you want to have the product in stock while waiting for a delivery", "99% means that, in theory, stock runs short in 1 of 100 delivery periods. A higher level needs more safety stock."),
    "accuracy": ("MAPE is the average error of the forecast, in percent", "5% means the forecast was about 5% too high or too low on an average day of the test."),
    "lead_time": ("The delivery time is the number of days between placing an order and receiving it", "A longer delivery time means ordering earlier and keeping more safety stock."),
    "at_risk": ("Sales value at risk is what the missing units would have sold for", "It counts the units short in the next 30 days, or below the reorder point, at the selling price. It is not profit."),
    "sensitivity": ("Price sensitivity says how much demand reacts to a price change", "This app assumes -1.2: a 10% lower price lifts demand by 12%. That is an assumption, not measured from real customers."),
    "abc": ("ABC sorts products by how much of the total sales value they bring in", "A products make up the first 80%, B the next 15% and C the last 5%."),
    "holding_cost": ("Holding cost is what it costs to keep unsold stock", "This app assumes 25% of the product value per year, counted only on stock above what is needed."),
    "stockout": ("A stockout means there is nothing left to sell", "The app shows the first day on which the expected stock reaches zero."),
    "what_if": ("The What-if screen compares today's plan with a changed one", "You can change demand, price, an offer and the delivery time."),
    "xgboost": ("XGBoost is a machine learning method built from many small decision trees", "Here it learns from past sales, weekdays, seasons and festivals. It is one of the five methods that are compared."),
    "holt_winters": ("Holt-Winters is a forecast method that follows the level, the trend and the weekly pattern", "It gives recent days more weight than old ones."),
    "arima": ("ARIMA is a forecast method that looks at how each day depends on the days before", "This app uses ARIMA(1,1,1), which does not look for weekly or seasonal patterns."),
    "regression": ("Seasonal + festival regression adds up the effects of trend, weekday, time of year, festivals and salary days", "It is the method that wins for most products in this sample data."),
    "moving_average": ("The 14-day moving average uses the last two weeks, with more weight on recent days", "It is the simple method that the others have to beat."),
}


def num(n) -> str:
    """Whole number the Indian way: 786618 becomes 7,86,618."""
    n = int(float(n) + 0.5) if n >= 0 else -int(-float(n) + 0.5)
    sign, s = ("-" if n < 0 else ""), str(abs(n))
    head, tail = s[:-3], s[-3:]
    groups = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    return sign + ",".join(groups + [tail])


def rupees(n) -> str:
    return f"₹{num(n)}"


def price(n) -> str:
    return f"₹{num(n)}" if float(n) == int(n) else f"₹{num(int(n))}{n % 1:.2f}".replace("0.", ".", 1)


def day(iso) -> str:
    d = pd.Timestamp(iso)
    return f"{d.day} {d.strftime('%b')}"


def pct(n) -> str:
    return f"{abs(round(n, 1)):g}%"


def plural(n, word) -> str:
    return f"{num(n)} {word}{'' if int(n) == 1 else 's'}"


def and_list(items) -> str:
    items = list(items)
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]


def to_text(card: dict) -> str:
    """The same card as plain Markdown, for the API's `answer` field."""
    lines = [f"### {card['title']}"]
    if card.get("facts"):
        lines += [""] + [f"- {f['label']}: **{f['value']}**" for f in card["facts"]]
    if card.get("table"):
        t = card["table"]
        lines += ["", "| " + " | ".join(t["head"]) + " |", "|" + " --- |" * len(t["head"])]
        lines += ["| " + " | ".join(row) + " |" for row in t["rows"]]
    for sentence in card.get("why", []):
        lines += ["", sentence]
    if card.get("note"):
        lines += ["", f"*{card['note']}*"]
    return "\n".join(lines)


class RuleAnswers:
    """Answers one question. Keeps the list of tools it used, for "Where the numbers come from"."""

    def __init__(self, registry, q: Question, sku: Optional[str], plan: dict):
        self.registry, self.q, self.sku, self.plan = registry, q, sku, plan
        self.steps, self.tools_called = [], []

    # ── helpers ──
    def use(self, tool: str, **args) -> dict:
        raw = self.registry.call(tool, args)
        self.tools_called.append(tool)
        self.steps += [{"type": "tool_call", "tool": tool, "args": args}, {"type": "tool_result", "tool": tool, "result": raw[:3000]}]
        data = json.loads(raw)
        if "error" in data:
            raise RuntimeError(data["error"])
        return data

    @property
    def name(self) -> str:
        return NAMES[self.sku]

    @property
    def where(self) -> str:
        return "" if self.plan["region"] == "ALL" else f" in {REGION_LABEL[self.plan['region']]}"

    def about(self, label, question) -> dict:
        """A follow-up button. The product code makes the question clear on its own."""
        return {"label": label, "ask": question.replace("{it}", f"{self.name} ({self.sku})") if self.sku else question}

    def basis(self, d, lead=None, stock=True) -> str:
        parts = [f"{num(self.plan['current_stock'])} units in stock"] if stock else []
        parts += [f"{plural(lead or d['lead_time_days'], 'day')} for delivery", f"{d['service_level_pct']:g}% service level", REGION_LABEL[d["region"]]]
        return "Uses " + ", ".join(parts) + "."

    @staticmethod
    def order_when(p) -> str:
        first = p.get("forecast_start")
        by = p["reaches_reorder_point_date"]
        return "now" if by is None or by == first else f"by {day(by)}"

    # ── one product ──
    def stock(self) -> dict:
        d = self.use("check_inventory_status", sku_id=self.sku, **self.plan)
        order, out = d["recommended_po_qty_units"], d["runs_out_date"]
        facts = [
            {"label": "Runs out", "value": "Out of stock" if d["current_stock"] == 0 else day(out) if out else f"Not before {day(d['forecast_end'])}"},
            {"label": "Days of stock left", "value": f"{d['days_of_supply']:g}"},
            {"label": "Order value", "value": rupees(d["recommended_po_value_inr"])} if order else
            {"label": "Expected sales, 30 days", "value": f"{num(d['total_30d_forecast_units'])} units"},
        ]
        if order:
            title = f"Order {num(order)} units of {self.name}{self.where} {self.order_when(d)}"
            why = [f"{num(d['total_30d_forecast_units'])} expected sales + {num(d['safety_stock_units'])} safety stock - {num(d['current_stock'])} in stock = {num(order)} units."]
            why.append(self.arrival(d, d["lead_time_days"]))
            asks = [self.about("What if delivery is 5 days late?", "What if delivery of {it} is 5 days late?"),
                    self.about("What if demand rises by 20%?", "What if demand for {it} rises by 20%?"),
                    self.about("Which products run out first?", "Which products run out first?")]
        else:
            title = f"No order needed yet for {self.name}{self.where}"
            why = [f"{num(d['current_stock'])} units cover the {num(d['total_30d_forecast_units'])} units expected in 30 days and the safety stock of {num(d['safety_stock_units'])}."]
            if d["reaches_reorder_point_date"]:
                why.append(f"Stock reaches the reorder point on {day(d['reaches_reorder_point_date'])}, so check again then.")
            asks = [self.about("What if demand rises by 50%?", "What if demand for {it} rises by 50%?"),
                    self.about("How much will it sell?", "How much will {it} sell?"),
                    self.about("Which products run out first?", "Which products run out first?")]
        direct = self.direct(d)
        if direct:
            title, why = direct, [title + "."] + why
        return {"title": title, "facts": facts, "why": [w for w in why if w], "note": self.basis(d), "asks": asks}

    def direct(self, d) -> str:
        """First line for questions that do not ask what to order."""
        t, out, name = self.q.text.lower(), d["runs_out_date"], self.name + self.where
        if "at risk" in t:
            return f"{rupees(d['revenue_at_risk_inr'])} of {name} sales is at risk" if out else f"{name} does not run out in the next 30 days"
        if re.search(r"\bshort\b|\bshortage\b", t):
            short = d["stockout_risk_units"]
            return f"{num(short)} units of {name} are short in the next 30 days without an order" if short else f"{name} is not short in the next 30 days"
        if re.search(r"how many days\b", t):
            return f"Stock of {name} lasts {d['days_of_supply']:g} days"
        if re.search(r"how (?:much|many)\b.*\b(?:have|left|in stock|on hand)\b", t):
            return f"You have {num(d['current_stock'])} units of {name}, enough for {d['days_of_supply']:g} days"
        if re.search(r"\benough\b|\blast (?:for|until)\b", t):
            end = pd.Timestamp(d["forecast_start"]) + timedelta(days=min(self.q.days or 30, 30) - 1)
            if out and pd.Timestamp(out) <= end:
                return f"No, {name} runs out on {day(out)}"
            return f"Yes, stock of {name} lasts until {day(end)} or longer"
        if re.search(r"\bwhen\b.*\brun|\bhow long\b|\brun(?:s|ning)? out\b", t):
            return f"{name} runs out on {day(out)}" if out else f"{name} does not run out before {day(d['forecast_end'])}"
        return ""

    @staticmethod
    def arrival(p, lead) -> str:
        """When an order placed on time arrives, compared with the day stock runs out."""
        if not p["recommended_po_qty_units"] or not p["reaches_reorder_point_date"]:
            return ""
        placed = pd.Timestamp(p["reaches_reorder_point_date"])
        arrives = placed + timedelta(days=int(lead))
        text = f"An order placed on {day(placed)} arrives on {day(arrives)}"
        if not p["runs_out_date"]:      # nothing is known about the days after the forecast
            return text + (", before stock runs out." if arrives <= pd.Timestamp(p["forecast_end"]) else ", after the last forecast day.")
        late = (arrives - pd.Timestamp(p["runs_out_date"])).days
        if late > 0:
            return text + f", {plural(late, 'day')} after stock runs out."
        return text + (", the day stock runs out." if late == 0 else f", {plural(-late, 'day')} before stock runs out.")

    def sales(self) -> dict:
        q = self.q
        d = self.use("run_demand_forecast", sku_id=self.sku, region=self.plan["region"], days=min(q.days or 30, 30))
        period = f"{day(d['forecast_start'])} to {day(d['forecast_end'])}"
        change = d["total_30d_forecast_units"] / max(1, d["sold_last_30_days_units"]) * 100 - 100
        facts = [
            {"label": "Forecast per day", "value": f"{num(d['avg_daily_forecast'])} units"},
            {"label": "Sold in the last 30 days", "value": f"{num(d['sold_last_30_days_units'])} units"},
            {"label": "Same days last year", "value": f"{num(d['sold_same_days_last_year_units'])} units"},
        ]
        asks = [self.about("Why this number?", "Why is the forecast for {it} like this?"),
                self.about("Should I reorder it?", "Should I reorder {it}?"),
                self.about("Which region sells most?", "Which region sells the most {it}?")]
        text = q.text.lower()
        past = any(w in text for w in ("did ", "last month", "last 30", "sold", "yesterday", "last week"))
        if q.month and q.month != pd.Timestamp(d["forecast_start"]).strftime("%B").lower():
            title = f"The forecast only covers {period}, so I can't say for {q.month.capitalize()}"
            why = [f"For those 30 days it expects {num(d['total_30d_forecast_units'])} units of {self.name}{self.where}."]
        elif "last year" in text or "year ago" in text:
            title = f"{self.name} sold {num(d['sold_same_days_last_year_units'])} units{self.where} in the same 30 days last year"
            why = [f"The forecast for {period} is {num(d['total_30d_forecast_units'])} units."]
            facts = facts[1:2] + facts[:1]
        elif past:
            title = f"{self.name} sold {num(d['sold_last_30_days_units'])} units{self.where} in the last 30 days"
            why = [f"The sales history ends on {day(d['history_end'])} {d['history_end'][:4]}. The forecast for the next 30 days is {num(d['total_30d_forecast_units'])} units."]
            facts = facts[2:3] + facts[:1]
        elif q.days and q.days < 30:
            span = f"on {day(d['forecast_start'])}, the first day of the forecast" if q.days == 1 else f"in the first {q.days} days, {day(d['forecast_start'])} to {day(d['period_end'])}"
            title = f"Expect to sell {num(d['units_in_those_days'])} units of {self.name}{self.where} {span}"
            why = [f"For all 30 days the forecast is {num(d['total_30d_forecast_units'])} units."]
        else:
            title = f"Expect to sell {num(d['total_30d_forecast_units'])} units of {self.name}{self.where} in the next 30 days"
            why = [f"That is {abs(change):.0f}% {'more' if change > 0 else 'less'} than in the last 30 days." if abs(change) >= 0.5 else "That is about the same as in the last 30 days."]
            if q.days and q.days > 30:
                why.append(f"The forecast covers only 30 days, {period}.")
            why.append(f"At {price(PRICES[self.sku])} each, that is {rupees(d['sales_value_30d_inr'])} in sales.")
        return {"title": title, "facts": facts, "why": why, "note": f"Forecast for {period}, {REGION_LABEL[d['region']]}. Method: {METHOD_LABEL.get(d['winning_model'], d['winning_model'])}, {d['mape_pct']:.1f}% average error.", "asks": asks}

    def why(self) -> dict:
        d = self.use("explain_forecast", sku_id=self.sku, region=self.plan["region"])
        change = d["total_30d_forecast_units"] / max(1, d["sold_last_30_days_units"]) * 100 - 100
        word = lambda c: "about the same as" if abs(c) < 0.5 else f"{abs(c):.0f}% {'above' if c > 0 else 'below'}"
        up = [e for e in d["season_and_festival_settings"] if e["multiplier"] > 1]
        down = [e for e in d["season_and_festival_settings"] if e["multiplier"] < 1]
        say = lambda e: f"{e['name']}{' on ' + day(e['date']) if e.get('date') else ''} (×{e['multiplier']:.2f})"
        why = []
        if up:
            why.append(f"Pushing sales up in this period: {and_list(say(e) for e in up)}.")
        if down:
            why.append(f"Holding sales back: {and_list(say(e) for e in down)}.")
        if not up and not down:
            why.append("No season or festival changes this product's sales in this period.")
        why.append(f"{d['best_weekday']} is the strongest day ({d['best_weekday_vs_average_pct']:.0f}% above average) and {d['weakest_weekday']} the weakest ({abs(d['weakest_weekday_vs_average_pct']):.0f}% below).")
        return {
            "title": f"The forecast for {self.name}{self.where} is {word(change)} the last 30 days",
            "facts": [
                {"label": "Forecast, 30 days", "value": f"{num(d['total_30d_forecast_units'])} units"},
                {"label": "Last 30 days", "value": f"{num(d['sold_last_30_days_units'])} units"},
                {"label": "Same days last year", "value": f"{num(d['sold_same_days_last_year_units'])} units"},
            ],
            "why": why,
            "note": "The season and festival effects are the settings that generated the sample data.",
            "asks": [self.about("How accurate is it?", "How accurate is the forecast for {it}?"),
                     self.about("Should I reorder it?", "Should I reorder {it}?"),
                     self.about("Which festivals are coming?", "Which festivals are coming up for {it}?")],
        }

    def accuracy(self, d: Optional[dict] = None) -> dict:
        d = d or self.use("get_forecast_accuracy", sku_id=self.sku)
        m = d["methods"]
        label = lambda x: METHOD_LABEL.get(x["method"], x["method"])
        asked = next((x for x in m if self.q.method and x["method"] == METHOD_FACTS[self.q.method]["id"]), None)
        return {
            "title": f"For {self.name}, {self.method_name(asked['method'])} was {asked['mape_pct']:.1f}% off on an average day of the test" if asked
                     else f"The forecast for {self.name} was {m[0]['mape_pct']:.1f}% off on an average day of the test",
            "table": {"head": ["Method", "Average error"], "rows": [[label(x), f"{x['mape_pct']:.1f}%"] for x in m]},
            "why": [f"Five methods were tested on the last {d['test_days']} days of sales, which they had not seen. {label(m[0])} had the lowest error, so it is used.",
                    "This is generated sample data. Real sales would be harder to forecast."],
            "asks": [self.about("Why this forecast?", "Why is the forecast for {it} like this?"),
                     self.about("How much will it sell?", "How much will {it} sell?"),
                     self.about("What is MAPE?", "What does MAPE mean?")],
        }

    @staticmethod
    def method_name(method) -> str:
        """The name inside a sentence."""
        return ("the " if method == "MovingAverage_14d" else "") + METHOD_LABEL.get(method, method)

    def method_gap(self) -> dict:
        """Why a method is better or worse than the others. The errors come from the saved test."""
        d = self.use("get_forecast_accuracy", sku_id=self.sku)
        card, facts = self.accuracy(d), METHOD_FACTS[self.q.method]
        error, method, best = {m["method"]: m["mape_pct"] for m in d["methods"]}, facts["id"], d["methods"][0]["method"]
        if method not in error:
            return card
        if method == best:
            card["title"] = f"For {self.name}, {self.method_name(method)} had the lowest error: {error[method]:.1f}% off on an average day of the test"
            card["why"] = [facts["uses"], card["why"][0]]
            return card
        digits = 2 if f"{error[method]:.1f}" == f"{error[best]:.1f}" else 1      # 6.21% and 6.20%, not 6.2% twice
        card["title"] = f"For {self.name}, {self.method_name(method)} was {error[method]:.{digits}f}% off on an average day of the test and the best method {error[best]:.{digits}f}%"
        card["why"] = [f"The best method for this product is {METHOD_LABEL.get(best, best)}. {METHOD_USES.get(best, '')}".strip(), *facts["gap"]]
        return card

    def method_used(self) -> dict:
        """Is this method behind the forecast? The one with the lowest error is."""
        d = self.use("get_forecast_accuracy", sku_id=self.sku)
        card, method, best = self.accuracy(d), METHOD_FACTS[self.q.method]["id"], d["methods"][0]["method"]
        where = "" if self.plan["region"] == "ALL" else " for all India"
        card["title"] = f"{'Yes' if method == best else 'No'}, the forecast for {self.name}{where} uses {self.method_name(best)}"
        return card

    def method_patterns(self) -> dict:
        title, why = METHOD_FACTS[self.q.method]["patterns"]
        name = self.method_name(METHOD_FACTS[self.q.method]["id"])
        return {
            "title": title,
            "why": list(why),
            "asks": [self.about("Why is ARIMA less accurate?", "Why is ARIMA less accurate than the best method for {it}?")
                     if self.q.method == "arima" else       # the others are the best method for some products
                     self.about(f"How good is {name}?", f"Why is {name} better or worse than the other methods for {{it}}?"),
                     self.about("How accurate is the forecast?", "How accurate is the forecast for {it}?")] if self.sku else self.starters(),
        }

    def price(self) -> dict:
        self.steps, self.tools_called = [], []
        d = self.use("run_demand_forecast", sku_id=self.sku, region=self.plan["region"])
        return {
            "title": f"{self.name} sells for {price(PRICES[self.sku])}",
            "facts": [{"label": "Expected sales, 30 days", "value": f"{num(d['total_30d_forecast_units'])} units"},
                      {"label": "Sales value", "value": rupees(d["sales_value_30d_inr"])}],
            "why": ["The price is part of the sample data."],
            "asks": [self.about("What if I cut the price by 10%?", "What if I cut the price of {it} by 10%?"),
                     self.about("What if I raise it by 10%?", "What if I raise the price of {it} by 10%?")],
        }

    def summary(self) -> dict:
        card = self.stock()
        d = self.use("run_demand_forecast", sku_id=self.sku, region=self.plan["region"])
        card["why"].append(f"Expected sales are {num(d['total_30d_forecast_units'])} units in 30 days, after {num(d['sold_last_30_days_units'])} in the last 30. The forecast was {d['mape_pct']:.1f}% off on average in the test.")
        return card

    # ── what-if ──
    def what_if(self) -> dict:
        c = dict(self.q.changes)
        base_price = PRICES[self.sku]
        if "price_to" in c:
            c["price"] = (c["price_to"] / base_price - 1) * 100
        elif "price_by" in c:
            c["price"] = c["price_by"] / base_price * 100
        if "lead_time" in c:
            c["delay"] = c["lead_time"] - self.plan["lead_time_days"]
        limits = {"price": (-80, 80, "price change"), "demand": (-100, 500, "demand change"), "promo": (0, 500, "offer"), "delay": (-60, 60, "delay")}
        for key, (low, high, label) in limits.items():
            if key in c and not low <= c[key] <= high:
                unit = " days" if key == "delay" else "%"
                return {"title": f"That {label} is too large to work out", "why": [f"I can work with {low:g} to {high:g}{unit}."],
                        "asks": [self.about("What if I cut the price by 10%?", "What if I cut the price of {it} by 10%?"),
                                 self.about("What if delivery is 5 days late?", "What if delivery of {it} is 5 days late?")]}
        d = self.use("run_whatif_scenario", sku_id=self.sku, price_change_pct=c.get("price", 0), promo_lift_pct=c.get("promo", 0),
                     demand_change_pct=c.get("demand", 0), lead_time_change_days=int(c.get("delay", 0)), **self.plan)
        now, new, s = d["baseline_comparison"], d["simulated_impact"], d["scenario_parameters"]
        for p in (now, new):
            p["forecast_start"], p["forecast_end"] = d["forecast_start"], d["forecast_end"]

        said = []
        if c.get("price"):
            said.append(f"{'an' if re.match(r'8|11%|11[.]|18', pct(c['price'])) else 'a'} {pct(c['price'])} {'lower' if c['price'] < 0 else 'higher'} price")
        if c.get("promo"):
            said.append(f"an offer that lifts sales by {pct(c['promo'])}")
        if c.get("demand"):
            said.append(f"{pct(c['demand'])} {'more' if c['demand'] > 0 else 'less'} demand")
        if c.get("delay"):
            said.append(f"delivery {plural(abs(c['delay']), 'day')} {'later' if c['delay'] > 0 else 'faster'}")
        if not said:
            return {"title": "That is the same as the current plan", "why": ["Name a change, for example a lower price or a late delivery."], "asks": self.what_if_asks()}

        order, before = new["recommended_po_qty_units"], now["recommended_po_qty_units"]
        lead_in = f"With {and_list(said)}, "
        if order and before:
            title = lead_in + (f"order {num(order)} units {self.order_when(new)} instead of {num(before)}" if order != before else f"order the same {num(order)} units {self.order_when(new)}")
        elif order:
            title = lead_in + f"order {num(order)} units {self.order_when(new)}. Today no order is needed"
        else:
            title = lead_in + ("no order is needed" if before else "still no order is needed")
        runs = lambda p: day(p["runs_out_date"]) if p["runs_out_date"] else f"Not before {day(d['forecast_end'])}"
        by = lambda p: day(p["reaches_reorder_point_date"]) if p["recommended_po_qty_units"] and p["reaches_reorder_point_date"] else "No order"
        why = []
        if c.get("price"):
            effect = -1.2 * c["price"]
            why.append(f"The price would be {price(s['effective_price'])} instead of {price(base_price)}. That {'lifts' if effect > 0 else 'lowers'} demand by {abs(effect):.0f}%, with the assumed price sensitivity of -1.2.")
        if c.get("delay"):
            why.append(f"Delivery would take {plural(s['effective_lead_time'], 'day')} instead of {self.plan['lead_time_days']}.")
        why.append(self.arrival(new, s["effective_lead_time"]))
        return {
            "title": title,
            "table": {"head": ["", "Now", "This case"], "rows": [
                ["Expected sales, 30 days", num(now["total_30d_forecast_units"]), num(new["total_30d_forecast_units"])],
                ["Stock runs out", runs(now), runs(new)],
                ["Order", num(before), num(order)],
                ["Order by", by(now), by(new)],
                ["Order value", rupees(now["recommended_po_value_inr"]), rupees(new["recommended_po_value_inr"])],
            ]},
            "why": [w for w in why if w],
            "note": f"{self.name}. " + self.basis(d),
            "asks": self.what_if_asks(c),
        }

    def what_if_asks(self, used=()) -> list:
        options = [("price", "What if I cut the price by 10%?", "What if I cut the price of {it} by 10%?"),
                   ("delay", "What if delivery is 5 days late?", "What if delivery of {it} is 5 days late?"),
                   ("demand", "What if demand rises by 20%?", "What if demand for {it} rises by 20%?"),
                   ("promo", "What if an offer lifts sales by 30%?", "What if an offer lifts sales of {it} by 30%?")]
        return [self.about(label, ask) for key, label, ask in options if key not in used][:3]

    def what_if_missing(self) -> dict:
        what = {"price": ("By how much does the price change?", [("10% lower", "What if I cut the price of {it} by 10%?"), ("20% lower", "What if I cut the price of {it} by 20%?"), ("10% higher", "What if I raise the price of {it} by 10%?")]),
                "demand": ("By how much does demand change?", [("20% more", "What if demand for {it} rises by 20%?"), ("50% more", "What if demand for {it} rises by 50%?"), ("20% less", "What if demand for {it} falls by 20%?")]),
                "promo": ("How much extra does the offer sell?", [("15% more", "What if an offer lifts sales of {it} by 15%?"), ("30% more", "What if an offer lifts sales of {it} by 30%?"), ("50% more", "What if an offer lifts sales of {it} by 50%?")]),
                "delay": ("How many days late is the delivery?", [("3 days", "What if delivery of {it} is 3 days late?"), ("5 days", "What if delivery of {it} is 5 days late?"), ("10 days", "What if delivery of {it} is 10 days late?")])}
        if not self.q.missing:
            return {"title": "What should change?", "why": ["I can work out a new price, a change in demand, an offer or a late delivery. Give me a number, for example 10% or 5 days."], "asks": self.what_if_asks()}
        title, options = what[self.q.missing[0]]
        return {"title": title, "why": ["Pick one, or type your own number."], "asks": [self.about(label, ask) for label, ask in options]}

    # ── several products ──
    def rank(self) -> dict:
        kind, q = self.q.kind, self.q
        by = {"rank_demand": "demand", "rank_value": "sales_value", "rank_cover": "longest_cover", "festival_rank": "festival"}.get(kind, "risk")
        args = {k: v for k, v in (("by", by), ("festival", q.festival if by == "festival" else None), ("category", q.category)) if v}
        d = self.use("rank_products", **args, **self.plan)
        rows, total = d["products"], len(d["products"])
        weakest = by in ("demand", "sales_value") and any(w in q.text.lower() for w in ("least", "lowest", "worst", "slowest"))
        if weakest:
            rows = rows[::-1]
        group = f"products in {q.category}" if q.category else "products"
        status = lambda r: f"Runs out {day(r['runs_out'])}" if r["runs_out"] else f"Low from {day(r['low_from'])}" if r["low_from"] else "Enough stock"
        order = lambda r: num(r["order_units"]) if r["order_units"] else "No order"
        limit = max(1, min(q.limit or 5, 20))
        first = rows[0]
        self.sku = first["sku_id"]
        asks = [self.about(f"Should I reorder {first['name']}?", "Should I reorder {it}?")]
        why, note = [], self.basis(d).replace(" units in stock", " units in stock for each product")

        if by == "risk":
            out = d["counts"]["runs_out"]
            title = f"{out} of {total} {group}{self.where} run out in the next 30 days" if out else f"None of the {total} {group}{self.where} runs out in the next 30 days"
            if out:
                why.append(f"Start with {first['name']}: it runs out first, on {day(first['runs_out'])}.")
            if d["total_order_units"]:
                why.append(f"All suggested orders together are {num(d['total_order_units'])} units, worth {rupees(d['total_order_value_inr'])}.")
            table = {"head": ["Product", "Stock", "Order"], "rows": [[r["name"], status(r), order(r)] for r in rows[:limit]]}
            asks += [{"label": "Which products sell most?", "ask": "Which products sell the most?"}, {"label": "Which have enough stock?", "ask": "Which products have enough stock?"}]
        elif by == "longest_cover":
            enough = [r for r in rows if not r["order_units"]]
            title = f"{len(enough)} of {total} {group}{self.where} {'needs' if len(enough) == 1 else 'need'} no order yet"
            rows = enough or rows
            table = {"head": ["Product", "Days of stock", "Stock"], "rows": [[r["name"], f"{r['days_of_supply']:g}", status(r)] for r in rows[:limit]]}
            asks = [{"label": "Which products run out first?", "ask": "Which products run out first?"}]
        elif by == "festival":
            name = SEASON_NAMES.get(q.festival) or INDIAN_FESTIVALS[q.festival]["name"]
            when = f"{'in' if q.festival in SEASON_NAMES else 'at'} {name}"
            up = [r for r in rows if r["festival_multiplier"] > 1]
            title = f"{first['name']} gains the most {when}, about {(first['festival_multiplier'] - 1) * 100:.0f}% more sales" if up else f"No product sells more {when}"
            table = {"head": ["Product", f"Sales {when}"], "rows": [[r["name"], f"×{r['festival_multiplier']:.2f}"] for r in up[:limit]]}
            why, note = [], "These are the settings that generated the sample data, at the peak."
        else:
            value = by == "sales_value"
            shown = (lambda r: rupees(r["sales_value_inr"])) if value else (lambda r: f"{num(r['forecast_units'])} units")
            title = f"{first['name']} {'brings in' if value else 'sells'} the {'least' if weakest else 'most'}{self.where}: {shown(first)} in the next 30 days"
            table = {"head": ["Product", "Sales value, 30 days" if value else "Expected sales, 30 days", "Stock"], "rows": [[r["name"], shown(r), status(r)] for r in rows[:limit]]}
            asks.append({"label": "Which products run out first?", "ask": "Which products run out first?"})
        if not table["rows"]:
            table = None
        elif len(rows) > len(table["rows"]) and by != "festival":
            note = f"Showing {len(table['rows'])} of {len(rows)}. " + note
        return {"title": title, "table": table, "why": why, "note": note, "asks": asks}

    def compare(self, skus) -> dict:
        d = self.use("compare_products", sku_ids=skus, **self.plan)
        rows = d["products"]
        runs = lambda r: day(r["runs_out_date"]) if r["runs_out_date"] else f"Not before {day(d['forecast_end'])}"
        by_sales = any(w in self.q.text.lower() for w in ("sell", "sales", "demand", "popular"))
        if by_sales:
            top = sorted(rows, key=lambda r: -r["total_30d_forecast_units"])
            gap = top[0]["total_30d_forecast_units"] - top[1]["total_30d_forecast_units"]
            title = f"{top[0]['sku_name']} sells more: {num(gap)} units above {top[1]['sku_name']} in 30 days"
        else:
            top = sorted(rows, key=lambda r: (r["runs_out_date"] or "9", r["reaches_reorder_point_date"] or "9", r["days_of_supply"]))
            a, b = top[0], top[1]
            if a["runs_out_date"] and b["runs_out_date"]:
                gap = (pd.Timestamp(b["runs_out_date"]) - pd.Timestamp(a["runs_out_date"])).days
                title = f"Order {a['sku_name']} first: it runs out {plural(gap, 'day')} before {b['sku_name']}" if gap else f"{a['sku_name']} and {b['sku_name']} run out on the same day, {day(a['runs_out_date'])}"
            elif a["recommended_po_qty_units"]:
                title = f"Order {a['sku_name']} first"
            else:
                title = "None of them needs an order yet"
        self.sku = top[0]["sku_id"]
        return {
            "title": title,
            "table": {"head": [""] + [r["sku_name"] for r in rows], "rows": [
                ["Expected sales, 30 days"] + [num(r["total_30d_forecast_units"]) for r in rows],
                ["Stock runs out"] + [runs(r) for r in rows],
                ["Order"] + [num(r["recommended_po_qty_units"]) if r["recommended_po_qty_units"] else "No order" for r in rows],
                ["Order value"] + [rupees(r["recommended_po_value_inr"]) for r in rows],
                ["Average forecast error"] + [f"{r['mape_pct']:.1f}%" for r in rows],
            ]},
            "note": self.basis(d).replace(" units in stock", " units in stock for each product"),
            "asks": [self.about(f"Should I reorder {self.name}?", "Should I reorder {it}?"), {"label": "Which products run out first?", "ask": "Which products run out first?"}],
        }

    def regions(self) -> dict:
        d = self.use("compare_regions", sku_id=self.sku)
        rows = [r for r in d["regions"] if len(self.q.regions) < 2 or r["region"] in self.q.regions]
        return {
            "title": f"{REGION_LABEL[rows[0]['region']]} sells the most {self.name}: {num(rows[0]['forecast_units'])} units in the next 30 days",
            "table": {"head": ["Region", "Expected sales", "Share"], "rows": [[r["name"], num(r["forecast_units"]), f"{r['forecast_units'] / d['all_india_units'] * 100:.0f}%"] for r in rows]},
            "note": f"All India: {num(d['all_india_units'])} units. Each region gets its share of past sales.",
            "asks": [self.about(f"Should I reorder it in {REGION_LABEL[rows[0]['region']]}?", f"Should I reorder {{it}} in {REGION_LABEL[rows[0]['region']]}?"),
                     self.about("How much will it sell?", "How much will {it} sell?")],
        }

    # ── festivals and meanings ──
    def festival(self) -> dict:
        key = self.q.festival
        if key in SEASON_NAMES:
            effect = next(p for p in PRODUCTS if p["sku_id"] == self.sku)["seasonality"].get(key, 1.0)
            change = round((effect - 1) * 100)
            return {
                "title": f"{self.name} sells about {abs(change)}% {'more' if change > 0 else 'less'} in {SEASON_NAMES[key]}" if change else f"{SEASON_NAMES[key].capitalize()} does not change sales of {self.name}",
                "why": ["The effect is stronger in some regions than in others."] if change and key != "wedding" else [],
                "note": "The effect is a setting that generated the sample data.",
                "asks": [{"label": f"Which products sell more in {SEASON_NAMES[key]}?", "ask": f"Which products sell more in {SEASON_NAMES[key]}?"},
                         self.about("Why is the forecast like this?", "Why is the forecast for {it} like this?")]}
        d = self.use("get_upcoming_festivals", days_ahead=60, sku_id=self.sku)
        if key:
            info = INDIAN_FESTIVALS[key]
            effect = next(p for p in PRODUCTS if p["sku_id"] == self.sku)["seasonality"].get(key, 1.0)
            change = round((effect - 1) * 100)
            title = (f"{self.name} sells about {abs(change)}% {'more' if change > 0 else 'less'} at {info['name']}" if change else f"{info['name']} does not change sales of {self.name}")
            next_one = next((f for f in d["festivals"] if f["festival_id"] == key), None)
            why = [f"Extra demand starts about {info['ramp_up_days']} days before the festival and ends {info['post_days']} days after it."] if change else []
            if next_one and next_one["in_forecast"]:
                why.append(f"It falls on {day(next_one['date'])}, so the 30-day forecast already includes it.")
            else:
                start = pd.Timestamp(d["counted_from"])
                why.append(f"It is not in the 30-day forecast, {day(start)} to {day(start + timedelta(days=29))}, so today's order does not include it.")
            asks = [{"label": f"Which products sell more at {info['name'].split(' ')[0]}?", "ask": f"Which products sell more at {info['name']}?"},
                    self.about("Should I reorder it?", "Should I reorder {it}?")]
            if change > 0:
                asks.append(self.about(f"What if demand rises by {change}%?", f"What if demand for {{it}} rises by {change}%?"))
            return {"title": title, "why": why, "note": "The effect is a setting that generated the sample data.", "asks": asks}
        rows = d["festivals"]
        if not rows:
            return {"title": f"No festival in the {d['window_days']} days from {day(d['counted_from'])}", "asks": [self.about("Should I reorder it?", "Should I reorder {it}?")]}
        f = rows[0]
        return {
            "title": f"{f['festival_name']} is next, on {day(f['date'])}",
            "table": {"head": ["Festival", "Date", f"Sales of {self.name}"], "rows": [[r["festival_name"], day(r["date"]), f"×{r['demand_multiplier']:.2f}"] for r in rows]},
            "why": [f"Extra demand starts around {day(f['extra_demand_starts'])}, so stock should arrive before then."] if f["demand_multiplier"] > 1 else [],
            "note": f"Festivals in the {d['window_days']} days from {day(d['counted_from'])}, the first day of the forecast.",
            "asks": [{"label": f"Which products sell more at {f['festival_name'].split(' ')[0]}?", "ask": f"Which products sell more at {f['festival_name']}?"}, self.about("Should I reorder it?", "Should I reorder {it}?")],
        }

    def term(self) -> dict:
        title, more = TERM_TEXT[self.q.term]
        card = {"title": title, "why": [more], "asks": [self.about("Should I reorder it?", "Should I reorder {it}?"), self.about("How accurate is the forecast?", "How accurate is the forecast for {it}?")]}
        field = {"safety_stock": ("safety_stock_units", "units"), "reorder_point": ("reorder_point_units", "units"), "days_of_stock": ("days_of_supply", "days"), "accuracy": ("mape_pct", "%"), "lead_time": ("lead_time_days", "days"), "service_level": ("service_level_pct", "%")}.get(self.q.term)
        if self.sku and field:
            d = self.use("check_inventory_status", sku_id=self.sku, **self.plan)
            value = d[field[0]]
            shown = f"{value:.1f}%" if self.q.term == "accuracy" else f"{value:g}%" if field[1] == "%" else f"{value:g} days" if field[1] == "days" else f"{num(value)} units"
            label = "Set on this page" if self.q.term in ("lead_time", "service_level") else f"For {self.name}{self.where}"
            card["facts"] = [{"label": label, "value": shown}]
        return card

    # ── everything else ──
    def list(self) -> dict:
        d = self.use("list_available_skus")
        rows = [p for p in d["products"] if not self.q.category or p["category"] == self.q.category]
        return {"title": f"There are {len(rows)} products{' in ' + self.q.category if self.q.category else ''}",
                "table": {"head": ["Product", "Category", "Price"], "rows": [[p["name"], p["category"], price(p["price_inr"])] for p in rows]},
                "asks": [{"label": "Which run out first?", "ask": "Which products run out first?"}, {"label": "Which sell most?", "ask": "Which products sell the most?"}]}

    def starters(self) -> list:
        asks = [self.about(f"Should I reorder {self.name}?", "Should I reorder {it}?")] if self.sku else []
        return asks + [{"label": "Which products run out first?", "ask": "Which products run out first?"}] + (
            [self.about("What if delivery is 5 days late?", "What if delivery of {it} is 5 days late?")] if self.sku else [])

    def data(self) -> dict:
        return {"title": "This is generated sample data, not a real company", "why": [
            "Sales, products and prices were made by a program that copies patterns such as weekdays, seasons, festivals and salary days.",
            "The stock number is an assumption that you can change on the page."], "asks": self.starters()}

    def help(self) -> dict:
        return {"title": "Ask me about stock, orders and expected sales", "why": [
            "I can say what to order and when, which products run out first, how much a product will sell and why, what happens if price, demand or delivery changes, how two products or regions compare, and what a term means.",
            "Right now fixed rules answer, not AI. All numbers come from the same calculations as the other screens."], "asks": self.starters()}

    def author(self) -> dict:
        return {"title": "Anshul Silhare made this app", "why": ["It is a portfolio project with generated sample data."], "asks": self.starters()}

    def cannot_order(self) -> dict:
        return {"title": "I can't place orders", "why": ["This is a demo and nothing is sent to a supplier. The Order screen makes a draft that you can download."], "asks": self.starters()}

    def no_costs(self) -> dict:
        return {"title": "I can't work out profit, because the app has no cost data", "why": ["It only knows selling prices, so it can show sales value and order value."],
                "asks": [{"label": "Which products bring in the most sales value?", "ask": "Which products have the highest sales value?"}] + self.starters()[:2]}

    def date(self) -> dict:
        start, end = forecast_window()
        return {"title": f"The app always works from {day(start)} {start.year}", "why": [f"The sample data ends the day before. The forecast covers {day(start)} to {day(end)} {end.year}, whatever today's date is."], "asks": self.starters()}

    def thanks(self) -> dict:
        return {"title": "You're welcome", "asks": self.starters()}

    def off_topic(self) -> dict:
        return {"title": "I can only answer questions about demand and stock", "why": ["Try one of these instead."], "asks": self.starters()}

    def unclear(self) -> dict:
        return {"title": "I don't have an answer to that", "why": ["Fixed rules answer here, and they know stock, orders, expected sales, what-if cases, festivals and comparisons. Try one of these."], "asks": self.starters()}

    def unknown_product(self) -> dict:
        what = self.q.unknown_product
        said = f"There is no product {what}" if what.upper().startswith("SKU") else f"{what.capitalize()} is not one of the 20 products"
        return {"title": said, "why": ["The sample data has 20 products, SKU001 to SKU020."], "asks": [{"label": "Show all products", "ask": "List all products"}, {"label": "Which run out first?", "ask": "Which products run out first?"}]}

    def which_product(self, options) -> dict:
        return {"title": "Which product do you mean?", "asks": [{"label": NAMES[s], "ask": f"{self.q.text.rstrip()} ({s})"} for s in options[:4]] or [{"label": "Show all products", "ask": "List all products"}]}

    def answer(self) -> dict:
        kind = self.q.kind
        if self.q.unsure:
            return self.which_product(self.q.unsure)
        if kind.startswith("rank_") or kind == "festival_rank":
            return self.rank()
        if kind in ("list", "data", "help", "thanks", "off_topic", "unclear", "unknown_product", "term", "method_patterns", "author", "cannot_order", "no_costs", "date"):
            return getattr(self, kind)()
        if kind == "compare":
            skus = self.q.products[:4]
            if len(skus) == 1 and self.sku and self.sku != skus[0]:
                skus = [self.sku] + skus
            if len(skus) >= 2:
                return self.compare(skus)
        if not self.sku:
            return self.which_product([])
        return getattr(self, "stock" if kind == "compare" else kind)()

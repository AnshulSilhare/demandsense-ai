"""
A fixed list of chat questions with known correct answers. Run it before every push.

The expected numbers are not typed in here. They come from /api/forecast and /api/simulate,
the same routes the Forecast, Stock and What-if screens use, so the chat can never drift away
from the screens. Gemini is off: these tests check the fixed rules and the shared tools.
Gemini itself is checked with a local stand-in in test_gemini_modes.py.

Run:  python -m pytest tests/test_chat_answers.py
"""

import json
import sys
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]

import fake_gemini  # noqa: E402
import main  # noqa: E402
from src.chat_answers import METHOD_LABEL, day, num  # noqa: E402
from src.chat_questions import understand  # noqa: E402

PAGE = {"sku_id": "SKU002", "current_stock": 25000, "region": "ALL", "lead_time": 7, "service_level": "A"}


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app) as c:
        yield c


@pytest.fixture(autouse=True)
def no_gemini(monkeypatch, client):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    client.cookies.clear()


def ask(client, query, **page):
    r = client.post("/api/agent/chat", json={"query": query, "session_context": {**PAGE, **page}})
    assert r.status_code == 200
    data = r.json()
    assert data["engine"] == "rule_based"
    return data


def screen(client, sku="SKU002", region="ALL", lead_time=7, service_level="A", stock=25000):
    """The plan as the Forecast and Stock screens show it."""
    r = client.get("/api/forecast", params={"sku": sku, "region": region, "lead_time": lead_time,
                                            "service_level": service_level, "stock": stock, "include_llm": "false"})
    return r.json()["impact_data"]


def whatif(client, sku="SKU002", **change):
    """The changed plan as the What-if screen shows it."""
    return client.post("/api/simulate", json={"sku": sku, "stock": 25000, **change}).json()["sim_impact"]


def runs_out(impact):
    empty = [d["date"] for d in impact["inventory_trajectory"] if d["projected_stock"] <= 0]
    return day(pd.Timestamp(empty[0])) if empty else None


# ── Stock questions give the plan from the Stock screen ──
STOCK = {
    "Should I reorder it?": {},
    "Should I reorder premium chips?": {"sku": "SKU015"},
    "How many units of basmati rice should I buy?": {"sku": "SKU011"},
    "I have 5,000 units of biscuits, should I order?": {"sku": "SKU005", "stock": 5000},
    "Should I reorder with 40000 units in stock?": {"stock": 40000},
    "Should I reorder it in Mumbai?": {"region": "WEST"},
    "What if I keep a 90% service level?": {"service_level": "C"},
    "Should I reorder honey?": {"sku": "SKU006"},
}


@pytest.mark.parametrize("question", STOCK)
def test_stock_questions(client, question):
    plan = screen(client, **STOCK[question])
    card = ask(client, question)["card"]
    qty = plan["recommended_po_qty_units"]
    assert (f"Order {num(qty)} units" if qty else "No order needed yet") in card["title"]
    facts = {f["label"]: f["value"] for f in card["facts"]}
    assert facts["Runs out"] == (runs_out(plan) or "Not before 30 Jan")
    assert facts["Days of stock left"] == f"{plan['days_of_supply']:g}"


@pytest.mark.parametrize("page", [{"lead_time": 21}, {"region": "SOUTH"}, {"service_level": "B"}, {"current_stock": 60000}])
def test_settings_on_the_page_are_used(client, page):
    names = {"current_stock": "stock"}
    plan = screen(client, **{names.get(k, k): v for k, v in page.items()})
    title = ask(client, "Should I reorder it?", **page)["card"]["title"]
    qty = plan["recommended_po_qty_units"]
    assert (f"Order {num(qty)} units" if qty else "No order needed yet") in title


# ── What-if questions use the numbers in the question ──
WHAT_IF = {
    "What if I cut the price by 20%?": {"sim_price_mult": -20},
    "What if the price goes up 10%?": {"sim_price_mult": 10},
    "What if demand goes up 50%?": {"sim_demand_mult": 50},
    "What if demand doubles?": {"sim_demand_mult": 100},
    "What happens if sales fall by 30 percent?": {"sim_demand_mult": -30},
    "What if I run a 40% promotion?": {"sim_promo": 40},
    "What if delivery is 10 days late?": {"sim_lt_add": 10},
    "What if the supplier is a week late?": {"sim_lt_add": 7},
    "What if delivery takes 14 days?": {"sim_lt_add": 7},
    "What if I sell it at ₹42?": {"sim_price_mult": -25},
    "What if price goes up by 10% and demand falls 5%?": {"sim_price_mult": 10, "sim_demand_mult": -5},
    "What if we lose 30% of customers?": {"sim_demand_mult": -30},
    "Lead time 12 days": {"sim_lt_add": 5},
    "20% discount on chips": {"sku": "SKU015", "sim_price_mult": -20},
}


@pytest.mark.parametrize("question", WHAT_IF)
def test_what_if_questions(client, question):
    plan = whatif(client, **WHAT_IF[question])
    rows = {r[0]: r[2] for r in ask(client, question)["card"]["table"]["rows"]}
    assert rows["Order"] == num(plan["recommended_po_qty_units"])
    assert rows["Expected sales, 30 days"] == num(plan["total_30d_forecast_units"])
    assert rows["Stock runs out"] == (runs_out(plan) or "Not before 30 Jan")


def test_a_missing_number_is_asked_for_and_not_guessed(client):
    for question in ("Buy 1 get 1 offer on biscuits", "What if demand rises?", "What if I cut the price?", "What if delivery is late?"):
        r = ask(client, question)
        assert r["kind"] == "what_if_missing" and not r["tools_called"] and len(r["card"]["asks"]) == 3


# ── Questions about more than one product ──
def test_products_at_risk_are_ranked_like_the_overview(client):
    plans = {p["sku_id"]: screen(client, p["sku_id"]) for p in main.PRODUCTS}
    out = [s for s, p in plans.items() if runs_out(p)]
    card = ask(client, "Which products are most at risk?")["card"]
    assert card["title"].startswith(f"{len(out)} of 20 products run out")
    first = min(out, key=lambda s: next(d["date"] for d in plans[s]["inventory_trajectory"] if d["projected_stock"] <= 0))
    assert card["table"]["rows"][0][0] == next(p["name"] for p in main.PRODUCTS if p["sku_id"] == first)
    assert num(sum(p["recommended_po_qty_units"] for p in plans.values())) in " ".join(card["why"])


def test_compare_two_products(client):
    rows = {r[0]: r[1:] for r in ask(client, "Compare noodles and biscuits")["card"]["table"]["rows"]}
    assert rows["Order"] == [num(screen(client, s)["recommended_po_qty_units"]) for s in ("SKU002", "SKU005")]


def test_best_seller_and_regions(client):
    assert ask(client, "Which products sell the most?")["card"]["table"]["rows"][0][0] == "Instant Noodles 4-Pack"
    rows = ask(client, "Which region sells the most?")["card"]["table"]["rows"]
    assert len(rows) == 5
    assert rows[0][1] == num(max(screen(client, region=r["id"])["total_30d_forecast_units"] for r in main.REGIONS))


@pytest.mark.parametrize("question, kind", [
    ("Total order value", "rank_risk"), ("How much money do I need for orders?", "rank_risk"), ("What should I order this week?", "rank_risk"),
    ("Which products don't need an order?", "rank_cover"), ("Worst selling product", "rank_demand"), ("Tell me about the products", "list"),
    ("Which products sell more in winter?", "festival_rank"),
])
def test_questions_about_all_products(client, question, kind):
    assert ask(client, question)["kind"] == kind


# ── Other kinds of questions ──
def test_forecast_and_its_reason(client):
    total = num(screen(client)["total_30d_forecast_units"])
    assert total in ask(client, "How much will it sell?")["card"]["title"]
    why = ask(client, "Why is the forecast high?")["card"]
    assert why["facts"][0]["value"] == f"{total} units" and "Winter" in why["why"][0]
    assert "can't say for March" in ask(client, "How many noodles will we sell in March?")["card"]["title"]


def test_meaning_festival_and_accuracy(client):
    card = ask(client, "What is safety stock?")["card"]
    assert card["facts"][0]["value"] == f"{num(screen(client)['safety_stock_units'])} units"
    assert "50% more" in ask(client, "How does Pongal change sales of rice?")["card"]["title"]
    assert "in the monsoon" in ask(client, "Does rain affect sales of mosquito repellent?")["card"]["title"]
    assert "not in the 30-day forecast" in " ".join(ask(client, "How does Diwali change sales?")["card"]["why"])
    assert len(ask(client, "How accurate is the forecast?")["card"]["table"]["rows"]) == 5


def test_old_method_name_is_understood_but_not_shown(client):
    old, new = (ask(client, f"What is {name}?")["card"] for name in ("SARIMAX", "ARIMA"))
    assert old == new and old["title"].startswith("ARIMA is a forecast method")
    table = ask(client, "How accurate is SARIMAX?")["card"]["table"]["rows"]
    assert "ARIMA" in [row[0] for row in table]
    assert "SARIMAX" not in json.dumps([old, table])
    board = client.get("/api/forecast", params={"sku": "SKU002"}).json()["forecast_res"]["leaderboard"]
    assert "ARIMA" in [m["model_name"] for m in board] and "SARIMAX" not in json.dumps(board)


# ── Questions about one of the five forecast methods ──
METHOD_NAMES = {"ARIMA": "ARIMA", "SARIMAX": "ARIMA", "XGBoost": "XGBoost", "Holt-Winters": "ExponentialSmoothing",
                "the moving average": "MovingAverage_14d", "the seasonal + festival regression": "Seasonal + festival regression"}


def leaderboard(client, sku):
    board = client.get("/api/forecast", params={"sku": sku, "include_llm": "false"}).json()["forecast_res"]["leaderboard"]
    return sorted(board, key=lambda m: m["mape"])


@pytest.mark.parametrize("name, title", [
    ("ARIMA", "ARIMA does not look for weekly patterns, seasons or festivals"),
    ("SARIMAX", "ARIMA does not look for weekly patterns, seasons or festivals"),
    ("the moving average", "The 14-day moving average does not look for weekly patterns, seasons or festivals"),
    ("Holt-Winters", "Holt-Winters follows the weekly pattern, but not seasons or festivals"),
    ("XGBoost", "XGBoost learns weekly patterns, seasons and festivals, but does not look ahead to the next festival"),
    ("the seasonal + festival regression", "Seasonal + festival regression uses weekly patterns, the time of year and festivals"),
])
@pytest.mark.parametrize("question", [
    "Does {} capture weekly patterns and festivals like Diwali?", "Does {} use seasonality?", "Can {} handle weekends?", "Why does {} miss festivals?",
])
def test_what_a_method_looks_for(client, question, name, title):
    r = ask(client, question.format(name))
    assert r["kind"] == "method_patterns" and r["card"]["title"] == title
    assert "Diwali" not in r["answer"] and "SARIMAX" not in r["answer"]


def test_xgboost_really_does_not_look_ahead_to_festivals():
    """The answer says so. If the forecaster changes, this fails and the text must change too."""
    from src.forecasting.xgboost_model import XGBoostForecaster
    seen = []

    class Model:
        def predict(self, x):
            seen.append(x.iloc[0].to_dict())
            return [100.0]

    f = XGBoostForecaster()
    f.model, f.is_fitted, f.last_train_date = Model(), True, pd.Timestamp("2026-10-15")
    f.last_row = pd.Series({"day_of_week": 3, "month": 10, "is_any_festival_period": 0, "days_to_nearest_festival": 24, "lag_7": 90.0})
    f.feature_names = list(f.last_row.index)
    f.predict(30)                                                     # Diwali, 8 November 2026, is inside these 30 days
    assert len({x["day_of_week"] for x in seen}) == 7 and {x["month"] for x in seen} == {10, 11}
    assert {(x["is_any_festival_period"], x["days_to_nearest_festival"], x["lag_7"]) for x in seen} == {(0, 24, 90.0)}


@pytest.mark.parametrize("sku", ["SKU002", "SKU006", "SKU020"])      # each has another best method
@pytest.mark.parametrize("name", METHOD_NAMES)
@pytest.mark.parametrize("question", [
    "Why is {} less accurate than the best method here?", "Why is {} worse than the others?", "Why is {} the best method?",
])
def test_why_a_method_is_better_or_worse(client, question, name, sku):
    r = ask(client, question.format(name), sku_id=sku)
    board, method = leaderboard(client, sku), METHOD_NAMES[name]
    error = {m["model_name"]: f"{m['mape']:.1f}%" for m in board}
    best, shown = board[0]["model_name"], METHOD_LABEL.get(method, method)
    assert r["kind"] == "method_gap" and "SARIMAX" not in r["answer"]
    assert shown in r["card"]["title"].replace("the 14-day", "14-day") and error[method] in r["card"]["title"]
    if method == best:
        assert "lowest error" in r["card"]["title"]
    else:
        assert error[best] in r["card"]["title"]
        assert r["card"]["why"][0].startswith(f"The best method for this product is {METHOD_LABEL.get(best, best)}")
    assert [row[1] for row in r["card"]["table"]["rows"]] == [error[m["model_name"]] for m in board]


def test_two_methods_with_almost_the_same_error(client):
    title = ask(client, "Why is Holt-Winters less accurate than the best method?", sku_id="SKU003")["card"]["title"]
    assert "6.21%" in title and "6.20%" in title                      # both would be shown as 6.2%


@pytest.mark.parametrize("name", METHOD_NAMES)
def test_how_accurate_one_method_is(client, name):
    r = ask(client, f"How accurate is {name}?")
    mape = next(m["mape"] for m in leaderboard(client, "SKU002") if m["model_name"] == METHOD_NAMES[name])
    assert r["kind"] == "accuracy" and f"{mape:.1f}% off" in r["card"]["title"]


def test_method_question_that_names_a_product(client):
    r = ask(client, "Why is ARIMA less accurate than the best method for honey?")
    assert r["kind"] == "method_gap" and "Pure Honey 500g" in r["card"]["title"]
    ask(client, "Why is XGBoost less accurate than the best method?")
    again = ask(client, "What about chips?")
    assert again["kind"] == "method_gap" and again["card"]["title"].startswith("For Premium Chips 150g, XGBoost was")


@pytest.mark.parametrize("sku", ["SKU002", "SKU006", "SKU020"])
def test_is_a_method_used(client, sku):
    best = leaderboard(client, sku)[0]["model_name"]
    for name, method in METHOD_NAMES.items():
        r = ask(client, f"Is {name} used for this product?", sku_id=sku)
        assert r["kind"] == "method_used"
        assert r["card"]["title"].startswith("Yes, " if method == best else "No, ") and METHOD_LABEL.get(best, best) in r["card"]["title"]


def test_winter_is_still_a_season(client):
    assert ask(client, "How do winters change sales of honey?")["kind"] == "festival"
    assert ask(client, "Which products sell more in winter?")["kind"] == "festival_rank"
    assert "in winter" not in ask(client, "What is Holt-Winters?")["answer"]


def test_method_names_do_not_look_like_other_words():
    for name in METHOD_NAMES:
        q = understand(f"Tell me about {name}")
        assert q.method and not q.festival and q.kind not in ("sales", "festival", "accuracy"), name


@pytest.mark.parametrize("question, kind", [
    ("What is the weather today?", "off_topic"),
    ("asdf qwer", "unclear"),
    ("Should I reorder shampoo?", "unknown_product"),
    ("Should I reorder SKU099?", "unknown_product"),
    ("Is this real data?", "data"),
    ("What is the profit?", "no_costs"),
    ("Can you place the order for me?", "cannot_order"),
    ("Which category sells the most?", "unclear"),
    ("What is today's date?", "date"),
])
def test_it_says_so_when_it_cannot_answer(client, question, kind):
    r = ask(client, question)
    assert r["kind"] == kind and not r["tools_called"] and r["card"]["asks"]


def test_two_oils_are_not_guessed(client):
    r = ask(client, "Should I reorder oil?")
    assert {a["label"] for a in r["card"]["asks"]} == {"Coconut Hair Oil 200ml", "Sunflower Oil 1L"}
    assert "Sunflower Oil 1L" in ask(client, "Should I reorder sunflower oil?")["card"]["title"]


def test_follow_up_repeats_the_last_question(client):
    ask(client, "What if I cut the price by 20%?")
    rows = {r[0]: r[2] for r in ask(client, "What about chips?")["card"]["table"]["rows"]}
    assert rows["Order"] == num(whatif(client, "SKU015", sim_price_mult=-20)["recommended_po_qty_units"])


def test_every_follow_up_button_gets_a_real_answer(client):
    questions = ["Should I reorder it?", "Should I reorder honey?", "How much will it sell?", "Why is the forecast high?", "What if demand rises?",
                 "What if demand doubles?", "Which products run out first?", "Compare noodles and biscuits", "Which region sells the most?",
                 "How does Diwali change sales?", "Which festivals are coming up?", "What is safety stock?", "How accurate is the forecast?",
                 "What is the price?", "List all products", "hi", "Should I reorder oil?",
                 "Does ARIMA use seasonality?", "Why is ARIMA less accurate?", "Does XGBoost use festivals?", "Why is Holt-Winters worse?",
                 "Does Holt-Winters use festivals?", "Does the moving average use festivals?", "Does the regression use festivals?"]
    asks = {a["ask"] for q in questions for a in ask(client, q)["card"]["asks"]}
    assert len(asks) > 20
    for question in sorted(asks):
        assert ask(client, question)["kind"] not in ("unclear", "off_topic", "unknown_product", "what_if_missing"), question


def test_words_inside_other_words_are_not_products():
    assert understand("What if the price drops 10%?").products == []          # "price" contains "rice"
    assert understand("How steady is the forecast?").products == []           # "steady" contains "tea"
    assert understand("Compare rice, tea and chips").products == ["SKU011", "SKU013", "SKU015"]


def test_visitors_do_not_share_a_chat():
    with TestClient(main.app) as one, TestClient(main.app) as two:
        ask(one, "What if I cut the price by 20%?")
        ask(two, "How much will it sell?")
        assert one.cookies["ds_chat_id"] != two.cookies["ds_chat_id"]
        two.post("/api/agent/reset")
        assert ask(one, "What about chips?")["kind"] == "what_if"
        assert ask(two, "What about chips?")["kind"] == "summary"


def test_bad_settings_do_not_break_the_chat(client):
    assert ask(client, "Should I reorder it?", current_stock="abc", region="MOON", lead_time=None, service_level=5)["card"]
    assert client.post("/api/agent/chat", json={"query": "Should I reorder chips?", "session_context": "x"}).status_code == 200
    assert client.post("/api/agent/chat", json={"query": " "}).status_code == 400


def test_ready_made_checks_use_the_page_settings(client):
    page = {**PAGE, "lead_time": 21, "region": "NORTH", "current_stock": 5000}
    plan = screen(client, lead_time=21, region="NORTH", stock=5000)
    review = client.post("/api/agent/warroom", json={"query": "Review SKU002", "session_context": page}).json()
    metrics = {k: v for r in review["specialist_reports"] for k, v in r["metrics"].items()}
    assert metrics["recommended_po_qty_units"] == plan["recommended_po_qty_units"]
    assert metrics["holding_cost_inr"] == plan["monthly_holding_cost_inr"]
    cases = client.post("/api/agent/scenarios", json=page).json()["scenarios"]
    assert cases[0]["recommended_po_qty"] == plan["recommended_po_qty_units"]
    assert cases[0]["total_30d_forecast"] == plan["total_30d_forecast_units"]
    brief = client.post("/api/agent/brief", json={"session_context": page}).json()
    row = next(p for p in brief["critical_skus"] if p["sku_id"] == "SKU002")
    assert row["order_units"] == plan["recommended_po_qty_units"]


def test_gemini_gets_the_page_settings_when_it_leaves_them_out(client, monkeypatch):
    server = fake_gemini.start()
    monkeypatch.setenv("GOOGLE_GEMINI_BASE_URL", f"http://127.0.0.1:{server.server_port}")
    monkeypatch.setenv("GEMINI_API_KEY", fake_gemini.TEST_KEY)
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.6-flash")
    r = client.post("/api/agent/chat", json={"query": "Should I reorder it?", "session_context": {**PAGE, "sku_id": "SKU001", "lead_time": 21, "region": "NORTH"}}).json()
    server.shutdown()
    assert r["engine"] == "gemini"
    result = json.loads(r["steps"][1]["result"])
    plan = screen(client, "SKU001", region="NORTH", lead_time=21)
    assert result["recommended_po_qty_units"] == plan["recommended_po_qty_units"] and result["lead_time_days"] == 21

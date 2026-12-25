"""
DemandSense AI: calculations the Ask screen can use
===================================================
Each tool answers one kind of question. All of them use the same forecast, the same
stock formulas and the same settings (stock, delivery time, service level, region) as
the other screens, so the chat and the screens always show the same numbers.

Dates are counted from the first day of the forecast, not from today's date, because the
sample data ends on a fixed day.

Author: Anshul Silhare
"""

import os, re, sys, logging, json, gzip
from datetime import timedelta
import pandas as pd

_PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _PROJECT_ROOT not in sys.path:
    sys.path.insert(0, _PROJECT_ROOT)

from src.agent_harness import ToolRegistry
logger = logging.getLogger("demandsense.agent.tools")

tools = ToolRegistry()  # Global instance

from config import PRODUCTS, REGIONS, INDIAN_FESTIVALS, SERVICE_LEVELS, DEFAULT_LEAD_TIME_DAYS
from src.data_generator import IndianFMCGDataGenerator
from src.feature_engine import IndianSeasonalityEngine
from src.forecasting.auto_selector import ModelAutoSelector
from src.business_impact import OperationsImpactCalculator

# ── IN-MEMORY CACHE & PRECOMPUTED ARTIFACT INTEGRATION ──
_CACHE = {
    "raw_df": None,
    "featured_dfs": {},
    "forecast_cache": {},
}

_PRECOMPUTED_BUNDLE = None
_FEATURED_SALES_DF = None

def _get_precomputed_bundle():
    global _PRECOMPUTED_BUNDLE
    if _PRECOMPUTED_BUNDLE is None:
        cache_path = os.path.join(_PROJECT_ROOT, "data", "processed", "precomputed_forecasts.json.gz")
        if os.path.exists(cache_path):
            try:
                with gzip.open(cache_path, "rt", encoding="utf-8") as f:
                    _PRECOMPUTED_BUNDLE = json.load(f)
            except Exception as e:
                logger.warning(f"[Agent Tools] Failed loading precomputed bundle: {e}")
                _PRECOMPUTED_BUNDLE = {}
        else:
            _PRECOMPUTED_BUNDLE = {}
    return _PRECOMPUTED_BUNDLE

def _get_featured_sales_df():
    global _FEATURED_SALES_DF
    if _FEATURED_SALES_DF is None:
        csv_path = os.path.join(_PROJECT_ROOT, "data", "processed", "featured_sales.csv")
        if os.path.exists(csv_path):
            try:
                # Only the columns the tools need: the free server has little memory
                _FEATURED_SALES_DF = pd.read_csv(
                    csv_path, parse_dates=["date"], usecols=["date", "sku_id", "region_id", "units_sold", "revenue_inr"])
            except Exception as e:
                logger.warning(f"[Agent Tools] Failed loading featured_sales.csv: {e}")
                _FEATURED_SALES_DF = None
    return _FEATURED_SALES_DF

def _get_raw_data() -> pd.DataFrame:
    if _CACHE["raw_df"] is None:
        logger.info("[Agent Tools] Generating shared base FMCG dataset...")
        gen = IndianFMCGDataGenerator()
        _CACHE["raw_df"] = gen.generate()
    return _CACHE["raw_df"]

def _get_featured_sku_data(sku_id: str) -> pd.DataFrame:
    if sku_id not in _CACHE["featured_dfs"]:
        featured_all = _get_featured_sales_df()
        if featured_all is not None and "sku_id" in featured_all:
            sku_df = featured_all[featured_all["sku_id"] == sku_id].copy()
            if not sku_df.empty:
                agg_df = sku_df.groupby("date").agg({
                    "units_sold": "sum",
                    "revenue_inr": "sum"
                }).reset_index()
                agg_df["sku_id"] = sku_id
                agg_df["region_id"] = "ALL"
                engine = IndianSeasonalityEngine()
                _CACHE["featured_dfs"][sku_id] = engine.engineer_features(agg_df)
                return _CACHE["featured_dfs"][sku_id]

        # Fallback to generator
        df = _get_raw_data()
        sku_df = df[df["sku_id"] == sku_id].copy()
        agg_df = sku_df.groupby("date").agg({
            "units_sold": "sum",
            "revenue_inr": "sum"
        }).reset_index()
        agg_df["sku_id"] = sku_id
        agg_df["region_id"] = "ALL"
        engine = IndianSeasonalityEngine()
        _CACHE["featured_dfs"][sku_id] = engine.engineer_features(agg_df)
    return _CACHE["featured_dfs"][sku_id]

def _get_sku_forecast(sku_id: str) -> dict:
    if sku_id not in _CACHE["forecast_cache"]:
        bundle = _get_precomputed_bundle()
        # Look up default_SKUxxx or SKUxxx
        key = f"default_{sku_id}" if f"default_{sku_id}" in bundle else (sku_id if sku_id in bundle else None)
        if key and key in bundle:
            entry = bundle[key]
            fc_res = entry.get("forecast_res", {})
            winning_forecast = pd.DataFrame(fc_res.get("winning_forecast", []))
            _CACHE["forecast_cache"][sku_id] = {
                "winning_model_name": fc_res.get("winning_model_name", "Auto-ML"),
                "winning_metrics": fc_res.get("winning_metrics", {}),
                "winning_forecast": winning_forecast,
                "all_models_metrics": fc_res.get("all_models_metrics", {})
            }
            return _CACHE["forecast_cache"][sku_id]

        # Fallback to on-the-fly training
        featured_df = _get_featured_sku_data(sku_id)
        selector = ModelAutoSelector(test_days=60)
        _CACHE["forecast_cache"][sku_id] = selector.evaluate_and_select(featured_df)
    return _CACHE["forecast_cache"][sku_id]


# ── SHARED SETTINGS AND HELPERS ──
DEFAULT_STOCK = 25000        # same start value as the screens
ELASTICITY = -1.2            # a 10% lower price lifts demand by 12% (assumed, same as the What-if screen)
FORECAST_DAYS = 30
MONTH_SEASONS = [            # same months as src/feature_engine.py
    ("winter", "Winter", {11, 12, 1, 2}),
    ("wedding", "Wedding season", {11, 12, 1, 2, 4, 5}),
    ("summer", "Summer", {4, 5}),
    ("monsoon", "Monsoon", {6, 7, 8, 9}),
]
SEASON_NAMES = {"monsoon": "the monsoon", "winter": "winter", "summer": "summer", "wedding": "the wedding season"}
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
_HISTORY = {}

PLAN_SETTINGS = {
    "current_stock": {"type": "integer", "description": "Units in stock now."},
    "region": {"type": "string", "enum": ["ALL"] + [r["id"] for r in REGIONS], "description": "ALL means all India."},
    "lead_time_days": {"type": "integer", "description": "Days from order to delivery."},
    "service_level": {"type": "string", "enum": list(SERVICE_LEVELS), "description": "A = 99%, B = 95%, C = 90%."},
}
SKU_PARAM = {"type": "string", "description": "Product code, SKU001 to SKU020."}


def _params(required=(), **props):
    return {"type": "object", "properties": props, "required": list(required)}


def get_product(sku_id: str) -> dict:
    """The product for a code such as SKU002, SKU-2 or sku 2. Raises ValueError if there is none."""
    m = re.fullmatch(r"\s*sku[\s\-#]*(\d{1,3})\s*", str(sku_id), re.IGNORECASE)
    code = f"SKU{int(m.group(1)):03d}" if m else str(sku_id)
    product = next((p for p in PRODUCTS if p["sku_id"] == code), None)
    if not product:
        raise ValueError(f"There is no product {sku_id}. Codes run from {PRODUCTS[0]['sku_id']} to {PRODUCTS[-1]['sku_id']}.")
    return product


def region_name(region: str) -> str:
    return next((r["name"] for r in REGIONS if r["id"] == region), "All India")


def _history(sku_id: str, region: str) -> pd.DataFrame:
    """Units sold per day for one product, in one region or all India."""
    key = (sku_id, region)
    if key not in _HISTORY:
        sales = _get_featured_sales_df()
        if sales is None:
            sales = _get_raw_data()
        rows = sales[sales["sku_id"] == sku_id]
        if region != "ALL":
            rows = rows[rows["region_id"] == region]
        _HISTORY[key] = rows.groupby("date")["units_sold"].sum().reset_index().sort_values("date")
    return _HISTORY[key]


def _forecast(sku_id: str, region: str) -> pd.DataFrame:
    """The 30-day forecast. A region gets its share of past sales, as on the Forecast screen."""
    df = _get_sku_forecast(sku_id)["winning_forecast"].head(FORECAST_DAYS).copy()
    if region != "ALL":
        total = _history(sku_id, "ALL")["units_sold"].sum()
        share = _history(sku_id, region)["units_sold"].sum() / total if total > 0 else 1.0
        df["predicted_units"] = (df["predicted_units"] * share).round(1)
    df["date"] = pd.to_datetime(df["date"])
    return df


def _settings(current_stock, region, lead_time_days, service_level):
    region = str(region or "ALL").upper()
    if region != "ALL" and region not in {r["id"] for r in REGIONS}:
        raise ValueError(f"There is no region {region}.")
    level = str(service_level or "A").strip().upper()[:1]
    return max(0, int(current_stock)), region, max(1, int(lead_time_days)), level if level in SERVICE_LEVELS else "A"


def page_settings(context: dict) -> dict:
    """Stock, region, delivery time and service level sent by the page. Bad values become the start values."""
    context = context if isinstance(context, dict) else {}

    def number(key, start):
        try:
            return int(float(context.get(key, start)))
        except (TypeError, ValueError, OverflowError):
            return start
    try:
        stock, region, lead, level = _settings(number("current_stock", DEFAULT_STOCK), context.get("region"),
                                               number("lead_time", DEFAULT_LEAD_TIME_DAYS), context.get("service_level"))
    except ValueError:
        stock, region, lead, level = DEFAULT_STOCK, "ALL", DEFAULT_LEAD_TIME_DAYS, "A"
    return {"current_stock": stock, "region": region, "lead_time_days": lead, "service_level": level}


def _iso(day) -> str:
    return pd.Timestamp(day).strftime("%Y-%m-%d")


def _plan(product, forecast, history, stock, lead_time, level) -> dict:
    """Stock plan from the shared formulas in business_impact.py, plus the two dates people ask for."""
    impact = OperationsImpactCalculator(lead_time_days=lead_time).calculate_sku_impact(
        product_info=product, historical_df=history, forecast_df=forecast, current_stock=stock, abc_class=level)
    days = impact["inventory_trajectory"]
    empty = days[days["projected_stock"] <= 0]
    order_by = pd.to_datetime(impact["po_trigger_date"], format="%d %b %Y", errors="coerce")
    order_qty = int(impact["recommended_po_qty_units"])
    return {
        "total_30d_forecast_units": int(impact["total_30d_forecast_units"]),
        "current_stock": stock,
        "days_of_supply": float(impact["days_of_supply"]),
        "runs_out_date": None if empty.empty else _iso(empty.iloc[0]["date"]),
        "reaches_reorder_point_date": None if pd.isna(order_by) else _iso(order_by),
        "safety_stock_units": int(impact["safety_stock_units"]),
        "reorder_point_units": int(impact["reorder_point_units"]),
        "recommended_po_qty_units": order_qty,
        "recommended_po_value_inr": float(impact["recommended_po_value_inr"]),
        "stockout_risk_units": int(impact["stockout_risk_units"]),
        "revenue_at_risk_inr": float(impact["revenue_at_risk_inr"]),
        "monthly_holding_cost_inr": float(impact["monthly_holding_cost_inr"]),
        "po_trigger_status": impact["po_trigger_status"],
    }


def _basis(forecast, region, lead_time, level) -> dict:
    return {
        "region": region,
        "lead_time_days": lead_time,
        "service_level_pct": SERVICE_LEVELS[level]["target_pct"],
        "forecast_start": _iso(forecast["date"].iloc[0]),
        "forecast_end": _iso(forecast["date"].iloc[-1]),
    }


def forecast_window() -> tuple:
    """First and last day of the forecast, the same for every product."""
    dates = _forecast(PRODUCTS[0]["sku_id"], "ALL")["date"]
    return dates.iloc[0], dates.iloc[-1]


def festivals_between(start, end) -> list:
    found = [(pd.Timestamp(d), key) for key, info in INDIAN_FESTIVALS.items() for d in info["dates"]
             if start <= pd.Timestamp(d) <= end]
    return sorted(found)


# ── TOOLS ──
@tools.register(
    name="list_available_skus",
    description="List the 20 products with code, category and price.",
    parameters=_params(),
)
def list_available_skus() -> dict:
    return {"total_skus": len(PRODUCTS), "products": [
        {"sku_id": p["sku_id"], "name": p["name"], "category": p["category"], "price_inr": p["base_price"]}
        for p in PRODUCTS
    ]}


@tools.register(
    name="run_demand_forecast",
    description="Expected sales of one product for the next 1 to 30 days, with recent sales, the forecast method and its average error.",
    parameters=_params(["sku_id"], sku_id=SKU_PARAM, region=PLAN_SETTINGS["region"],
                       days={"type": "integer", "description": "How many days from the start of the forecast, 1 to 30."}),
)
def run_demand_forecast(sku_id: str, region: str = "ALL", days: int = FORECAST_DAYS) -> dict:
    product = get_product(sku_id)
    _, region, lead, level = _settings(0, region, DEFAULT_LEAD_TIME_DAYS, "A")
    sku_id = product["sku_id"]
    result = _get_sku_forecast(sku_id)
    forecast = _forecast(sku_id, region)
    history = _history(sku_id, region)
    days = min(FORECAST_DAYS, max(1, int(days)))
    units = forecast["predicted_units"]
    year_ago = history[history["date"].between(forecast["date"].iloc[0] - pd.DateOffset(years=1),
                                               forecast["date"].iloc[-1] - pd.DateOffset(years=1))]
    first, last = units.head(7).mean(), units.tail(7).mean()
    return {
        "sku_id": sku_id,
        "sku_name": product["name"],
        "category": product["category"],
        **_basis(forecast, region, lead, level),
        "days": days,
        "units_in_those_days": int(round(units.head(days).sum())),
        "period_end": _iso(forecast["date"].iloc[days - 1]),
        "total_30d_forecast_units": int(round(units.sum())),
        "avg_daily_forecast": float(units.mean()),
        "forecast_trend": "up" if last > first * 1.02 else "down" if last < first * 0.98 else "flat",
        "sold_last_30_days_units": int(history["units_sold"].tail(30).sum()),
        "history_end": _iso(history["date"].iloc[-1]),
        "sold_same_days_last_year_units": int(year_ago["units_sold"].sum()),
        "sales_value_30d_inr": float(round(units.sum()) * product["base_price"]),
        "winning_model": result.get("winning_model_name"),
        "mape_pct": float(result.get("winning_metrics", {}).get("mape") or 0),
    }


@tools.register(
    name="check_inventory_status",
    description="Whether and when to reorder one product: the day stock runs out, how much to order and by when, safety stock, reorder point and value.",
    parameters=_params(["sku_id"], sku_id=SKU_PARAM, **PLAN_SETTINGS),
)
def check_inventory_status(sku_id: str, current_stock: int = DEFAULT_STOCK, region: str = "ALL",
                           lead_time_days: int = DEFAULT_LEAD_TIME_DAYS, service_level: str = "A") -> dict:
    product = get_product(sku_id)
    stock, region, lead, level = _settings(current_stock, region, lead_time_days, service_level)
    forecast = _forecast(product["sku_id"], region)
    result = _get_sku_forecast(product["sku_id"])
    return {
        "sku_id": product["sku_id"],
        "sku_name": product["name"],
        "category": product["category"],
        **_basis(forecast, region, lead, level),
        **_plan(product, forecast, _history(product["sku_id"], region), stock, lead, level),
        "winning_model": result.get("winning_model_name"),
        "mape_pct": float(result.get("winning_metrics", {}).get("mape") or 0),
    }


@tools.register(
    name="run_whatif_scenario",
    description="Compare the current plan with a case where price, demand, an offer or the delivery time changes. Use the numbers from the question. Percent values: 20 means 20% more, -20 means 20% less.",
    parameters=_params(["sku_id"], sku_id=SKU_PARAM,
        price_change_pct={"type": "number", "description": "Change of the selling price in percent."},
        promo_lift_pct={"type": "number", "description": "Extra demand from an offer in percent."},
        demand_change_pct={"type": "number", "description": "Any other change of demand in percent."},
        lead_time_change_days={"type": "integer", "description": "Extra days until delivery. Negative means faster."},
        **PLAN_SETTINGS),
)
def run_whatif_scenario(sku_id: str, price_change_pct: float = 0.0, promo_lift_pct: float = 0.0,
                        demand_change_pct: float = 0.0, lead_time_change_days: int = 0,
                        current_stock: int = DEFAULT_STOCK, region: str = "ALL",
                        lead_time_days: int = DEFAULT_LEAD_TIME_DAYS, service_level: str = "A") -> dict:
    product = get_product(sku_id)
    stock, region, lead, level = _settings(current_stock, region, lead_time_days, service_level)
    history = _history(product["sku_id"], region)
    forecast = _forecast(product["sku_id"], region)

    new_lead = max(1, lead + int(lead_time_change_days))
    price_change = price_change_pct / 100.0
    scale = max(0.0, (1 + demand_change_pct / 100.0) * (1 + price_change * ELASTICITY) * (1 + promo_lift_pct / 100.0))
    new_price = product["base_price"] * (1 + price_change)
    changed = forecast.copy()
    changed["predicted_units"] = changed["predicted_units"] * scale

    return {
        "sku_id": product["sku_id"],
        "sku_name": product["name"],
        **_basis(forecast, region, lead, level),
        "scenario_parameters": {
            "price_change_pct": price_change_pct,
            "promo_lift_pct": promo_lift_pct,
            "demand_change_pct": demand_change_pct,
            "lead_time_change_days": lead_time_change_days,
            "effective_lead_time": new_lead,
            "effective_price": round(new_price, 2),
            "price_sensitivity": ELASTICITY,
            "net_demand_multiplier": round(scale, 3),
        },
        "simulated_impact": _plan({**product, "base_price": new_price}, changed, history, stock, new_lead, level),
        "baseline_comparison": _plan(product, forecast, history, stock, lead, level),
    }


@tools.register(
    name="rank_products",
    description="Look at all products at once. by=risk: which run out first and what to order. by=demand or by=sales_value: which sell most. by=longest_cover: which have the most days of stock. by=festival: which sell more at one festival or in one season.",
    parameters=_params((), by={"type": "string", "enum": ["risk", "demand", "sales_value", "longest_cover", "festival"]},
        festival={"type": "string", "enum": [*INDIAN_FESTIVALS, *SEASON_NAMES], "description": "Needed only for by=festival."},
        category={"type": "string", "enum": sorted({p["category"] for p in PRODUCTS})},
        **PLAN_SETTINGS),
)
def rank_products(by: str = "risk", festival: str = None, category: str = None, current_stock: int = DEFAULT_STOCK,
                  region: str = "ALL", lead_time_days: int = DEFAULT_LEAD_TIME_DAYS, service_level: str = "A") -> dict:
    stock, region, lead, level = _settings(current_stock, region, lead_time_days, service_level)
    if by == "festival" and festival not in {**INDIAN_FESTIVALS, **SEASON_NAMES}:
        raise ValueError("Name a festival or season: " + ", ".join([*INDIAN_FESTIVALS, *SEASON_NAMES]))
    rows, basis = [], {}
    for product in PRODUCTS:
        if category and product["category"] != category:
            continue
        forecast = _forecast(product["sku_id"], region)
        basis = basis or _basis(forecast, region, lead, level)
        plan = _plan(product, forecast, _history(product["sku_id"], region), stock, lead, level)
        rows.append({
            "sku_id": product["sku_id"], "name": product["name"], "category": product["category"],
            "status": "runs_out" if plan["runs_out_date"] else "low" if plan["reaches_reorder_point_date"] else "enough",
            "days_of_supply": plan["days_of_supply"], "runs_out": plan["runs_out_date"],
            "low_from": plan["reaches_reorder_point_date"],
            "order_units": plan["recommended_po_qty_units"],
            "order_by": plan["reaches_reorder_point_date"] if plan["recommended_po_qty_units"] else None,
            "order_value_inr": plan["recommended_po_value_inr"],
            "units_short": plan["stockout_risk_units"], "forecast_units": plan["total_30d_forecast_units"],
            "sales_value_inr": plan["total_30d_forecast_units"] * product["base_price"],
            **({"festival_multiplier": product["seasonality"].get(festival, 1.0)} if by == "festival" else {}),
        })
    group = {"runs_out": 0, "low": 1, "enough": 2}
    order = {
        "demand": lambda r: -r["forecast_units"],
        "sales_value": lambda r: -r["sales_value_inr"],
        "longest_cover": lambda r: -r["days_of_supply"],
        "festival": lambda r: -r.get("festival_multiplier", 1.0),
    }.get(by, lambda r: (group[r["status"]], r["runs_out"] or r["low_from"] or "", r["days_of_supply"]))
    rows.sort(key=order)
    return {
        "by": by, "festival": festival, "category": category, "current_stock_each": stock, **basis,
        "counts": {k: sum(r["status"] == k for r in rows) for k in group},
        "total_order_units": sum(r["order_units"] for r in rows),
        "total_order_value_inr": round(sum(r["order_value_inr"] for r in rows), 2),
        "products": rows,
    }


@tools.register(
    name="compare_products",
    description="Put 2 to 4 products side by side: expected sales, the day stock runs out and what to order.",
    parameters=_params(["sku_ids"], sku_ids={"type": "array", "items": {"type": "string"}, "description": "2 to 4 product codes."},
                       **PLAN_SETTINGS),
)
def compare_products(sku_ids: list, current_stock: int = DEFAULT_STOCK, region: str = "ALL",
                     lead_time_days: int = DEFAULT_LEAD_TIME_DAYS, service_level: str = "A") -> dict:
    keep = ("sku_id", "sku_name", "total_30d_forecast_units", "days_of_supply", "runs_out_date", "reaches_reorder_point_date",
            "recommended_po_qty_units", "recommended_po_value_inr", "stockout_risk_units", "mape_pct")
    found = [check_inventory_status(s, current_stock, region, lead_time_days, service_level) for s in list(sku_ids)[:4]]
    return {k: found[0][k] for k in ("region", "lead_time_days", "service_level_pct", "forecast_start", "forecast_end", "current_stock")} | {
        "products": [{k: f[k] for k in keep} for f in found]}


@tools.register(
    name="explain_forecast",
    description="Why a forecast is high or low: recent sales, the same days last year, the best and weakest weekday, and the season and festival settings that apply.",
    parameters=_params(["sku_id"], sku_id=SKU_PARAM, region=PLAN_SETTINGS["region"]),
)
def explain_forecast(sku_id: str, region: str = "ALL") -> dict:
    product = get_product(sku_id)
    facts = run_demand_forecast(product["sku_id"], region)
    recent = _history(product["sku_id"], facts["region"]).tail(364)
    by_day = recent.groupby(recent["date"].dt.day_of_week)["units_sold"].mean()
    start, end = forecast_window()
    effects = [{"name": label, "multiplier": product["seasonality"].get(key, 1.0)}
               for key, label, months in MONTH_SEASONS if start.month in months]
    for day, key in festivals_between(start, end):
        effects.append({"name": INDIAN_FESTIVALS[key]["name"], "date": _iso(day), "multiplier": product["seasonality"].get(key, 1.0)})
    return {**facts,
            "best_weekday": WEEKDAYS[int(by_day.idxmax())], "best_weekday_vs_average_pct": round((by_day.max() / by_day.mean() - 1) * 100, 1),
            "weakest_weekday": WEEKDAYS[int(by_day.idxmin())], "weakest_weekday_vs_average_pct": round((by_day.min() / by_day.mean() - 1) * 100, 1),
            "season_and_festival_settings": effects,
            "note": "The multipliers are settings used to generate the sample data."}


@tools.register(
    name="get_forecast_accuracy",
    description="The five forecast methods for one product with their average error on the last 60 days, best first.",
    parameters=_params(["sku_id"], sku_id=SKU_PARAM),
)
def get_forecast_accuracy(sku_id: str) -> dict:
    product = get_product(sku_id)
    key = f"default_{product['sku_id']}"
    board = _get_precomputed_bundle().get(key, {}).get("forecast_res", {}).get("leaderboard")
    if board is None:
        board = _get_sku_forecast(product["sku_id"])["leaderboard"].to_dict(orient="records")
    methods = sorted(({"method": m["model_name"], "mape_pct": float(m["mape"])} for m in board if m.get("status", "SUCCESS") == "SUCCESS"),
                     key=lambda m: m["mape_pct"])
    return {"sku_id": product["sku_id"], "sku_name": product["name"], "test_days": 60, "methods": methods,
            "note": "Sample data. Real sales would be harder to forecast."}


@tools.register(
    name="get_upcoming_festivals",
    description="Festivals in the days after the forecast starts. With a product code it also says how much that product's sales rise or fall.",
    parameters=_params((), days_ahead={"type": "integer", "description": "1 to 90 days."}, sku_id=SKU_PARAM),
)
def get_upcoming_festivals(days_ahead: int = 60, sku_id: str = None) -> dict:
    product = get_product(sku_id) if sku_id else None
    start, forecast_end = forecast_window()
    days_ahead = min(90, max(1, int(days_ahead)))
    upcoming = []
    for day, key in festivals_between(start, start + timedelta(days=days_ahead)):
        info = INDIAN_FESTIVALS[key]
        upcoming.append({
            "festival_id": key, "festival_name": info["name"], "date": _iso(day), "days_until": (day - start).days,
            "extra_demand_starts": _iso(day - timedelta(days=info["ramp_up_days"])),
            "in_forecast": bool(day <= forecast_end),
            **({"demand_multiplier": product["seasonality"].get(key, 1.0)} if product else {}),
        })
    return {"counted_from": _iso(start), "window_days": days_ahead, "total_upcoming": len(upcoming), "festivals": upcoming}


@tools.register(
    name="compare_regions",
    description="Expected 30-day sales of one product in each of the five regions.",
    parameters=_params(["sku_id"], sku_id=SKU_PARAM),
)
def compare_regions(sku_id: str) -> dict:
    product = get_product(sku_id)
    rows = [{"region": r["id"], "name": r["name"], "forecast_units": int(round(_forecast(product["sku_id"], r["id"])["predicted_units"].sum()))}
            for r in REGIONS]
    total = int(round(_forecast(product["sku_id"], "ALL")["predicted_units"].sum()))
    return {"sku_id": product["sku_id"], "sku_name": product["name"], "all_india_units": total,
            "regions": sorted(rows, key=lambda r: -r["forecast_units"])}

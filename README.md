<div align="center">

# 🔮 DemandSense AI
### *Demand forecasting and stock planning for Indian FMCG products, on generated sample data*

[![FastAPI](https://img.shields.io/badge/FastAPI-0.104+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python 3.11](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![XGBoost](https://img.shields.io/badge/XGBoost-2.0+-EB392E?style=for-the-badge&logo=xgboost&logoColor=white)](https://xgboost.readthedocs.io/)
[![Streamlit](https://img.shields.io/badge/Streamlit-Optional-FF4B4B?style=for-the-badge&logo=streamlit&logoColor=white)](https://streamlit.io/)
[![Docker](https://img.shields.io/badge/Docker-Containerized-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://demandsense-ai-zagb.onrender.com/)

<br/>

| Sample data | Forecast methods | Products | Regions | Order rule |
| :---: | :---: | :---: | :---: | :---: |
| **109,600 daily records**<br/><sub>2023 to 2025, generated</sub> | **5 compared**<br/><sub>on the last 60 days</sub> | **20**<br/><sub>Indian FMCG</sub> | **5**<br/><sub>Delhi NCR, Mumbai, Chennai, Kolkata, Nagpur</sub> | **Demand + safety stock - stock**<br/><sub>for the next 30 days</sub> |

<br/>

**[🚀 Live Demo](https://demandsense-ai-zagb.onrender.com/)** • **[The Six Screens](#the-six-screens)** • **[📊 How the Forecast Method Is Chosen](#-how-the-forecast-method-is-chosen)** • **[📐 Formulas](#-formulas)** • **[⚡ REST API Reference](#-rest-api-reference)** • **[🤝 Connect on LinkedIn](https://www.linkedin.com/in/anshul-silhare)**

---

</div>

## What You See First

The first screen answers three questions: what demand is expected, which products are at risk, and what to do next.

![Overview screen: 11 of 20 products run out in the next 30 days, with the order to place first](docs/screenshots/overview.png)

**All data is generated sample data, not a real company.** Stock is an assumed number that you can change on the page. The [live demo](https://demandsense-ai-zagb.onrender.com/) runs on a free server, so the first load can take about a minute.

---

## 🎯 Why This Matters

Demand for everyday goods in India moves with **festivals whose dates shift every year (Diwali, Holi, Navratri, Eid)**, the **monsoon** and **salary days**. A wrong forecast costs money both ways:

* **Too little stock** means lost sales in the weeks when people buy the most.
* **Too much stock** ties up cash and can expire. This project assumes a holding cost of 25% of product value a year.

DemandSense AI compares five forecast methods, works out safety stock and reorder points, tests what-if cases and drafts the order.

```
 ╭────────────────────────────────────────────────────────────────────────╮
 │              Sample Sales Data and 46 Calculated Features              │
 │            20 Products · 5 Regions · 109,600 Daily Records             │
 ╰───────────────────────────────────┬────────────────────────────────────╯
                                     │
                                     ▼
 ╭────────────────────────────────────────────────────────────────────────╮
 │                      5 Forecast Methods Compared                       │
 │       WMA · Holt-Winters · ARIMA · Seasonal Regression · XGBoost       │
 ╰───────────────────────────────────┬────────────────────────────────────╯
                                     │
                                     ▼
 ╭────────────────────────────────────────────────────────────────────────╮
 │                             Stock Planning                             │
 │           Safety Stock · Reorder Point · Days of Stock Left            │
 │                        Sales Value at Risk (₹)                         │
 ╰───────────────────────────────────┬────────────────────────────────────╯
                                     │
                                     ▼
 ╭────────────────────────────────────────────────────────────────────────╮
 │                              Ask Screen                                │
 │      Chat · Product Review · Compare Cases · All Products              │
 ╰───────────────────────────────────┬────────────────────────────────────╯
                                     │
                     ┌───────────────┴───────────────┐
                     ▼                               ▼
            DRAFT ORDER                     ONE-PAGE SUMMARY
             (CSV file)                        (PDF file)
```

---

## ⚡ How It Works

The flow from sales data to a draft order, in five steps:

```mermaid
flowchart TD
    subgraph L1["<b>Step 1: Data and Indian Seasons</b>"]
        direction LR
        RAW["<b>109,600 Records</b><br/>20 Products × 5 Regions × 3 Years"] --> FE["<b>46 Calculated Features</b><br/>Lags · Rolling Stats · Seasonality"]
        CAL["<b>Luni-Solar Calendar</b><br/>Diwali · Holi · Monsoon · Salary"] --> FE
    end

    subgraph L2["<b>Step 2: Five Forecast Methods</b>"]
        direction TB
        FE --> M1["<b>14d WMA</b><br/>Simple Baseline"]
        FE --> M2["<b>Holt-Winters</b><br/>Level, Trend, Week"]
        FE --> M3["<b>ARIMA</b><br/>(1,1,1)"]
        FE --> M4["<b>Seasonal + Festival</b><br/>Ridge Regression"]
        FE --> M5["<b>XGBoost</b><br/>23 Features"]
        M1 & M2 & M3 & M4 & M5 --> ARENA{"<b>Compare</b><br/>Tested on the Last 60 Days"}
        ARENA --> WINNER["<b>Method Used</b><br/>Lowest Average Error (MAPE)"]
    end

    subgraph L3["<b>Step 3: Stock Planning</b>"]
        direction LR
        WINNER --> SS["<b>Safety Stock (SS)</b><br/>Z × σ × √LT"]
        WINNER --> ROP["<b>Reorder Point (ROP)</b><br/>(d × LT) + SS"]
        SS & ROP --> RISK["<b>Sales Value at Risk (₹)</b><br/>Stockout Units × Unit Price"]
        SS & ROP --> PO["<b>Suggested Order</b><br/>max(0, 30d + SS - Current Stock)"]
    end

    subgraph L4["<b>Step 4: Product Review on the Ask Screen</b>"]
        direction TB
        RISK & PO --> DP["<b>Demand</b><br/>Trend & Festivals"]
        RISK & PO --> IC["<b>Stock</b><br/>Safety Stock & Reorder Point"]
        RISK & PO --> RA["<b>Money</b><br/>Sales at Risk & Holding Cost"]
        DP & IC & RA --> SYNTH["<b>Summary</b><br/>What the Three Views Add Up To"]
    end

    subgraph L5["<b>Step 5: Files and API</b>"]
        direction LR
        SYNTH --> PO_CSV["<b>Draft Order (CSV)</b><br/>Nothing Is Sent"]
        SYNTH --> PDF["<b>One-Page Summary (PDF)</b>"]
        SYNTH --> API["<b>FastAPI</b><br/>JSON Routes"]
    end

    L1 ==> L2 ==> L3 ==> L4 ==> L5

    style L1 fill:#0f172a,stroke:#38bdf8,stroke-width:2px,color:#f8fafc
    style L2 fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#f8fafc
    style L3 fill:#14532d,stroke:#4ade80,stroke-width:2px,color:#f8fafc
    style L4 fill:#581c87,stroke:#c084fc,stroke-width:2px,color:#f8fafc
    style L5 fill:#1c1917,stroke:#fbbf24,stroke-width:2px,color:#f8fafc
```

---

## The Six Screens

Every screen starts with the decision. Details sit lower down for people who want them. It works on phones, tablets and laptops, in a light and a dark theme.

### Overview
All 20 products in one table: when each one runs out, how many units are short, how much to order and by when. The most urgent product is on top.

### Forecast
![Forecast screen: daily sales, the 30-day forecast and the order to place](docs/screenshots/forecast.png)

* Past sales and the next 30 days, with a 95% likely range.
* All five forecast methods with their error on the last 60 days, and which one is used.
* Trend and weekly pattern, what drives the forecast, and the effect of festivals.

### Stock
![Stock screen: the run-out day, the reorder point and the units needed for 30 days](docs/screenshots/stock.png)

* The day stock runs out if nothing is ordered.
* Where the **reorder point** (order when stock falls to this level) and the **safety stock** (extra units for busy days or late deliveries) come from.
* Sales by region, and an ABC ranking of products by share of revenue.

### What-if
![What-if screen: sliders beside the result, compared with the current plan](docs/screenshots/what-if.png)

Three ready-made cases and five sliders. The result is always compared with the current plan.

| Slider | Range |
| :--- | :--- |
| Demand | -50% to +100% |
| Extra delivery time | 0 to 30 days |
| Selling price | -30% to +30% |
| Price sensitivity (elasticity) | -3.0 to 0.0 |
| Lift from an offer | 0% to +50% |

### Order
![Order screen: the draft purchase order and its dates](docs/screenshots/order.png)

* A draft purchase order with quantity, dates and value. Nothing is sent to a supplier.
* The sum behind the quantity: expected sales + safety stock - units in stock.
* Downloads: the order as a CSV file and a one-page summary as a PDF file.

### Ask
![Ask screen: a chat answer with its label and the numbers behind it](docs/screenshots/ask.png)

| Part | What it does |
| :--- | :--- |
| **Chat** | Answers questions about stock, orders, expected sales, what-if cases, festivals and meanings, for one product or for all. It uses the numbers in the question and the stock, delivery time, service level and region set on the page. |
| **Product review** | Looks at one product from three sides: demand, stock and money. |
| **Compare cases** | Puts four plans side by side: current plan, promotion, late supplier and higher price. |
| **All products** | Lists all 20 products by the day they run out, with the suggested order for each. |

Every answer has a label: `Gemini` or `Rule-based answer`. Without a Gemini key, fixed rules write the answers and everything still works.

Questions to try:

* "Which products run out first?"
* "What if I cut the price by 20% and delivery is 5 days late?"
* "I have 5,000 units of biscuits, should I order?"
* "Compare noodles and biscuits"
* "Why is the forecast for rice like this?"

The rules never guess a missing number. "What if demand rises?" gets the question "By how much?", and a question they cannot answer gets a clear no. Gemini and the rules use the same calculations: `run_demand_forecast`, `check_inventory_status`, `run_whatif_scenario`, `rank_products`, `compare_products`, `compare_regions`, `explain_forecast`, `get_forecast_accuracy`, `get_upcoming_festivals` and `list_available_skus`.

### On a phone
![Overview, What-if, Order and Ask on a phone](docs/screenshots/phone.png)

---

## 🏆 How the Forecast Method Is Chosen

Five methods are trained and then tested on the **last 60 days** of sales, which they have not seen. The one with the lowest average error is used.

Results for one sample SKU (SKU001), the same numbers the live demo shows:

| Rank | Model | MAPE (%) | RMSE | MAE | WAPE (%) |
| :---: | :--- | ---: | ---: | ---: | ---: |
| 1 | Seasonal + festival regression | 3.32 | 34.2 | 26.3 | 3.24 |
| 2 | Holt-Winters | 7.26 | 66.2 | 56.9 | 6.99 |
| 3 | XGBoost | 9.42 | 97.6 | 80.2 | 9.86 |
| 4 | 14-day weighted moving average | 10.75 | 98.6 | 82.6 | 10.15 |
| 5 | SARIMAX (see note) | 12.77 | 115.6 | 98.1 | 12.06 |

**Across all 20 SKUs** the winning model's MAPE averages **5.50%** (lowest 2.37%, highest 13.28%). Seasonal + festival regression wins 15 SKUs, Holt-Winters 4 and XGBoost 1.

How to read these numbers:
* The sales data is synthetic, generated by `src/data_generator.py` from the same festival calendar the regression uses. Real sales data would be harder to forecast.
* The winner is chosen and scored on the same 60 days, so its error is a little optimistic.
* Seasonal + festival regression is a ridge regression with trend, weekly, yearly, festival and salary-day terms. Meta's Prophet is used in its place only if the `prophet` package is installed; it is not installed in the live demo.
* The method shown as `SARIMAX` in the app runs as ARIMA(1,1,1): it has no seasonal part and no outside factors.
* Library versions are not pinned, so a fresh run can differ slightly on some SKUs.

| Measure | Meaning | Formula | In plain words |
| :--- | :--- | :---: | :--- |
| **MAPE** | Mean Absolute Percentage Error | $\frac{1}{n}\sum \left\|\frac{y - \hat{y}}{y}\right\| \times 100$ | How far off the forecast is on average, in percent. |
| **RMSE** | Root Mean Squared Error | $\sqrt{\frac{1}{n}\sum (y - \hat{y})^2}$ | Error in units. Big misses count more. |
| **MAE** | Mean Absolute Error | $\frac{1}{n}\sum \|y - \hat{y}\|$ | Average error in units. |
| **WAPE** | Weighted Absolute Percentage Error | $\frac{\sum \|y - \hat{y}\|}{\sum y} \times 100$ | Total error as a share of total sales. |

The Forecast screen also shows which inputs XGBoost relies on most, such as past sales (`lag_7`, `lag_14`), rolling averages and days to the nearest festival.

---

## 📐 Formulas

### 1. What-If Demand
Each what-if setting scales the daily forecast:

$$\text{Effective Scale} = \left(1 + \frac{\text{Demand Change \%}}{100}\right) \times \left(1 + \frac{\Delta P}{P_{\text{base}}} \times \epsilon\right) \times \left(1 + \frac{\text{Offer Lift \%}}{100}\right)$$

*$\epsilon$ is the price sensitivity (elasticity). The default is $-1.2$, an assumed value.*

### 2. Holt-Winters
`statsmodels` picks $\alpha, \beta, \gamma$ so that the sum of squared errors is lowest, with a weekly pattern ($m=7$):

$$\begin{aligned}
\text{Level: } \quad & L_t = \alpha (y_t - S_{t-m}) + (1 - \alpha)(L_{t-1} + T_{t-1}) \\
\text{Trend: } \quad & T_t = \beta (L_t - L_{t-1}) + (1 - \beta) T_{t-1} \\
\text{Seasonal: } \quad & S_t = \gamma (y_t - L_t) + (1 - \gamma) S_{t-m} \\
\text{Forecast: } \quad & \hat{y}_{t+h} = L_t + h T_t + S_{t+h-m}
\end{aligned}$$

### 3. Stock and Money
$$\begin{aligned}
\text{Safety Stock (SS)} &= Z_{\text{SLA}} \times \sigma_{\text{demand}} \times \sqrt{\text{Lead Time}} \\
\text{Reorder Point (ROP)} &= (\bar{d}_{\text{daily}} \times \text{Lead Time}) + \text{SS} \\
\text{Days of Supply (DOS)} &= \frac{\text{Current Inventory}}{\bar{d}_{\text{daily}}} \\
\text{Revenue at Risk (₹)} &= \max(0, \text{Units Short}) \times \text{Unit Price} \\
\text{Yearly Holding Cost (₹)} &= \max\left(0, \text{Current Stock} - \text{ROP} - \sum_{t=1}^{30} \hat{y}_t\right) \times \text{Unit Price} \times 0.25 \\
\text{Recommended PO Qty} &= \max\left(0, \; \sum_{t=1}^{30} \hat{y}_t + \text{SS} - \text{Current Stock}\right)
\end{aligned}$$

---

## 🇮🇳 Sample Products and Regions

The products, prices and seasonal effects below are assumptions used to generate the sample data. They are not taken from a real company.

| SKU | Product | Category | Price | Strongest seasonal effects on demand |
| :---: | :--- | :--- | ---: | :--- |
| `SKU001` | Premium Detergent 1kg | Home Care | ₹225 | Diwali ×1.45, Holi ×1.25 |
| `SKU002` | Instant Noodles 4-Pack | Packaged Food | ₹56 | Monsoon ×1.30, Winter ×1.25 |
| `SKU003` | Fresh Butter 500g | Dairy | ₹275 | Diwali ×1.35, Winter ×1.30 |
| `SKU004` | Iodized Salt 1kg | Staples | ₹28 | Almost none |
| `SKU005` | Glucose Biscuits 800g | Packaged Food | ₹50 | Diwali ×1.50, Eid ×1.20 |
| `SKU006` | Pure Honey 500g | Health Foods | ₹350 | Winter ×1.80, Diwali ×1.15 |
| `SKU007` | Traditional Namkeen 400g | Snacks | ₹120 | Diwali ×2.80, Holi ×1.60 |
| `SKU008` | Mango Juice 1L | Beverages | ₹95 | Summer ×2.20, Holi ×1.40 |
| `SKU009` | Coconut Hair Oil 200ml | Personal Care | ₹110 | Wedding season ×1.40, Winter ×1.35 |
| `SKU010` | Dishwash Liquid 500ml | Home Care | ₹99 | Diwali ×1.40, Holi ×1.15 |
| `SKU011` | Basmati Rice 5kg | Staples | ₹450 | Wedding season ×1.60, Pongal ×1.50 |
| `SKU012` | Sunflower Oil 1L | Staples | ₹180 | Diwali ×1.45, Wedding season ×1.35 |
| `SKU013` | Green Tea 100 Bags | Beverages | ₹250 | Winter ×1.40, Monsoon ×1.20 |
| `SKU014` | Face Wash 100ml | Personal Care | ₹175 | Summer ×1.35, Holi ×1.25 |
| `SKU015` | Premium Chips 150g | Snacks | ₹40 | Diwali ×1.40, Holi ×1.30 |
| `SKU016` | Chyawanprash 500g | Health Foods | ₹320 | Winter ×2.50 |
| `SKU017` | Tomato Ketchup 500g | Condiments | ₹110 | Diwali ×1.10, Monsoon ×1.10 |
| `SKU018` | Floor Cleaner 1L | Home Care | ₹145 | Diwali ×1.70, Monsoon ×1.35 |
| `SKU019` | Chocolate Bar 50g | Confectionery | ₹45 | Diwali ×1.60, Winter ×1.35 |
| `SKU020` | Mosquito Repellent 45ml | Home Care | ₹85 | Monsoon ×2.40, Summer ×1.30 |

<details>
<summary><b>View the five regions</b></summary>
<br/>

Each region scales demand and the strength of the seasons.

| Region | Demand | Monsoon | Winter | Summer |
| :--- | ---: | ---: | ---: | ---: |
| North India (Delhi NCR) | ×1.20 | ×0.7 | ×1.4 | ×1.3 |
| South India (Chennai) | ×0.90 | ×0.8 | ×0.4 | ×1.1 |
| West India (Mumbai) | ×1.30 | ×1.5 | ×0.3 | ×1.0 |
| East India (Kolkata) | ×0.85 | ×1.2 | ×1.0 | ×1.1 |
| Central India (Nagpur) | ×0.70 | ×0.9 | ×1.1 | ×1.2 |

</details>

<details>
<summary><b>View the 46 calculated features</b></summary>
<br/>

* **Date (11)**: `day_of_week`, `day_of_month`, `month`, `quarter`, `week_of_year`, `year`, `is_weekend`, `is_month_start`, `is_month_end`, `is_quarter_end`, `is_salary_window`.
* **Festival (14)**: `is_diwali_period`, `days_to_diwali`, `is_holi_period`, `days_to_holi`, `is_navratri_period`, `days_to_navratri`, `is_eid_period`, `days_to_eid`, `is_ganesh_chaturthi_period`, `days_to_ganesh_chaturthi`, `is_pongal_period`, `days_to_pongal`, `days_to_nearest_festival`, `is_any_festival_period`.
* **Season (8)**: `is_monsoon`, `is_peak_monsoon`, `is_winter`, `is_peak_winter`, `is_summer`, `is_pre_monsoon`, `is_wedding_season`, `is_harvest_season`.
* **Past sales (lag) (5)**: `lag_1`, `lag_7`, `lag_14`, `lag_28`, `lag_365`.
* **Rolling (8)**: `rolling_mean_7`, `rolling_std_7`, `rolling_mean_14`, `rolling_std_14`, `rolling_mean_30`, `rolling_std_30`, `rolling_min_7`, `rolling_max_7`.

XGBoost uses 23 of these. The other methods work on the sales history itself, plus festival and season dates for the regression.

</details>

---

## 🛠️ Technology Stack

| Part | Tools | Used for |
| :--- | :--- | :--- |
| **Web page** | HTML, CSS, JavaScript, Apache ECharts | The six screens and charts |
| **API** | Python 3.11+, FastAPI, Uvicorn | Pages, JSON routes and file downloads |
| **Forecasts** | XGBoost, statsmodels, scikit-learn, pandas, NumPy | The five forecast methods and stock planning |
| **Written answers** | Google Gemini (`gemini-3.6-flash`), or fixed rules without a key | Chat, product review and summaries |
| **Files** | ReportLab, pandas | PDF summary and order CSV |
| **Second version** | Streamlit, Plotly | A separate dashboard in `app.py` |
| **Hosting** | Docker, Render | The live demo |

---

## 🚀 Quick Start & Installation

### Prerequisites
* Python 3.11 or higher
* Git

### 1. Clone & Environment Setup
```bash
# Clone the repository
git clone https://github.com/Anshulsilhare/demandsense-ai.git
cd demandsense-ai

# Create and activate virtual environment
python -m venv venv
# On Windows:
.\venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Configure Environment Variables (Optional for Gemini)
Create a `.env` file in the root directory:
```bash
GEMINI_API_KEY="your-google-gemini-api-key-here"
```
*(Note: If no API key is supplied, DemandSense AI uses fixed rules instead. Every answer on screen is labelled `Gemini` or `Rule-based answer`. Set `GEMINI_MODEL` to use a model other than `gemini-3.6-flash`.)*

### 3. Launch the Application

#### Option A: Web app (recommended)
```bash
python main.py
# or: uvicorn main:app --port 7860 --reload
```
Open **`http://localhost:7860`** in your browser.

#### Option B: Streamlit version
Streamlit is not in `requirements.txt`, so install it first.
```bash
pip install streamlit
streamlit run app.py --server.port 8514
```
Open **`http://localhost:8514`** in your browser.

### 4. Run the Tests
```bash
pip install pytest httpx
python -m pytest tests
```
The tests ask the chat a fixed list of questions and compare the numbers with the Forecast and What-if routes. They never use a real Gemini key.

---

## ⚡ REST API Reference

The JSON routes behind the web page:

| Method | Endpoint | Query / Body Parameters | Response Output |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/config` | None | Products, regions, service levels, festival dates and default lead time. |
| `GET` | `/api/forecast` | `sku`, `region`, `lead_time`, `service_level`, `stock`, `include_llm` | 30-day forecast with 95% interval, stock impact, KPIs and the 5-model leaderboard. |
| `GET` | `/api/decomposition` | `sku`, `region` | Trend, weekly pattern and residual for the last 120 days. |
| `GET` | `/api/festival-impact` | `sku` | Festival effect summary for one SKU. |
| `GET` | `/api/abc-classification` | None | ABC classification table for all SKUs. |
| `GET` | `/api/regional-summary` | `sku` | Units and revenue by region. |
| `GET` | `/api/feature-importance` | `sku`, `region` | Top 10 XGBoost features. |
| `POST` | `/api/simulate` | JSON: `sku`, `region`, `lead_time`, `service_level`, `stock`, `sim_lt_add`, `sim_demand_mult`, `sim_price_mult`, `sim_elasticity`, `sim_promo` | Stock impact under the what-if settings. |
| `POST` | `/api/upload-csv` | Form field `file` (CSV with `date`, `sku_id`, `units_sold`) | Loads your own data for a 30-minute session. |
| `GET` | `/api/export/po-csv` | `sku`, `region`, `lead_time`, `service_level`, `stock` | Purchase order as a CSV file. |
| `GET` | `/api/export/brief-pdf` | `sku`, `region`, `lead_time`, `service_level`, `stock` | 1-page executive brief as a PDF file. |
| `POST` | `/api/agent/chat` | JSON: `query`, `session_id`, `session_context` | Answer with the tool calls used. `session_context` can hold `sku_id`, `region`, `current_stock`, `lead_time` and `service_level`. |
| `POST` | `/api/agent/brief` | JSON: `session_context` (optional) | All 20 products by the day they run out, with suggested orders. |
| `POST` | `/api/agent/warroom` | JSON: `query`, `session_context` | Reports from 3 specialist roles and a combined summary. |
| `POST` | `/api/agent/scenarios` | JSON: `sku_id`, `current_stock`, `region`, `lead_time`, `service_level` | Compares 4 what-if scenarios. |
| `POST` | `/api/agent/reset` | JSON: `session_id` (optional) | Clears your own chat memory. |
| `GET` | `/health` | None | Health check (also `/api/health`, `/ping`, `/status`). |

---

## 📁 Repository Structure

```
demandsense-ai/
│
├── 📄 main.py                      # Web app and API (FastAPI)
├── 📄 app.py                       # Streamlit version
├── 📄 config.py                    # Product catalog (20 SKUs), 5 regions, Indian festival calendar
├── 📄 tokens.py                    # Colours and fonts for the Streamlit version
├── 📄 Dockerfile                   # Container setup
├── 📄 requirements.txt             # Python libraries
│
├── 📂 src/                         # Forecasts, stock planning and written answers
│   ├── 📂 forecasting/             # The five forecast methods
│   │   ├── base_model.py           # Abstract forecaster class
│   │   ├── auto_selector.py        # Tests the methods and picks one
│   │   ├── moving_average.py       # 14-day Weighted Moving Average
│   │   ├── exp_smoothing.py        # Holt-Winters
│   │   ├── arima_model.py          # ARIMA(1,1,1), shown as SARIMAX
│   │   ├── prophet_model.py        # Seasonal + festival regression (Prophet if installed)
│   │   └── xgboost_model.py        # XGBoost regressor with feature importance
│   │
│   ├── feature_engine.py           # The 46 calculated features
│   ├── data_generator.py           # Makes the sample sales data
│   ├── business_impact.py          # Safety stock, reorder point, order and money
│   ├── gemini_client.py            # Shared Gemini access (google-genai library)
│   ├── llm_agent.py                # Written summary (Gemini or fixed rules)
│   ├── agent_harness.py            # Chat: Gemini first, fixed rules if it is not available
│   ├── chat_questions.py           # Reads a question without AI
│   ├── chat_answers.py             # Writes an answer without AI
│   ├── agent_tools.py              # Calculations the chat can use
│   ├── agent_warroom.py            # Product review: 3 specialist roles
│   ├── analytics_helpers.py        # Trend and weekly pattern
│   └── pdf_exporter.py             # One-page PDF summary
│
├── 📂 static/                      # Web page: index.html, css/app.css and js/ (Apache ECharts for charts)
├── 📂 docs/screenshots/            # Screenshots used in this file
├── 📂 tests/                       # Chat questions with known answers, and tests with a fake Gemini
│
├── 📂 data/                        # Generated sample data
│   ├── 📂 raw/                     # 109,600 daily records
│   └── 📂 processed/               # Data with the calculated features
│
└── 📂 scripts/                     # Scripts to run by hand
    ├── generate_data.py            # Make the sample data
    └── run_forecasting.py          # Test the forecast methods
```

---

## Author

**Anshul Silhare**  
*Specializing in Operations Management, Supply Chain Analytics & Machine Learning Systems*  
*PGDM — Welingkar Institute of Management Development and Research (WeSchool)*

* **LinkedIn**: [linkedin.com/in/anshul-silhare](https://www.linkedin.com/in/anshul-silhare)
* **Portfolio**: [anshulsilhare.github.io](https://anshulsilhare.github.io/)
* **Email**: [Contact via LinkedIn](https://www.linkedin.com/in/anshul-silhare)

---

<div align="center">

⭐ *Star this repository if you found it useful.*

</div>

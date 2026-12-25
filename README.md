<div align="center">

# 🔮 DemandSense AI
### *Enterprise Demand Forecasting Engine & Autonomous Supply Chain Control Tower for Indian FMCG*

[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python 3.11](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![XGBoost](https://img.shields.io/badge/XGBoost-2.0+-EB392E?style=for-the-badge&logo=xgboost&logoColor=white)](https://xgboost.readthedocs.io/)
[![Streamlit](https://img.shields.io/badge/Streamlit-1.35+-FF4B4B?style=for-the-badge&logo=streamlit&logoColor=white)](https://streamlit.io/)
[![Docker](https://img.shields.io/badge/Docker-Containerized-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://demandsense-ai-zagb.onrender.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

<br/>

| 📊 Data Foundation | ⚡ Inference Speed | 🎯 Target Service SLA | 🇮🇳 National Footprint | 🤖 Autonomous Agents |
| :---: | :---: | :---: | :---: | :---: |
| **109,600 Records**<br/><sub>3 Years Daily History</sub> | **< 48ms Latency**<br/><sub>Precomputed Cache</sub> | **99.0% (Class A)**<br/><sub>Stochastic Z = 2.33</sub> | **5 Strategic Hubs**<br/><sub>Delhi · Mumbai · Chennai · Kolkata · Nagpur</sub> | **3 Specialized Agents**<br/><sub>+ 1 Executive Synthesizer</sub> |

<br/>

**[🚀 Live Demo](https://demandsense-ai-zagb.onrender.com/)** • **[The Six Screens](#the-six-screens)** • **[📊 How the Forecast Method Is Chosen](#-how-the-forecast-method-is-chosen)** • **[📐 Mathematical Rigor](#-mathematical-rigor--operations-formulations)** • **[⚡ REST API Reference](#-rest-api-reference)** • **[🤝 Connect on LinkedIn](https://www.linkedin.com/in/anshul-silhare)**

---

</div>

## What You See First

The first screen answers three questions: what demand is expected, which products are at risk, and what to do next.

![Overview screen: 11 of 20 products run out in the next 30 days, with the order to place first](docs/screenshots/overview.png)

**All data is generated sample data, not a real company.** Stock is an assumed number that you can change on the page. The [live demo](https://demandsense-ai-zagb.onrender.com/) runs on a free server, so the first load can take about a minute.

---

## 🎯 Executive Overview & Business Motivation

In the Indian Fast-Moving Consumer Goods (FMCG) ecosystem, demand fluctuates dramatically driven by **luni-solar festival shifts (Diwali, Holi, Navratri, Eid)**, **regional monsoons**, and **monthly salary cycles**. Inaccurate forecasting triggers severe financial consequences:

* **Stockouts during festive surges** bleed direct revenue to competitors and permanently damage customer fill rates.
* **Over-buffering inventory** locks working capital in carrying costs ($25\%$ annual holding cost liability) and risks perishable inventory write-offs.
* **Disconnected spreadsheets and legacy BI** report past sales reactively rather than proactively prescribing inventory interventions.

**DemandSense AI** transforms supply chain operations from reactive reporting to **autonomous prescriptive mitigation**. It integrates **5-model time-series forecasting**, **stochastic safety stock optimization**, **price elasticity simulation**, and an **Ask screen** (chat and ready-made checks) into one planning tool.

```
 ╭────────────────────────────────────────────────────────────────────────╮
 │              Indian FMCG Ingestion & 55-Feature Pipeline               │
 │            20 SKUs · 5 Strategic Regions · 109,600 Daily Records       │
 ╰───────────────────────────────────┬────────────────────────────────────╯
                                     │
                                     ▼
 ╭────────────────────────────────────────────────────────────────────────╮
 │                    5-Model Auto-ML Selection Arena                     │
 │      WMA · Holt-Winters L-BFGS-B · SARIMAX · Seasonal Reg · XGBoost    │
 ╰───────────────────────────────────┬────────────────────────────────────╯
                                     │
                                     ▼
 ╭────────────────────────────────────────────────────────────────────────╮
 │              Prescriptive Operations & Rupee Risk Engine               │
 │          Safety Stock (SS) · Reorder Point (ROP) · Days of Supply      │
 │                     Rupee Revenue at Risk (₹ Lakhs)                    │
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
        ⚡ AUTOMATED PO REORDER            📄 1-PAGE EXECUTIVE MEMO
     (Optimal Replenishment Dispatch)       (Downloadable PDF Brief)     
```

---

## ⚡ System Architecture: 6-Tier Enterprise Pipeline

The following interactive flowchart illustrates the end-to-end data, machine learning, and decision orchestration flow across all 6 platform layers:

```mermaid
flowchart TD
    subgraph L1["<b>Layer 1: Data Ingestion & Indian Seasonality Pipeline</b>"]
        direction LR
        RAW["<b>109,600 Records</b><br/>20 SKUs × 5 Hubs × 3 Yrs"] --> FE["<b>55 Engineered Features</b><br/>Lags · Rolling Stats · Seasonality"]
        CAL["<b>Luni-Solar Calendar</b><br/>Diwali · Holi · Monsoon · Salary"] --> FE
    end

    subgraph L2["<b>Layer 2: 5-Model Auto-ML Benchmark Arena</b>"]
        direction TB
        FE --> M1["<b>14d WMA</b><br/>Linear Baseline"]
        FE --> M2["<b>Holt-Winters</b><br/>L-BFGS-B (α, β, γ)"]
        FE --> M3["<b>SARIMAX</b><br/>(1,1,1)(1,0,1,7)"]
        FE --> M4["<b>Seasonal + Festival</b><br/>Ridge Regression"]
        FE --> M5["<b>XGBoost</b><br/>55 Features"]
        M1 & M2 & M3 & M4 & M5 --> ARENA{"<b>Auto-ML Arena</b><br/>Backtested on 60-Day Unseen Test Set"}
        ARENA --> WINNER["<b>Winning Model Selected</b><br/>Lowest MAPE Automatically Commissioned"]
    end

    subgraph L3["<b>Layer 3: Prescriptive Operations & Rupee Risk Engine</b>"]
        direction LR
        WINNER --> SS["<b>Safety Stock (SS)</b><br/>Z × σ × √LT"]
        WINNER --> ROP["<b>Reorder Point (ROP)</b><br/>(d × LT) + SS"]
        SS & ROP --> RISK["<b>Rupee Exposure (₹ Lakhs)</b><br/>Stockout Units × Unit Price"]
        SS & ROP --> PO["<b>Optimal PO Quantity</b><br/>max(0, 30d + SS - Current Stock)"]
    end

    subgraph L4["<b>Layer 4: Product Review on the Ask Screen</b>"]
        direction TB
        RISK & PO --> DP["🔮 <b>Demand Planner Agent</b><br/>Trend & Festival Spikes"]
        RISK & PO --> IC["📦 <b>Inventory Controller</b><br/>SS, ROP & Replenishment"]
        RISK & PO --> RA["💰 <b>Financial Risk Analyst</b><br/>Rupee Liability & Holding Cost"]
        DP & IC & RA --> SYNTH["⚡ <b>Executive Synthesis Engine</b><br/>Harmonizes Specialist Evidence"]
    end

    subgraph L5["<b>Layer 5: Decision Triggers & High-Performance Serving</b>"]
        direction LR
        SYNTH --> PO_CSV["📋 <b>Purchase Order CSV</b><br/>Automated Reorder Dispatch"]
        SYNTH --> PDF["📄 <b>1-Page Executive PDF Memo</b><br/>PDF Download"]
        SYNTH --> API["⚡ <b>FastAPI REST Gateway</b><br/>Sub-50ms Production Serving"]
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
| **Chat** | Answers questions about one product and shows which calculations were used. |
| **Product review** | Looks at one product from three sides: demand, stock and money. |
| **Compare cases** | Puts four plans side by side: current plan, promotion, late supplier and higher price. |
| **All products** | Quick check of all 20 products. It assumes 1,500 units in stock for each. |

Every answer has a label: `Gemini` or `Rule-based answer`. Without a Gemini key, fixed rules write the answers and everything still works. The chat can call five tools: `run_demand_forecast`, `check_inventory_status`, `get_upcoming_festivals`, `run_whatif_scenario` and `list_available_skus`.

### On a phone
![Overview, What-if, Order and Ask on a phone](docs/screenshots/phone.png)

---

## 🏆 How the Forecast Method Is Chosen

The engine trains and evaluates 5 diverse algorithms simultaneously against an unseen **60-day out-of-time test set**:

Results for one sample SKU (SKU001), the same numbers the live demo shows:

| Rank | Model | MAPE (%) | RMSE | MAE | WAPE (%) |
| :---: | :--- | ---: | ---: | ---: | ---: |
| 1 | Seasonal + festival regression | 3.32 | 34.2 | 26.3 | 3.24 |
| 2 | Holt-Winters | 7.26 | 66.2 | 56.9 | 6.99 |
| 3 | XGBoost | 9.42 | 97.6 | 80.2 | 9.86 |
| 4 | 14-day weighted moving average | 10.75 | 98.6 | 82.6 | 10.15 |
| 5 | SARIMAX | 12.77 | 115.6 | 98.1 | 12.06 |

**Across all 20 SKUs** the winning model's MAPE averages **5.50%** (lowest 2.37%, highest 13.28%). Seasonal + festival regression wins 15 SKUs, Holt-Winters 4 and XGBoost 1.

How to read these numbers:
* The sales data is synthetic, generated by `src/data_generator.py` from the same festival calendar the regression uses. Real sales data would be harder to forecast.
* The winner is chosen and scored on the same 60 days, so its error is a little optimistic.
* Seasonal + festival regression is a ridge regression with trend, weekly, yearly, festival and salary-day terms. Meta's Prophet is used in its place only if the `prophet` package is installed; it is not installed in the live demo.
* Library versions are not pinned, so a fresh run can differ slightly on some SKUs.

| Metric | Target Optimization | Formula | Operational Significance |
| :--- | :--- | :---: | :--- |
| **MAPE** | Mean Absolute Percentage Error | $\frac{1}{n}\sum \left\|\frac{y - \hat{y}}{y}\right\| \times 100$ | Primary executive metric; normalizes error across low/high volume SKUs. |
| **RMSE** | Root Mean Squared Error | $\sqrt{\frac{1}{n}\sum (y - \hat{y})^2}$ | Penalizes large outlier deviations during holiday supply surges. |
| **MAE** | Mean Absolute Error | $\frac{1}{n}\sum \|y - \hat{y}\|$ | Direct unit discrepancy between forecasted and actual demand. |
| **WAPE** | Weighted Absolute Percentage Error | $\frac{\sum \|y - \hat{y}\|}{\sum y} \times 100$ | Volume-weighted error robust to intermittent zero-demand periods. |

* **XGBoost Feature Importance Attribution**: Quantifies top Gini-split drivers, revealing the mathematical influence of festival proximities (`days_to_diwali`), historical lags (`lag_7`, `lag_14`), and rolling statistics.

---

## 📐 Mathematical Rigor & Operations Formulations

### 1. Multi-Factor Demand Scaling (What-If Elasticity Loop)
Effective daily demand is computed using non-linear price elasticity feedback:

$$\text{Effective Scale} = \left(1 + \frac{\text{Demand Surge \%}}{100}\right) \times \left(1 + \frac{\Delta P}{P_{\text{base}}} \times \epsilon\right) \times \left(1 + \frac{\text{Promo Boost \%}}{100}\right)$$

*Where $\epsilon$ is the configurable price elasticity coefficient (default $-1.2$ for FMCG).*

### 2. Additive Holt-Winters Triple Exponential Smoothing
Parameters $\alpha, \beta, \gamma \in [0, 1]$ are solved via **L-BFGS-B Maximum Likelihood Estimation** minimizing Sum of Squared Errors (SSE) with $m=7$ (7-day weekly retail cadence):

$$\begin{aligned}
\text{Level: } \quad & L_t = \alpha (y_t - S_{t-m}) + (1 - \alpha)(L_{t-1} + T_{t-1}) \\
\text{Trend: } \quad & T_t = \beta (L_t - L_{t-1}) + (1 - \beta) T_{t-1} \\
\text{Seasonal: } \quad & S_t = \gamma (y_t - L_t) + (1 - \gamma) S_{t-m} \\
\text{Forecast: } \quad & \hat{y}_{t+h} = L_t + h T_t + S_{t+h-m}
\end{aligned}$$

### 3. Prescriptive Inventory & Financial Impact Equations
$$\begin{aligned}
\text{Safety Stock (SS)} &= Z_{\text{SLA}} \times \sigma_{\text{demand}} \times \sqrt{\text{Lead Time}} \\
\text{Reorder Point (ROP)} &= (\bar{d}_{\text{daily}} \times \text{Lead Time}) + \text{SS} \\
\text{Days of Supply (DOS)} &= \frac{\text{Current Inventory}}{\bar{d}_{\text{daily}}} \\
\text{Revenue at Risk (₹)} &= \max(0, \text{Projected Stockout Units}) \times \text{Unit MRP} \\
\text{Annual Holding Liability (₹)} &= \max(0, \text{Current Stock} - \text{SS}) \times \text{Unit MRP} \times 0.25 \\
\text{Recommended PO Qty} &= \max\left(0, \; \sum_{t=1}^{30} \hat{y}_t + \text{SS} - \text{Current Stock}\right)
\end{aligned}$$

---

## 🇮🇳 Indian FMCG Domain Intelligence & Catalog

The platform models the physical realities of the Indian retail landscape across **20 SKUs** and **5 Geographies**:

| SKU ID | Category | Product Name | Base MRP | Key Indian Seasonality Driver | Annual Demand Velocity |
| :---: | :---: | :--- | :---: | :--- | :---: |
| `SKU001` | 🧼 Home Care | **Premium Detergent 1kg** | **₹180** | Sunday laundry spikes · Monsoon humidity dip | High (Class A) |
| `SKU003` | 🍚 Food Staple | **Basmati Rice 5kg** | **₹650** | Wedding season (Nov-Feb) · Eid & Diwali feasts | High (Class A) |
| `SKU005` | ☕ Beverages | **Masala Chai Gold 500g** | **₹280** | North India winter surge (+60%) · Heavy monsoon | High (Class A) |
| `SKU007` | 🥨 Snacks | **Festive Namkeen Gift Pack** | **₹220** | Extreme Diwali peak (+180% pre-festival ramp-up) | Seasonal Surge |
| `SKU009` | 🍯 Health Food | **Chyawanprash Special 1kg** | **₹395** | Severe North winter spike (+150% Dec-Jan) | Seasonal Surge |
| `SKU013` | 🦟 Home Care | **Mosquito Vaporizer Twin-Pack** | **₹110** | Vector monsoon epidemic spike (+140% Jul-Sep) | Extreme Seasonal |
| `SKU017` | 🥭 Packaged Food | **Alphonso Mango Pulp 850g** | **₹190** | Summer seasonal spike (+120% Apr-Jun) | Seasonal Surge |

<details>
<summary><b>🔍 View Full Geographic Footprint & Territory Dynamics</b></summary>
<br/>

1. **North India (Delhi NCR)**: Extreme temperature swings (45°C summers, 4°C winters); major Diwali & Karwa Chauth surges.
2. **West India (Mumbai)**: High purchasing power, heavy monsoon disruption (Jul-Aug), Ganesh Chaturthi peak.
3. **South India (Chennai)**: Coastal climate, Pongal festival demand, distinct non-winter seasonal dynamics.
4. **East India (Kolkata)**: Durga Puja festival mega-spike (highest annual retail velocity).
5. **Central India (Nagpur)**: Logistics transshipment hub; standard temperature seasonality.

</details>

<details>
<summary><b>📋 View 55-Feature Engineering Pipeline Taxonomy</b></summary>
<br/>

* **Time Features (11)**: `day_of_week`, `month`, `quarter`, `is_weekend`, `day_of_month`, `week_of_year`, `is_month_start`, `is_month_end`, `is_salary_window`.
* **Festival Proximity Features (16)**: `is_diwali_period`, `days_to_diwali`, `is_holi_period`, `days_to_holi`, `is_navratri_period`, `days_to_navratri`, `is_eid_period`, `days_to_eid`, `is_ganesh_chaturthi`, `is_pongal`.
* **Seasonal & Climate Features (8)**: `is_monsoon`, `is_winter`, `is_summer`, `is_wedding_season`, `monsoon_intensity_factor`.
* **Autoregressive Lag Features (10)**: `lag_1`, `lag_7`, `lag_14`, `lag_21`, `lag_28`, `lag_60`, `lag_90`, `lag_180`, `lag_365`.
* **Rolling Window Statistics (10)**: `rolling_mean_7`, `rolling_mean_14`, `rolling_mean_28`, `rolling_std_7`, `rolling_std_14`, `rolling_std_28`.

</details>

---

## 🛠️ Technology Stack

| Domain | Technology Stack | Purpose in Production |
| :--- | :--- | :--- |
| **Backend & API Engine** | FastAPI 0.115+, Uvicorn, Pydantic, Python 3.11+, asyncio | High-concurrency async REST services with sub-50ms latency. |
| **Machine Learning** | XGBoost 2.0+, Statsmodels, Scikit-Learn | Multi-model time-series forecasting arena & feature importance. |
| **Agentic AI & LLMs** | Google Gemini 3.6 Flash API + Deterministic Heuristic Engine | Autonomous ReAct agent, function calling & 100% offline fallback. |
| **Operations Analytics** | NumPy, Pandas, Plotly Express, Plotly Graph Objects | Mathematical optimization, safety stock modeling & geospatial visualizers. |
| **Document Automation** | ReportLab 4.0+ | Automated generation of Purchase Orders & 1-Page Executive PDF Briefs. |
| **Container & Cloud** | Docker, Hugging Face Spaces, Render.com | Reproducible containerized deployment with zero cloud lock-in. |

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
*(Note: If no API key is supplied, DemandSense AI automatically activates its 100% offline rule-based heuristic expert engine. Every answer on screen is labelled `Gemini` or `Rule-based answer`. Set `GEMINI_MODEL` to use a model other than `gemini-3.6-flash`.)*

### 3. Launch the Application

#### Option A: High-Performance FastAPI Decision Engine (Recommended)
```bash
python main.py
# or: uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```
Open **`http://localhost:8000`** in your browser.

#### Option B: Streamlit Interactive Control Tower
```bash
streamlit run app.py --server.port 8514
```
Open **`http://localhost:8514`** to interact with the analytical portal.

---

## ⚡ REST API Reference

The FastAPI backend exposes modular JSON endpoints for enterprise ERP/SAP integration:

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
| `POST` | `/api/agent/chat` | JSON: `query`, `session_id`, `session_context` | Answer with the tool calls used. |
| `POST` | `/api/agent/brief` | None | Portfolio risk brief across all 20 SKUs, using an assumed stock of 1,500 units each. |
| `POST` | `/api/agent/warroom` | JSON: `query`, `session_context` | Reports from 3 specialist roles and a combined summary. |
| `POST` | `/api/agent/scenarios` | JSON: `sku_id`, `current_stock` | Compares 4 what-if scenarios. |
| `POST` | `/api/agent/reset` | None | Clears the chat memory. |
| `GET` | `/health` | None | Health check (also `/api/health`, `/ping`, `/status`). |

---

## 📁 Repository Structure

```
demand_forecasting_engine/
│
├── 📄 main.py                      # Production FastAPI ASGI backend & REST API endpoints
├── 📄 app.py                       # Streamlit Interactive Control Tower application
├── 📄 config.py                    # Product catalog (20 SKUs), 5 regions, Indian festival calendar
├── 📄 tokens.py                    # Design tokens and theme configurations
├── 📄 Dockerfile                   # Production container build specification
├── 📄 requirements.txt             # Python dependencies manifest
│
├── 📂 src/                         # Core Machine Learning & Analytical Modules
│   ├── 📂 forecasting/             # 5-Model Auto-ML Arena
│   │   ├── base_model.py           # Abstract forecaster class
│   │   ├── auto_selector.py        # 5-model backtesting & selection engine
│   │   ├── moving_average.py       # 14-day Weighted Moving Average
│   │   ├── exp_smoothing.py        # Holt-Winters Triple Smoothing (L-BFGS-B optimized)
│   │   ├── arima_model.py          # SARIMAX(1,1,1)(1,0,1,7) forecaster
│   │   ├── prophet_model.py        # Seasonal + festival regression (Prophet if installed)
│   │   └── xgboost_model.py        # XGBoost regressor with feature importance
│   │
│   ├── feature_engine.py           # Indian seasonality & 55-feature pipeline
│   ├── data_generator.py           # Synthetic Indian FMCG time-series engine
│   ├── business_impact.py          # Safety Stock, ROP, DOS & Rupee Risk calculator
│   ├── gemini_client.py            # Shared Gemini access (google-genai library)
│   ├── llm_agent.py                # Prescriptive reasoning agent (Gemini + Offline fallback)
│   ├── agent_harness.py            # ReAct agent loop & dynamic tool registry
│   ├── agent_tools.py              # Function calling tool definitions
│   ├── agent_warroom.py            # Product review: 3 specialist roles
│   ├── analytics_helpers.py        # Time-series decomposition, radar prep & SVG sparklines
│   └── pdf_exporter.py             # ReportLab 1-page executive brief generator
│
├── 📂 static/                      # Web page: index.html, css/app.css and js/ (Apache ECharts for charts)
├── 📂 docs/screenshots/            # Screenshots used in this file
├── 📂 tests/                       # Tests with a fake Gemini
│
├── 📂 data/                        # Datasets (Auto-generated on initialization)
│   ├── 📂 raw/                     # 109,600 daily transaction records
│   └── 📂 processed/               # 55-feature ML-ready training matrix
│
└── 📂 scripts/                     # Standalone CLI Runners
    ├── generate_data.py            # Data pipeline generator runner
    └── run_forecasting.py          # Model benchmark training runner
```

---

## 👨‍💼 Author & Professional Connect

**Anshul Silhare**  
*Specializing in Operations Management, Supply Chain Analytics & Machine Learning Systems*  
*PGDM — Welingkar Institute of Management Development and Research (WeSchool)*

* **LinkedIn**: [linkedin.com/in/anshul-silhare](https://www.linkedin.com/in/anshul-silhare)
* **Portfolio**: [anshulsilhare.github.io](https://anshulsilhare.github.io/)
* **Email**: [Contact via LinkedIn](https://www.linkedin.com/in/anshul-silhare)

---

<div align="center">

⭐ *Star this repository if you found this architecture insightful for enterprise supply chain AI!*

Licensed under the [MIT License](LICENSE).

</div>

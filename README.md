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

**[🚀 Live Demo](https://demandsense-ai-zagb.onrender.com/)** • **[🏛️ Multi-Agent War Room](#-module-06--enterprise-multi-agent-command-center)** • **[📊 5-Model Auto-ML Arena](#-module-02--auto-ml-model-benchmark-arena)** • **[📐 Mathematical Rigor](#-mathematical-rigor--operations-formulations)** • **[⚡ REST API Reference](#-rest-api-reference)** • **[🤝 Connect on LinkedIn](https://www.linkedin.com/in/anshul-silhare)**

---

</div>

## 🎯 Executive Overview & Business Motivation

In the Indian Fast-Moving Consumer Goods (FMCG) ecosystem, demand fluctuates dramatically driven by **luni-solar festival shifts (Diwali, Holi, Navratri, Eid)**, **regional monsoons**, and **monthly salary cycles**. Inaccurate forecasting triggers severe financial consequences:

* **Stockouts during festive surges** bleed direct revenue to competitors and permanently damage customer fill rates.
* **Over-buffering inventory** locks working capital in carrying costs ($25\%$ annual holding cost liability) and risks perishable inventory write-offs.
* **Disconnected spreadsheets and legacy BI** report past sales reactively rather than proactively prescribing inventory interventions.

**DemandSense AI** transforms supply chain operations from reactive reporting to **autonomous prescriptive mitigation**. It integrates **5-model time-series forecasting**, **stochastic safety stock optimization**, **price elasticity simulation**, and an **Autonomous Multi-Agent AI Command Center** into an enterprise Decision Support System (DSS).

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
 │                Enterprise Multi-Agent Command Center                   │
 │       Autonomous Sentinel · ReAct Copilot · Multi-Agent War Room       │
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

    subgraph L4["<b>Layer 4: Enterprise Multi-Agent Command Center</b>"]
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

## 📦 Core Functional Modules Breakdown

### 📈 Module 01: Demand Intelligence & Indian Seasonality
* **Historical vs Forecast Horizon**: Compares 3-year historical demand, 7-day rolling baseline, 30-day AI predicted trajectory, and **95% confidence intervals**.
* **Additive Time-Series Decomposition**: Isolates historical patterns into three distinct orthogonal components:
  1. **Macro Trend**: Long-term baseline growth trajectory.
  2. **7-Day Retail Seasonality**: Recurring day-of-week shopping velocity (Sunday grocery spikes vs Tuesday dips).
  3. **Irregular Residual Noise**: Gaussian error variance.
* **Festival Uplift Multiplier Analysis**: Quantifies demand surges across major Indian cultural windows (Diwali $+180\%$, Holi $+40\%$, Monsoon $+140\%$).
* **Cross-Period Correlation**: Dynamically correlates specific festival intervals with historical baselines to isolate true promotional uplift from organic consumption.

---

### 🏆 Module 02: Auto-ML Model Benchmark Arena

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

### 🏬 Module 03: Inventory Control Tower
* **30-Day Stock Trajectory Depletion Curve**: Simulates daily warehouse inventory depletion against incoming shipments, **Reorder Point (ROP)**, and **Safety Stock (SS)** thresholds.
* **National Regional Distribution Network**: Maps consumption across North (Delhi NCR), West (Mumbai), South (Chennai), East (Kolkata), and Central (Nagpur) distribution nodes with volume proportional to turnover.
* **ABC-Pareto SKU Classification Matrix**: Automatically categorizes all 20 SKUs into:
  * **Class A** (Top 80% revenue, 99% SLA, $Z = 2.33$)
  * **Class B** (Next 15% revenue, 95% SLA, $Z = 1.65$)
  * **Class C** (Bottom 5% revenue, 90% SLA, $Z = 1.28$)

---

### 🎛️ Module 04: What-If Stress Simulator with Price Elasticity

The simulation engine models supply chain resilience under extreme operational disruptions using 5 interactive stress variables:

```mermaid
flowchart TD
    START(["<b>Daily Portfolio Scan</b><br/>Target SKU & Region"]) --> EVAL{"<b>Days of Supply (DOS)</b><br/>Current Stock / Daily Forecast"}
    
    EVAL -->|DOS > Lead Time + Buffer| BAL["🟢 <b>Inventory Balanced</b><br/>Absorb Operational Risk<br/>Zero immediate capital expenditure"]
    
    EVAL -->|DOS ≤ Lead Time + Buffer| BREACH{"<b>Reorder Point (ROP) Breached?</b><br/>Current Stock ≤ ROP Threshold"}
    
    BREACH -->|No| MON["🟡 <b>Elevated Monitoring</b><br/>Flag for Next Procurement Cycle<br/>Monitor supplier transit times"]
    
    BREACH -->|Yes| RISK{"<b>Rupee Revenue at Risk (₹)</b><br/>Stockout Units × Unit Price"}
    
    RISK -->|Risk < Expedite Premium| STD["📦 <b>Standard Reorder Trigger</b><br/>Dispatch Normal PO<br/>Replenish to Target SS Level"]
    
    RISK -->|Risk ≥ Expedite Premium| EXP["⚡ <b>Critical Expedited Intervention</b><br/>Trigger Priority Air/Express PO<br/>Safeguards High-Margin SLA (99%)"]

    style START fill:#1e293b,stroke:#94a3b8,color:#f8fafc
    style EVAL fill:#1e1b4b,stroke:#818cf8,color:#f8fafc
    style BAL fill:#064e3b,stroke:#34d399,color:#f8fafc
    style BREACH fill:#78350f,stroke:#fbbf24,color:#f8fafc
    style MON fill:#713f12,stroke:#facc15,color:#f8fafc
    style RISK fill:#4c0519,stroke:#fb7185,color:#f8fafc
    style STD fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style EXP fill:#831843,stroke:#f43f5e,color:#f8fafc
```

* **5 Stress Parameters**:
  1. *Supplier Lead Time Delay* ($-5$ to $+15$ days)
  2. *Demand Surge / Collapse* ($-50\%$ to $+100\%$)
  3. *Selling Price Adjustment* ($-30\%$ to $+50\%$)
  4. *Price Elasticity Coefficient* ($-3.0$ to $0.0$, default $-1.2$)
  5. *Promotional Campaign Boost* ($0\%$ to $+80\%$)
* **Real-Time Divergence Tracking**: Calculates baseline vs simulated stock divergence, issuing automated **`⚠ CRITICAL STOCKOUT`** warnings when projected stock reaches zero.

---

### 📋 Module 05: Prescriptive AI & Logistics Execution
* **4 Executive Action Cards**:
  1. *Executive Situation Summary*
  2. *Immediate Procurement Directive*
  3. *Financial Rupee Exposure & Holding Liability*
  4. *AI Model Rationale & Forecast Reliability*
* **Purchase Order (PO) Automation**: Computes precise replenishment quantities, supplier dispatch schedules, and required delivery deadlines.
* **Executive Document Exporter**: Automated generation of **Purchase Order CSV** datasets and **1-Page Executive PDF Briefs** as file downloads.

---

## 🤖 Module 06: Enterprise Multi-Agent Command Center

DemandSense AI features a **Multi-Agent Collaborative AI Architecture** operating across 5 autonomous modes:

```
                      ╭─────────────────────────────────────────╮
                      │   Enterprise Agentic Command Center     │
                      ╰────────────────────┬────────────────────╯
                                           │
         ┌───────────────────┬─────────────┴───────┬───────────────────┐
         ▼                   ▼                     ▼                   ▼
  🛡️ LIVE SENTINEL   💬 REACT COPILOT      🏛️ WAR ROOM        🔮 SCENARIOS
  • Background Scan   • Natural Dialogue    • Specialist Panel   • 4 Stress Paths
  • Stockout Alerts   • Collapsible XAI     • Executive Brief    • Scoring Matrix
```

### 1. 🛡️ Live Sentinel (`Autonomous Portfolio Monitoring`)
* Continuous background daemon evaluating all 20 national SKUs against current warehouse inventory, supplier lead times, and upcoming festival proximity.
* Automatically triggers proactive stockout alerts upon detecting imminent supply chain vulnerabilities.

### 2. 💬 ReAct Copilot (`Conversational Decision Support`)
* **Natural Language Decision Interface**: Multi-turn dialogue allowing operations managers to query forecasts, stockout risks, and scenario outcomes conversationally.
* **Conversational Memory & Context Persistence**: Retains active product SKU, territory, and previous parameters across turns.
* **Explainable AI (XAI) Reasoning Traces**: Complete visibility into tool-calling arguments, intermediate math, and decision rationales.
* **5 Enterprise Function Calling Tools**:
  * `run_demand_forecast`: Executes multi-model forecast on target SKU and region.
  * `check_inventory_status`: Evaluates stock, DOS, ROP, and stockout probability.
  * `get_upcoming_festivals`: Retrieves festival dates and demand uplift multipliers.
  * `run_whatif_scenario`: Executes parametric simulation with price elasticity.
  * `list_available_skus`: Returns product catalog, categories, and service tiers.

### 3. 🏛️ Multi-Agent War Room (`Cross-Functional Decision Hub`)

When complex supply-demand trade-offs emerge, a panel of **3 specialized domain agents** execute in parallel:

```mermaid
sequenceDiagram
    autonumber
    actor Ops as Operations Director
    participant Sentinel as 🛡️ Live Sentinel
    participant WarRoom as 🏛️ Multi-Agent War Room
    participant Planner as 🔮 Demand Planner
    participant Controller as 📦 Inventory Controller
    participant Risk as 💰 Risk Analyst
    participant Synthesizer as ⚡ Executive Synthesizer
    participant ERP as 📋 ERP / PO Trigger

    Sentinel->>WarRoom: 🚨 Alert: SKU001 Stockout Risk in Mumbai (Diwali -10d)
    Ops->>WarRoom: Request Autonomous Decision Review
    
    par Parallel Specialist Evaluation
        WarRoom->>Planner: Analyze Festival Spike & Trend
        Planner-->>WarRoom: Forecast +180% Surge (14,200 Units/mo)
    and
        WarRoom->>Controller: Compute Safety Stock & Lead Time Buffer
        Controller-->>WarRoom: Current DOS = 4.2 Days (Breach imminent)
    and
        WarRoom->>Risk: Model Financial Liability & Capital
        Risk-->>WarRoom: Rupee Risk = ₹8.45 Lakhs; Holding Cost = ₹42K
    end

    WarRoom->>Synthesizer: Aggregate Specialist Evidence & Disagreements
    Note over Synthesizer: Resolves trade-off: Expedite PO to safeguard ₹8.45L vs ₹42K carrying cost
    Synthesizer-->>Ops: ⚡ Executive Verdict: Approve Expedited Reorder (9,800 Units)
    Synthesizer->>ERP: Dispatch Automated Purchase Order & PDF Brief
```

* 🔮 **Demand Planner Agent**: Focuses on macro trend extrapolation, festival demand surges, and seasonality attribution.
* 📦 **Inventory Controller Agent**: Focuses on safety stock buffers, ROP breaches, warehouse days of supply, and exact replenishment units.
* 💰 **Financial Risk Analyst Agent**: Focuses on rupee capital exposure ($₹\text{ Lakhs}$), carrying costs, and financial stress testing.
* ⚡ **Executive Synthesis Engine**: Reconciles conflicting specialist recommendations into a unified, definitive CSCO directive.

### 4. 📋 Executive 20-SKU Portfolio Intelligence Brief
* Performs a holistic portfolio audit across all 20 product lines and 5 distribution regions in a single execution pass.
* Aggregates **Total Portfolio Rupee Revenue at Risk**, categorizes SKUs by urgency (Critical / Warning / Balanced), and outputs prioritized procurement instructions.

### 5. 🔮 Scenario Planning Copilot (`Automated What-If Analysis`)
* Concurrently evaluates **4 strategic supply scenarios**:
  1. **Baseline**: Current trend under contractual lead times and base pricing.
  2. **Aggressive Promo**: $+40\%$ promotional demand surge with $-10\%$ price promotion.
  3. **Supply Disruption**: $+7$ days supplier delay during festival ramp-up.
  4. **Conservative Reserve**: $+15\%$ buffer stock increase to protect SLA compliance.
* Scores alternatives based on risk versus reward, recommending the mathematically optimal course of action.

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
│   ├── agent_warroom.py            # 3-specialist Multi-Agent War Room engine
│   ├── analytics_helpers.py        # Time-series decomposition, radar prep & SVG sparklines
│   └── pdf_exporter.py             # ReportLab 1-page executive brief generator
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

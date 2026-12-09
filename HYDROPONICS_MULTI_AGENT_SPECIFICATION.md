# BioCirca-Hydro: 6-Agent Cognitive Multi-Agentic Architecture Specification

> **System**: Closed-Loop Precision Benchtop Hydroponics Digital Twin  
> **Hardware Rig**: 3-Layer BH1750 Canopy, DS18B20 Water Temp, DHT22 Air Temp & Humidity, Gravity Analog pH, TDS Sensor, Turbidity Sensor, Overhead Edge Camera (10-Slot Grid), WiZ Smart Plug (`192.168.0.53`), ARIES IoT v2 Pipe Vibration & Proximity Sensor.  
> **Date**: November 2026

---

## 1. Executive Summary

This architecture implements a **circadian-responsive, biophysically-coupled multi-agent system** for precision hydroponics. Unlike traditional industrial setups relying on rigid setpoint thresholds, this system deploys **six specialized, cooperative cognitive agents** that monitor the crop, nutrient chemistry, thermodynamics, mechanical acoustics, and light penetration.

A dedicated **Master Arbitrator** dynamically coordinates all control recommendations, ensuring that plant chronobiology, fluid dynamics, and energy efficiency remain in optimal balance without conflicting actuations.

```mermaid
flowchart TD
    subgraph Sensors["Hardware Telemetry & Edge Vision"]
        S1["3x BH1750 Light Layers"]
        S2["DS18B20 Water Temp & DHT22 Air Temp/RH"]
        S3["pH, TDS & Turbidity Probes"]
        S4["ARIES IoT v2 Mechanical Vibration"]
        S5["Overhead RGB Camera (10-Slot Grid)"]
        S6["WiZ Smart Switch (192.168.0.53)"]
    end

    subgraph Agents["The 6 Specialized Cognitive Agents"]
        A1["Agent 1: 3-Layer Canopy DLI Synthesizer"]
        A2["Agent 2: Henry's Law DO & Thermal Decoupling"]
        A3["Agent 3: Solution Ionic Drift & Aging Forecaster"]
        A4["Agent 4: Circadian Nyctinasty & Turgor Kinematics"]
        A5["Agent 5: Hydro-Mechanical Cavitation Watchdog"]
        A6["Agent 6: Cognitive Multi-Objective Arbitrator (Master)"]
    end

    subgraph Actuation["Actuation & Twin State"]
        ACT1["WiZ Smart Relay (Circulation Pump)"]
        ACT2["Nutrient / pH Micro-Dosing"]
        ACT3["Digital Twin Real-Time Cockpit"]
    end

    S1 --> A1
    S2 --> A2
    S3 --> A3
    S5 & S2 --> A4
    S4 & S6 --> A5

    A1 -->|Light budget & DLI status| A6
    A2 -->|Root oxygen demand| A6
    A3 -->|Solution health & flush urgent| A6
    A4 -->|Plant stress & turgor flags| A6
    A5 -->|Mechanical integrity & cavitation lock| A6

    A6 -->|Arbitrated Execution| ACT1
    A6 -->|Target Adjustments| ACT2
    A6 -->|Live Explainable Rationale Stream| ACT3
```

---

## 2. Detailed Agent Specifications

### Agent 1: 3-Layer Canopy Penetration & Vertical DLI Synthesizer
* **Domain**: Photobiology & Vertical Spatial Extinction
* **Input Feeds**: `light_layer_1` (Top/Canopy), `light_layer_2` (Mid-Canopy), `light_layer_3` (Root/Sub-Canopy), 24h Real-Time Clock ($t$).
* **Mathematical & Physical Formulation**:
  1. **Photosynthetically Active Radiation (PAR)** approximation:
     $$\text{PAR}_i(t) \approx \frac{\text{Lux}_i(t)}{54.0} \quad (\mu\text{mol}\cdot\text{m}^{-2}\cdot\text{s}^{-1})$$
  2. **Daily Light Integral (DLI)** accumulation:
     $$\text{DLI}_i = \int_{0}^{t} \text{PAR}_i(\tau) \, d\tau \times 10^{-6} \times 3600 \quad (\text{mol}\cdot\text{m}^{-2}\cdot\text{day}^{-1})$$
  3. **Canopy Light Extinction Coefficient ($k$)**:
     $$k = -\frac{\ln\left(\frac{\text{Lux}_{\text{layer3}}}{\text{Lux}_{\text{layer1}}}\right)}{z_{\text{canopy}}}$$
* **Outputs**:
  - Accumulated DLI per layer ($\text{mol/m}^2/\text{day}$) vs. target photoperiod requirement.
  - Spatial Light Uniformity Index ($\text{Lux}_{\text{layer2}} / \text{Lux}_{\text{layer1}}$).
  - Under-canopy photosynthetic starvation alert (prompts foliage thinning or light shelf rebalancing).

---

### Agent 2: Henry’s Law Dissolved Oxygen (DO) & Thermal Decoupling Agent
* **Domain**: Biothermodynamics & Root Zone Respiration
* **Input Feeds**: `water_temperature` (DS18B20), `temperature` (Air Temp DHT22), `humidity` (Relative Humidity DHT22).
* **Mathematical & Physical Formulation**:
  1. **Henry's Law Inverse DO Saturation** in freshwater:
     $$\text{DO}_{\text{sat}}(T_w) = 14.652 - 0.41022\,T_w + 0.007991\,T_w^2 - 0.000077774\,T_w^3 \quad (\text{mg/L})$$
  2. **Thermal Decoupling Gradient ($\Delta T$)**:
     $$\Delta T = T_{\text{water}} - T_{\text{air}}$$
  3. **Root Respiration Intensity Index ($\Gamma_{\text{resp}}$)**:
     $$\Gamma_{\text{resp}} = Q_{10}^{\frac{T_w - 20}{10}} \times \left(1 + 0.15 \times \text{VPD}\right) \quad (\text{where } Q_{10} \approx 2.0)$$
* **Outputs**:
  - Virtual Dissolved Oxygen Estimate ($\text{mg/L}$).
  - Hypoxia Vulnerability Level (`LOW`, `ELEVATED`, `CRITICAL`).
  - Pulsed Root Aeration Demand score ($0.0 - 1.0$) sent to the Master Arbitrator.

---

### Agent 3: Solution Ionic Drift & Chemical Aging Forecaster
* **Domain**: Aqueous Chemistry & Exudate Dynamics
* **Input Feeds**: `ph`, `tds` ($\text{ppm}$), `turbidity` ($\text{NTU}$), Cumulative Run Days since renewal.
* **Mathematical Formulation**:
  1. **Buffer Capacity ($\beta$)**:
     $$\beta = \left| \frac{\Delta\text{pH}}{\Delta t} \right|^{-1}$$
  2. **Phenolic Exudate & Organic Autotoxicity Index ($\Omega_{\text{autotoxin}}$)**:
     $$\Omega_{\text{autotoxin}} = \alpha_1 \cdot \text{Turbidity}(t) + \alpha_2 \cdot \left(\frac{\text{TDS}_{\text{initial}} - \text{TDS}(t)}{\text{TDS}_{\text{initial}}}\right)$$
  3. **Remaining Usable Reservoir Life ($\tau_{\text{life}}$)**:
     $$\tau_{\text{life}} = \max\left(0, \frac{\beta_{\text{min}} - \beta(t)}{\frac{d\beta}{dt}}\right) \quad (\text{days})$$
* **Outputs**:
  - Dynamic Solution Health Score ($0 - 100\%$).
  - Predictive Days-to-Flush countdown (replacing wasteful fixed-date dumping).
  - Autotoxin/Biofilm contamination hazard alert.

---

### Agent 4: Circadian Nyctinasty & Turgor Kinematics Agent
* **Domain**: Plant Chronobiology & Vision-Based Edge Phenotyping
* **Input Feeds**: Overhead Camera Stream (10 plant slot segmentations), Vapor Pressure Deficit (VPD).
* **Computer Vision & Kinematic Model**:
  1. **Leaf Elevation Angle & Canopy Expansion**:
     - Extracts plant contours and computes primary axis inclination angle $\theta_{\text{leaf}}(t)$ across each calibrated slot.
     - Projects total 2D leaf area pixel count $A_{\text{canopy}}(t)$.
  2. **Circadian Rhythmicity Verification**:
     - Fits hourly leaf angle to diurnal harmonic model:
       $$\hat{\theta}(t) = \theta_0 + A \cos\left(\frac{2\pi t}{24} - \phi\right)$$
     - Residual analysis determines turgor health:
       $$\text{Turgor Deficit} = |\theta(t) - \hat{\theta}(t)|$$
* **Outputs**:
  - Hourly Turgor Kinematics Score ($0 - 100\%$).
  - Pre-Visual Stress Alert (flags vascular dehydration $6-12$ hours before visible leaf wilting or chlorosis).
  - Circadian Synchrony Status (`SYNCHRONIZED`, `EARLY_DROOP`, `ASYMMETRIC_STRESS`).

---

### Agent 5: Hydro-Mechanical Cavitation & Pipe Impedance Watchdog
* **Domain**: Acoustic Diagnostics & Fluid Mechanical Integrity
* **Input Feeds**: WiZ Smart Switch Power State (`true`/`false`), ARIES IoT v2 Pipe Vibration ($v_{\text{RMS}}$ in $\text{mm/s}$), Pump Uptime Counter.
* **Diagnostic Logic & Fault Matrix**:
  | Switch State | Pipe Vibration ($v_{\text{RMS}}$) | Mechanical Diagnosis | System Verdict |
  | :--- | :--- | :--- | :--- |
  | **OFF** | $< 0.5\text{ mm/s}$ | Normal Idle | `MOTOR_STOPPED` |
  | **OFF** | $\ge 3.5\text{ mm/s}$ | External Pipe Vibration | `EXTERNAL_DISTURBANCE` |
  | **ON** | $< 1.0\text{ mm/s}$ | Electrical ON, No Rotation (Unplugged / Jammed) | `CRITICAL_MALFUNCTION` |
  | **ON** | $1.0 - 3.4\text{ mm/s}$ | Airlock Bubble, Weak Flow, Cavitation | `CAVITATION_IMPEDANCE_WARNING` |
  | **ON** | $3.5 - 9.5\text{ mm/s}$ | Laminar Full-Flow Pumping | `NORMAL_RUNNING` |
  | **ON** | $> 10.0\text{ mm/s}$ | Bearing Failure / Violent Chattering | `BEARING_CRITICAL_LOCKOUT` |
* **Outputs**:
  - Live Mechanical Health Rating (`NORMAL`, `AIRLOCK`, `CAVITATION`, `STALL`).
  - Hardware Safety Emergency Interlock (immediately commands power cut-off if pump is dry-running).
  - Physical circulation confirmation metric for biological agents.

---

### Agent 6: Cognitive Multi-Objective Arbitrator (Master Coordinator)
* **Domain**: Autonomous Game-Theoretic Arbitration & Explainable AI
* **Input Feeds**: Real-time actuation proposals, confidence values, and urgency rankings from Agents 1 through 5.
* **Arbitration Matrix**:
  $$\text{Priority Hierarchy}: \quad \text{Safety / Hardware Interlock (Agent 5)} \gg \text{Root Anoxia Prevention (Agent 2)} \gg \text{Turgor Stress (Agent 4)} \gg \text{Chemical Aging (Agent 3)} \gg \text{DLI Optimization (Agent 1)}$$
* **Conflict Resolution Mechanism**:
  - When Agent 2 demands continuous pumping for DO oxygenation, but Agent 5 reports cavitation vibration ($2.1\text{ mm/s}$), Agent 6 enforces a 30-second pulse-purge sequence to expel airlocks before resuming aeration.
  - Generates human-readable reasoning logs explaining every control decision.
* **Outputs**:
  - Arbitrated Machine Commands (`setPumpPulse`, `setDosing`, `emergencyHalt`).
  - Live Agent Thought-Trace Stream published over WebSocket.

---

## 3. Digital Twin Integration Blueprint

```
backend/src/
  ├── services/
  │    ├── hydro-agents/
  │    │    ├── Agent1-DLI-Synthesizer.ts
  │    │    ├── Agent2-Thermal-DO.ts
  │    │    ├── Agent3-Ionic-Aging.ts
  │    │    ├── Agent4-Vision-Nyctinasty.ts
  │    │    ├── Agent5-Cavitation-Watchdog.ts
  │    │    └── Agent6-Master-Arbitrator.ts
  │    └── hydro-multi-agent-orchestrator.service.ts
  └── routes/
       └── hydro-agents.routes.ts
```

### Frontend UI Cockpit Integration
1. **Agent Coordination Live Bar**: Real-time pulse cards on the Hydroponics Dashboard showing each agent's health and votes.
2. **Explainable Rationale Drawer**: Live feed explaining *why* the pump is running or resting based on the Multi-Objective Arbitrator.
3. **Sensor-to-Agent Mapping View**: Visual indicators showing live data flowing from light layers, water probes, pipe vibration, and camera bounding boxes into each agent.

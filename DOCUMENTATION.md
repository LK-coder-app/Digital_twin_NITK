# CSRL Digital Twin Platform — Complete Technical Documentation

**Repository:** `Digital_twin_dev`  
**Organization:** NITK Smart IoT Testbed (CSRL)  
**Production Host:** `192.168.0.21` (Frontend `:5174`, Backend API `:3002`, Grafana `:3005`)  

---

## 1. System Overview

The CSRL Digital Twin Platform is a unified, offline-capable cyber-physical monitoring, 2D/3D simulation, bidirectional hardware actuation, and multi-agent AI platform. It consolidates **five distinct physical testbed domains** into a single PostgreSQL, Express/Socket.IO, and React/Three.js stack:

1. **Smart Water Distribution Networks** — Line (`ID 5`), Bus (`ID 6`), and Star (`ID 7`) topologies
2. **Smart Precision Hydroponics** — 3-layer × 5-pipe × 8-slot (`120` plants) vertical rig (`ID 12`)
3. **Indoor Air Quality Testbeds** — Device 1 Cleanroom (`ID 17`) & Device 2 Office/Server Pod (`ID 18`)
4. **Outdoor Air Quality Testbeds** — Device 1 Rooftop Mast (`ID 15`) & Device 2 Campus Perimeter (`ID 16`)
5. **Smart Garden & Precision Irrigation** — Agrivoltaic solar & soil moisture station (`ID 14`)

---

## 2. Repository Architecture

```text
Digital_twin_dev/
├── backend/                     # Node.js + TypeScript + Express + Socket.IO + Prisma API (:3002)
│   ├── prisma/schema.prisma     # PostgreSQL schema (core twin + MAS-1 tables)
│   └── src/
│       ├── index.ts             # Server entry, REST routes, Socket.IO, service bootstrap
│       ├── agents/              # 12 Water Distribution agents (Line, Bus, Star) + Ollama provider
│       ├── controllers/         # Auth controller
│       ├── middleware/          # JWT & RBAC auth middleware
│       ├── routes/              # auth, hydro-ai, biocirca, hydro-cv, actuation
│       └── services/
│           ├── hydro-agents/    # BioCirca-Hydro 6-agent cognitive engine (5s loop)
│           ├── hydro-ai/        # Copilot (4 agents) + MAS-1 (5 agents)
│           ├── twin.service.ts  # Core Digital Twin state engine & MockRedis
│           ├── hydro-twin.service.ts
│           ├── testbed-sync.service.ts       # Polls Digital_twin."Testbeds" (2s)
│           ├── thingsboard-actuation.service.ts # Sub-50ms RPC bridge
│           ├── aries-vibration.service.ts    # UDP 5005 vibration listener
│           ├── wiz-smart-plug.service.ts     # Philips WiZ UDP 38899 control
│           ├── basil-cv-agent.service.ts     # YOLOv8 + DB sensor uncertainty fusion
│           └── hydro-camera-cv.service.ts    # RPi / 5G MJPEG 10-slot CV tracker
├── frontend/                    # React + Vite + TypeScript + Three.js / ReactFlow (:5174)
│   └── src/
│       ├── pages/               # Dashboard, TopologyCanvas, Actuations, Analytics, Simulators
│       └── components/
│           ├── hydro/           # BioCircaCockpit, Mas1ScenarioLab, HydroAiChatDrawer, 3D/CV
│           ├── air-quality/     # IndoorAirQuality3DViewer, OutdoorAirQuality3DViewer, panels
│           ├── smart-garden/    # Solar, solenoid valve, control box 3D/SVG views
│           ├── nodes/           # Water tanks, centrifugal pump, 3D pump switch
│           └── topology/        # Hydro3DViewer, WaterFlowEdge, AssetInspectorModal
├── firmware/
│   ├── ARIES/ARIES.ino          # VEGA ARIES IoT v2 (BMI088 IMU + APDS-9960 -> UDP 5005)
│   ├── hydroponics_nano33_iot/  # Arduino Nano 33 IoT (BH1750x3, DHT22, DS18B20, pH, TDS, Turb)
│   └── aries_raspberry_pi_display.py
├── ml_models/
│   ├── hydroponics_yolov8/      # YOLOv8 foliar segmentation & slot phenotyping (.venv)
│   └── italian_basil_cv/        # Basil CV diagnostics
├── python-generator/            # Water topology telemetry simulator
├── python-generator-hydro/      # Hydroponics telemetry simulator
├── hydro-generator/             # Hydroponic seed/generator scripts
├── grafana/                     # Docker Grafana provisioning & dashboards (:3005)
└── docs/                        # Patent specifications (DOCX, PDF, LaTeX, ZIP) & drawings
```

---

## 3. Testbed Domains & Hardware Integration

### 3.1 Smart Water Distribution (Line `ID 5`, Bus `ID 6`, Star `ID 7`)
- **Physical Layout:** Central Tank, 4 distribution sub-tanks (`T1–T4`), inlet pumps, and solenoid valves.
- **Devices & Actuation (`ThingsBoardActuationService`):** Maps 6 Arduino Nano 33 IoT devices (`WF_Outlet1..3`, `WF-test1`, `WF_Test2`, `WF_test3`). Continuous inbound ThingsBoard RPC long-polling acknowledges dashboard actions in `< 50 ms`, updates client/shared attributes, executes `setPump`, `setPump2`, `setValue1..4`, and broadcasts `actuation:update` via Socket.IO.
- **Multi-Agent Stack (12 Agents):** Each topology (`Line`, `Bus`, `Star`) has:
  - `CoordinatorAgent` (`qwen2.5:3b`) — classifies user intent into `[LIVE]`, `[DASHBOARD]`, or `[SIMULATION]`
  - `LiveAgent` — node-specific live readings
  - `DashboardAgent` — global tank averages & water quality index
  - `SimulationAgent` (`deepseek-r1:1.5b`) — hydraulic physics rules (1.0–6.0 L/s, 1.0–4.0 bar, turbidity, TDS, pH 6.5–8.5, header leakage)

### 3.2 Smart Precision Hydroponics (`ID 12`)
- **Physical Rig:** 3 layers × 5 pipes × 8 plant slots = **120 plant slots**.
- **Edge Hardware:**
  - **Arduino Nano 33 IoT:** 3× BH1750 (`light_layer_1, 2, 3`), DS18B20 (`water_temperature`), DHT22 (`temperature`, `humidity`), pH, TDS, and Turbidity posted via HTTP (`192.168.0.21:8080`) and oneM2M (`8081`).
  - **VEGA ARIES IoT v2 (`ARIES.ino`):** 500 ms boot delay, 3× BMI088 retry, 10-sample 10 ms burst peak-hold acceleration delta streamed over unicast UDP (`192.168.0.21:5005`) to `AriesVibrationService`. Vibration `>= 1.50 m/s²` reports `PUMP ON`; `< 1.50 m/s²` reports `STOPPED`.
  - **Philips WiZ Smart Plug (`192.168.0.53:38899`):** Controlled via `WizSmartPlugService` & `ThingsBoardActuationService`.
  - **RPi / 5G Cameras:** Overhead MJPEG streams for 10-slot foliar phenotyping.

### 3.3 Indoor & Outdoor Air Quality (`IDs 15, 16, 17, 18`)
- **Testbeds:** Indoor Device 1 Cleanroom (`ID 17`), Indoor Device 2 Office/Server Pod (`ID 18`), Outdoor Device 1 Rooftop Mast (`ID 15`), Outdoor Device 2 Campus Perimeter (`ID 16`).
- **10 Telemetry Channels:** AQI, PM2.5, PM10, CO₂, Temperature, Relative Humidity, VOC/Smoke, CO, Methane (CH₄), and LPG (plus GPS metadata on outdoor stations).
- **3D & Simulation:** `IndoorAirQuality3DViewer.tsx`, `OutdoorAirQuality3DViewer.tsx`, `IndoorAirQualitySimulation.tsx` (occupancy, HVAC ACH, HEPA filtration, windows), and `OutdoorAirQualitySimulation.tsx` (traffic, wind speed/direction, precipitation).

### 3.4 Smart Garden & Precision Irrigation (`ID 14`)
- **Telemetry & 3D:** Photovoltaic solar power (W), irradiance, soil moisture (%), battery SOC (%), and ambient temperature with 3D solar panel and solenoid valve views.
- **Simulation (`SmartGardenSimulation.tsx`):** Agrivoltaic energy-moisture sandbox modeling PV soiling/dust loss, battery charge/discharge, soil moisture irrigation trigger (`< 35%`), and emitter flow (L/min).

---

## 4. Hydroponics 17-Agent Cognitive Stack

### 4.1 BioCirca-Hydro 6-Agent Real-Time Arbitrator (`backend/src/services/hydro-agents/`)
Runs every **5 seconds** (`biocirca-orchestrator.service.ts`) and streams `hydro:multiagent` over Socket.IO to `BioCircaCockpit.tsx`:
1. **Agent 1 (`agent1-dli.ts`):** 3-layer `PAR = Lux / 54.0`, daily integrated DLI, and Beer-Lambert canopy extinction `k = -ln(Lux_bottom / Lux_top) / 0.6`.
2. **Agent 2 (`agent2-hypoxia.ts`):** Sensorless Henry's Law Virtual DO polynomial (`DO_sat(Tw)`), pump-state effective DO (`0.94` ON / `0.68` OFF), thermal gradient `ΔT = Tw - Ta`, and `Q10 = 2^((Tw-20)/10)` root respiration multiplier.
3. **Agent 3 (`agent3-chemistry.ts`):** pH buffer capacity `β = |ΔpH / Δt|⁻¹`, exudate autotoxicity index from turbidity + TDS drift, and Predictive Days-to-Flush for 40% partial reservoir renewal.
4. **Agent 4 (`agent4-chronobiology.ts`):** VPD (`SVP(Ta) * (1 - RH/100)`) and diurnal leaf turgor cosine baseline `θ̂(t) = 37° + 11° cos(2πt/24 - 13π/12)` fused with 10-slot CV plant health.
5. **Agent 5 (`agent5-cavitation.ts`):** Cross-verifies WiZ power state against ARIES UDP `5005` vibration (`Idle`, `Dry-Run Malfunction`, `Cavitation`, `Laminar Pumping`).
6. **Agent 6 (`agent6-arbitrator.ts`):** Priority hierarchy `Agent 5 (1.5x) >> Agent 2 (1.3x) >> Agent 4 (1.15x) >> Agent 3 (1.0x) >> Agent 1 (0.9x)` with hardware interlock override and Explainable AI thought-traces.

### 4.2 MAS-1 Autonomous Scenario Research (`backend/src/services/hydro-ai/mas1/`)
Replaces hardcoded presets with database-backed scenario discovery (`Mas1ScenarioLab.tsx`):
1. **HypothesisAgent:** Reads live snapshots, 24h DB stats, past `ScenarioFinding` records, and `CROP_RECIPES` to propose new scenarios.
2. **ScenarioBuilderAgent:** Clamps parameters to safety bounds and persists versioned records in `scenario_library`.
3. **SimulationAgent:** Runs hourly Digital Twin trajectory & risk-score simulations (`scenario_simulation_runs`).
4. **ExperimentPlannerAgent:** Selects balanced treatment vs. control layers (`T1–T4`) by minimizing normalized Euclidean baseline distance `D(a, b)` (`scenario_experiments`).
5. **AnalystAgent:** Compares live post-experiment telemetry against predictions, computing `prediction_error_pct`, `verdict` (`CONFIRMED`, `PARTIAL`, `REFUTED`, `INCONCLUSIVE`), and `confidence` (`0.25–0.98`) (`scenario_findings`).

### 4.3 Hydro-AI Copilot (4 Agents) & CV Diagnostics (2 Agents)
- **Hydro-AI Copilot (`backend/src/services/hydro-ai/`):** `HydroAiCoordinator` (`qwen2.5:3b`), `HydroLiveAgent` (`qwen2.5:1.5b`), `HydroSqlAgent` (`qwen2.5-coder:1.5b`, `SELECT`-only sandbox + JOIN repair), `HydroSimAgent` (`deepseek-r1:1.5b`, 50 L titration/dilution forecasts).
- **CV Diagnostics:** `BasilCvAgentService` (1h DB capture + 45s loop fusing Python YOLOv8 foliar metrics with TDS/turbidity/water temperature) and `HydroCameraCVService` (10-slot camera registry).

---

## 5. Database Schema (`backend/prisma/schema.prisma`)

- **Core Digital Twin Tables:** `users`, `topologies`, `nodes`, `edges`, `sensors`, `sensor_readings`, `alerts`
- **MAS-1 Scenario Research Tables:** `scenario_library`, `scenario_simulation_runs`, `scenario_experiments`, `scenario_findings`
- **External Sync:** `TestbedSyncService` polls `Digital_twin."Testbeds"` every `2000 ms` and broadcasts updates to Socket.IO clients.

---

## 6. REST API Endpoints (`backend/src/index.ts`)

| Prefix / Route | Purpose |
|---|---|
| `/api/auth/*` | Login, signup, JWT cookie auth, user directory & RBAC (`admin`, `operator`, `viewer`) |
| `/api/testbeds`, `/api/testbeds/:testbedId/latest`, `/history` | Multi-testbed live & historical telemetry |
| `/api/topologies/*`, `/api/nodes/*`, `/api/edges/*` | Topology CRUD, canvas positions, viewport, detailed history |
| `/api/readings/latest`, `/api/readings/history/:nodeId` | Sensor readings & time-series |
| `/api/alerts/*` | Alert listing, read-marking, external alert ingestion |
| `/api/actuations/*`, `/api/hydro/pump` | ThingsBoard RPC & WiZ/pump actuation control |
| `/api/hydro/biocirca/*` | BioCirca-Hydro 6-agent state & arbitration stream |
| `/api/hydro/ai/*` | Hydro-AI Copilot & MAS-1 Scenario Lab endpoints |
| `/api/hydro/*` | Camera CV feeds, slot mapping, YOLOv8 diagnostics |
| `/api/llm/chat` | Water Distribution Coordinator Agent chat (`Line`, `Bus`, `Star`) |
| `/api/telemetry/thingsboard` | Inbound ThingsBoard HTTP telemetry webhook |

---

## 7. Ports, Services & Running the Platform

| Service | Port | Notes |
|---|---|---|
| Frontend (Vite / Built UI) | `5174` | Served on `192.168.0.21:5174` |
| Backend API & Socket.IO | `3002` | Express + Prisma + Socket.IO |
| Embedded MQTT (Aedes) | `1884` / `1886` | IoT telemetry broker |
| ThingsBoard HTTP / oneM2M | `8080` / `8081` | Nano 33 IoT & external device ingestion |
| ARIES UDP Vibration Listener | `5005` | Unicast UDP packets from VEGA ARIES IoT v2 |
| Philips WiZ Smart Plug | `38899` | Local UDP control (`192.168.0.53`) |
| Grafana | `3005` | `docker compose -f docker-compose.grafana.yml up -d` |
| Local Ollama LLM Server | `11434` | `qwen2.5:3b`, `qwen2.5:1.5b`, `qwen2.5-coder:1.5b`, `deepseek-r1:1.5b` |

### Quick Start
```bash
# Backend
cd backend && npm install && npm run dev

# Frontend
cd frontend && npm install && npm run dev

# Or combined shortcuts from project root:
npm run dev         # Water Distribution + Backend + Frontend
npm run dev:hydro   # Hydroponics + Backend + Frontend
```

# Methodology: Future Architecture for RL-Driven Maritime Route Optimization

## 1. Overview and Vision

Moving beyond the current static-graph network algorithms (e.g., Dijkstra and A*), the future architecture of the **Gubernator** maritime intelligence platform will transition to an AI-native, dynamic routing engine. This approach will utilize a **Hybrid Reinforcement Learning (RL) Framework** combining **Proximal Policy Optimization (PPO)** and **Deep Deterministic Policy Gradient (DDPG)**.

This shift allows the system to handle the stochastic nature of marine environments (weather changes, shifting ocean currents, moving oil spills) by continuously adapting the route in real-time. It solves the multi-objective optimization problem (fuel, time, safety, CII carbon compliance) naturally via RL reward functions instead of rigid graph heuristics.

---

## 2. Core Routing Architecture: Hybrid PPO + DDPG

The routing engine will model the maritime navigation problem as a Markov Decision Process (MDP), interacting with a simulated environment powered by the vessel's Holtrop-Mennen Digital Twin and live meteorological data.

### 2.1 Why a Hybrid Approach?
- **PPO (Proximal Policy Optimization):** Excellent for stable, discrete decision-making in large state spaces. Used here for **discrete waypoint selection** and macro-level routing decisions (e.g., spatial pathfinding, choosing edge transitions, avoiding discrete hazard zones like piracy areas or oil spills).
- **DDPG (Deep Deterministic Policy Gradient):** Designed for continuous action spaces. Used here for **continuous control of vessel kinematics**, specifically optimizing the continuous speed profile (engine RPM/load) along the chosen path to minimize fuel consumption while hitting ETA targets and CII compliance markers.

### 2.2 MDP Formulation
- **State Space ($S$):** 
  - *Vessel State:* Current coordinates (Lat/Lon), Draft, current speed, heading.
  - *Environmental Grid:* Local wind vectors (Open-Meteo), ocean current u/v vectors (CMEMS), wave height/direction.
  - *Hazard Proximity:* Distance to nearest land (Shapely STRtree), oil spill exclusionary polygons (NOAA ERMA/Sentinel-1), piracy zones, severe weather cells.
  - *Goal State:* Distance and bearing to destination port.
- **Action Space ($A$):**
  - *Discrete (PPO):* Heading adjustment angle or node selection in a real-time constructed spatial grid. 
  - *Continuous (DDPG):* Propeller RPM / Engine load percentage (determines vessel speed through water).
- **Reward Function ($R$):**
  - **+ $\alpha$**: Base reward for reaching the destination port.
  - **- $\beta_1$**: Penalty for fuel consumed per timestep (derived from Digital Twin physics).
  - **- $\beta_2$**: Emission penalty based on projected EU ETS carbon cost and CII rating degradation formula.
  - **- $\beta_3$**: Time penalty (if projected ETA > target ETA).
  - **- $\infty$**: Fatal penalties for land collision, entering active oil spill drift zones, or high-risk piracy zones.
  - **+ $\gamma$**: Reward bonus for aligning with favorable ocean currents to boost speed-over-ground.

---

## 3. Technology Stack

To support the distributed training and real-time inference of the hybrid RL architecture alongside the existing platform, the stack will be enhanced:

### 3.1 Backend & RL Inference
- **Core API Framework:** FastAPI (Python) for ultra-fast REST APIs.
- **RL Framework:** **Ray RLlib** or **Stable Baselines3** (PyTorch-based) for distributed training of the PPO/DDPG models across parallel simulated environments.
- **Digital Twin Simulation:** Custom Python environment (incorporating Holtrop-Mennen physics) wrapped as a standard **Gymnasium (OpenAI Gym)** environment for the agents to train in.
- **Spatial processing:** `xarray` and `pandas` for processing multi-dimensional NetCDF meteorological data. `Shapely` and `GeoPandas` for spatial indexing and hazard avoidance logic.
- **Caching & State Management:** **Redis** for high-speed in-memory state caching of live environmental grids and AIS data.

### 3.2 Frontend & UI
- **Framework:** React (using Vite) with TypeScript.
- **Mapping Engine:** Leaflet with WebGL layers (`Leaflet-velocity` for visualizing ocean current vectors, floating ETA confidence bands).
- **Live Updates:** WebSockets to stream the RL agent's active exploration and dynamic autonomous reroute events to the user dashboard.
- **UI Components:** Tailwind CSS, Recharts for rendering the multi-objective Pareto frontiers (e.g. Fuel vs Time graph).

### 3.3 AI Agent Orchestration Layer
- **Multi-Agent Swarm (Parallel Execution):** `asyncio` + `ThreadPoolExecutor` managing isolated expert agents (Weather, Risk, Fuel, Carbon, Compliance, Oil Spill).
- **LLM Function Calling:** Groq (Llama 3.3 70B), GPT-4o, and Gemini used as the cognitive interface to explain the RL engine's mathematical decisions to the captain via Natural Language and Voice Wake-Word ("Hey Gubernator").

---

## 4. Datasets & API Integration

The RL environment requires massive historical data for pre-training (imitation learning) and low-latency APIs for live inference.

### 4.1 Training Data (Historical & Simulation Prep)
To robustly pre-train the RL policy networks before live deployment:
- **Global Shipping Graph:** Shipping Lanes v1 (`.geojson`) and World Port Index (`Pub 150.csv`).
- **Vessel Tracks:** Historical AIS Representative Data (`.csv`) via **AISdb** or **MarineTraffic historical** to provide imitation learning baselines.
- **Historical Climate:** NASA MERRA-2 and ERA5 (ECMWF) for simulating years of historical weather patterns to expose the agent to varied storm scenarios.
- **Hydrography:** GEBCO Bathymetry (`.nc`) and OSM land polygons to train spatial collision-avoidance.

### 4.2 Live API Integrations (Real-Time Inference Environment)
These low-latency APIs will feed the real-time Observation State Matrix during active voyages:

#### Environmental & Oceanographic
- **Ocean Currents (Critical):** **CMEMS (Copernicus Marine Service)**. Provides u/v current models essential for the RL agent to learn current-riding efficiency.
- **Weather & Waves:** **Open-Meteo** and **MET Norway** APIs.
- **Tides:** **NOAA Tides & Currents** API.
- **Arctic Routing:** **NSIDC (National Snow and Ice Data Center)** API for dynamic sea ice concentration tracking.

#### Hazards & Risk Detection
- **Oil Spill Avoidance:** 
  - **NOAA ERMA (Environmental Response Management Application)** API for live spill coordinates.
  - **EU Copernicus Sentinel-1 SAR** for satellite slick detection.
  - *Mechanism:* The RL agent receives spill drift trajectories (using Lagrangian particle tracking models) as dynamic blocking obstacles during inference.
- **Piracy & Geopolitical:** 
  - **NATO Shipping Centre & ICC IMB** feeds for real-time high-risk maritime zones.
- **Natural Disasters:** **NASA EONET** and **USGS** for active cyclones and seismic events.
- **Social Sentiment:** **HuggingFace Inference API** (running DistilBERT) or `vaderSentiment` processing **GDELT** news to interpret geopolitical port disruptions.

#### Compliance & Carbon
- **CII & EU ETS pricing:** Formulas dynamically calculating IMO carbon intensity limits, utilizing live World Bank Carbon Pricing API or static ETS lookup tables to penalize high-carbon actions.

---

## 5. System Run-Time Architecture Flow

1. **Ingestion Loop:** A background scheduler periodically polls the Live APIs (CMEMS, NOAA ERMA, Open-Meteo) and constructs a global state grid cached in Redis.
2. **State Construction:** For an active voyage, the system extracts the local environment grid (e.g., a 100x100 NM bounding box around the ship) and spatial hazard polygons to build the State vector $S_t$.
3. **Agent Step Inference:** 
   - **PPO** processes $S_t$ to select the macro-heading adjustment or next logical waypoint.
   - **DDPG** processes $S_t$ and the planned heading to select the optimal continuous engine speed profile.
4. **Simulator Evaluation:** The Digital Twin calculates the exact transition: fuel burn, CO2 emission, new resulting coordinates, and elapsed time based on the agent's actions and environmental headwinds.
5. **Real-Time Notification & LLM Explanation:** If the RL agent adapts the route due to shifting parameters (e.g., a new oil spill appears), the LLM agent interprets the action and sends a WebSocket alert: 
   > *"Captain, satellite detected an oil spill expansion 50NM ahead. The RL agent is re-routing to exploit favorable Copernicus currents. New ETA +45 minutes, but CII rating is maintained at Category B."*

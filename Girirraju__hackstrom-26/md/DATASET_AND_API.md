# 🚢 GUBERNATOR: Dataset & API Documentation

This document provides a comprehensive overview of the **Gubernator** maritime intelligence platform's internal datasets, API architecture, external data dependencies, **and identified gaps where additional data/APIs are required** to reach full production readiness.

---

## 📂 1. Core Datasets (Currently Available)
Gubernator leverages a variety of static and processed datasets for routing, land avoidance, and vessel performance. These are located in `Backend/Dataset/`.

| Dataset Name | File Format | Description |
|--------------|-------------|-------------|
| **Shipping Lanes v1** | `.geojson`, `.shp` | High-resolution maritime shipping network and graph structure. |
| **World Port Index** | `.csv` (Pub 150) | Comprehensive list of ~3,800 global ports with coordinates and characteristics. |
| **AIS Representative Data** | `.csv` | Historical AIS tracks used for density analysis and ML baselines. |
| **Bathymetry** | `.nc` (NetCDF) | GEBCO high-resolution ocean depth data for draft-constrained routing. |
| **Ship Fuel Efficiency** | `.csv` | Fuel consumption coefficients per vessel type and Deadweight Tonnage (DWT). |
| **Canal & Chokepoint** | `.csv` | Physical constraints (draft, beam, length) for Suez, Panama, and Malacca. |
| **Land Polygons** | `Directory/ZIP` | OSM-derived land masks used by the Shapely-based land filtering engine. |
| **Maritime Port Performance** | `.csv` | Historical turnaround times and congestion metrics for global ports. |
| **Country/Subdivision Codes** | `.csv` | Geopolitical mapping for EEZ and port jurisdiction identification. |

---

## 🔌 2. API Architecture (FastAPI - Current)
The API is split into logical routers to handle optimization, environmental intelligence, and AI agents. Base URL is `/api/v1`.

### 📍 2.1 Route Optimization (`/optimization`)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/calculate` | `POST` | Primary routing engine. Takes `origin`, `destination`, `vessel_id`, and optional `avoid_areas`. Returns optimized variants. |
| `/vessels` | `GET/POST` | Fleet management: register new vessels or retrieve existing ship specs. |
| `/ports` | `GET` | Search and retrieve the World Port Index port list. |
| `/validate` | `POST` | Check a specific route for land collisions or depth violations. |

### 🌤️ 2.2 Environmental Intelligence (`/intelligence`)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/weather` | `GET` | Hourly atmospheric weather (wind, temp, pressure) for a specific coordinate. |
| `/marine-weather` | `GET` | Marine-specific conditions: wave height, swell period, and sea temperature. |
| `/marine-route` | `GET` | Batch route analysis: weather metrics mapped every 50 NM along the voyage. |
| `/velocity/frames` | `GET` | Leaflet-velocity compatible frames for wind/current animations. |
| `/tides` | `GET` | Real-time tide predictions powered by NOAA Tides & Currents. |
| `/marine-regions` | `GET` | Identifies if a point lies within an EEZ, MPA, or High-Risk Area. |

### 🚨 2.3 Global Risks & Events (`/intelligence`)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/news` | `GET` | Live maritime news feed aggregated from GDELT and maritime RSS. |
| `/earthquakes` | `GET` | USGS-powered earthquake alerts with tsunami warning flags. |
| `/events` | `GET` | NASA EONET natural disaster tracker (cyclones, wildfires, icebergs). |
| `/social/sentiment` | `GET` | Reddit NLP sentiment analysis for maritime conflict or supply chain disruption. |
| `/vessel-tracking/{id}`| `GET` | Near-real-time vessel position tracking via OpenSky Network. |

### 🤖 2.4 AI & Agentic Services (`/intelligence`)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/ai/chat` | `POST` | Conversational interface (Llama 3/GPT-4o) with tool-calling for route planning. |
| `/ai/voice-reroute` | `POST` | Dedicated wake-word endpoint: extracts hazard intent and triggers autonomous rerouting. |
| `/agents/analyze` | `POST` | **Multi-Agent Swarm**: Parallel execution of Weather, Risk, Fuel, and Compliance agents. |
| `/simulator/run` | `POST` | **Digital Twin**: Physics-based Holtrop-Mennen simulation for fuel vs. speed. |

### 🍃 2.5 Carbon & ESG Intelligence (`/intelligence/carbon`)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/cii` | `GET` | IMO Carbon Intensity Indicator (A–E) calculator based on distance and fuel. |
| `/eu-ets` | `GET` | European Union Emissions Trading System cost estimator (Euro/tonne). |
| `/esg-report` | `POST` | Generates a structured ESG document with carbon savings and compliance status. |
| `/ml-projection` | `POST` | Polynomial regression (5-year) of CII ratings vs. IMO tightening targets. |
| `/reduction-plan` | `POST` | Data-driven intervention list for improving a vessel's carbon rating. |

---

## 🌐 3. External Data Providers (Currently Implemented)
Gubernator utilizes the following free Tier-1 and open-source APIs currently:

| Provider | Data Usage | Link / Documentation |
|----------|------------|-----------------------|
| **Open-Meteo** | Wind, Waves, Sea Surface Temp | [open-meteo.com](https://open-meteo.com/en/docs/marine-api) |
| **GDELT Project** | Global Maritime News | [gdeltproject.org](https://www.gdeltproject.org/) |
| **USGS** | Seismic & Earthquakes | [earthquake.usgs.gov](https://earthquake.usgs.gov/fdsnws/event/1/) |
| **NASA EONET** | Natural Disasters Tracking | [eonet.gsfc.nasa.gov](https://eonet.gsfc.nasa.gov/) |
| **OpenSky Network** | Basic Vessel/Aircraft tracking | [opensky-network.org](https://opensky-network.org/) |
| **MarineRegions** | EEZ / Maritime Boundaries | [marineregions.org](https://www.marineregions.org/) |
| **NOAA Tides & Currents** | Real-time tide predictions | [tidesandcurrents.noaa.gov](https://api.tidesandcurrents.noaa.gov/api/prod/) |
| **Groq / Google Gemini** | AI Inference & Agent Logic | [groq.com](https://groq.com/) |

---

## 🚧 4. Identified Data & API Gaps (What is Needed)
To achieve full production readiness and fulfill the advanced features outlined in our Research Paper (e.g., Oil Spill Drift, CMEMS current routing, live piracy), the following datasets and APIs **must be integrated**. Currently, their absence limits routing precision and live operational safety.

### 4.1 Missing Ocean & Polar Data
- **Ocean Currents (CMEMS)**: Currently, the routing engine only applies a heuristic weather penalty. It **needs** the Copernicus Marine Service (CMEMS) Global Ocean Physics API to pull actual u/v current velocity vectors to calculate favorable/adverse current speeds.
- **Arctic / Polar Routing (Sea Ice)**: We lack sea ice concentration data for the Northern Sea Route. We need integration with the **NSIDC (National Snow and Ice Data Center)** API.

### 4.2 Missing Oil Spill Integration (Critical Feature)
- **NOAA ERMA**: To map active oil spills, we need the real-time GeoJSON API from the NOAA Environmental Response Management Application. 
- **EU Copernicus Sentinel-1 SAR**: Required for satellite oil slick detection mapping.

### 4.3 Missing Live AIS & Port Congestion Data
- **Premium AIS Data**: OpenSky Network (currently used) is primarily an aviation tracker with limited marine AIS capability. We need dedicated, global marine AIS via **MarineTraffic API** or **AISdb** (academic subscription) for real-time ship traffic density.
- **Port Congestion API**: Currently absent. We need a live API (e.g., from **VesselFinder** or **PortCast**) to update destination ETAs dynamically based on port queue times.

### 4.4 Missing Geopolitical & Piracy APIs
- **Piracy Advisories**: The RiskAgent requires live feeds from the **ICC IMB Piracy Reporting Centre** or **NATO Shipping Centre XML** to draw dynamic "High-Risk exclusion zones."
- **Social Sentiment Upgrade**: Keyword-based Reddit search is insufficient. We need to integrate the **X/Twitter Academic API** or fine-tuned **HuggingFace DistilBERT** APIs to process raw text for maritime supply chain disruption signals.

---

## 🔗 5. Required Datasets & APIs (With Links)
These are the exact endpoints and providers needed to fill the gaps identified in Section 4.

| Required Feature | Recommended Provider | Access Tier | Link |
|------------------|----------------------|-------------|------|
| **Ocean Currents (u/v)** | CMEMS Copernicus Marine Service | Free (Requires Registration) | [marine.copernicus.eu](https://marine.copernicus.eu/access-data) |
| **Oil Spill Hotspots** | NOAA ERMA API | Free Open Data | [erma.noaa.gov](https://erma.noaa.gov/) |
| **Sea Ice / Arctic** | NSIDC API / NOAA Ice | Free Open Data | [nsidc.org/data](https://nsidc.org/data/explore-data) |
| **Global Live AIS** | MarineTraffic API | Freemium / Paid | [marinetraffic.com/en/data/api](https://www.marinetraffic.com/en/data/api) |
| **Global Live AIS (Alt)**| VesselFinder API | Paid (Developer trial) | [vesselfinder.com/api](https://www.vesselfinder.com/api) |
| **Piracy Alerts** | NATO Shipping Centre / IMB | Free (XML/RSS feeds) | [shipping.nato.int](https://shipping.nato.int/nsc) |
| **Advanced Sentiment** | HuggingFace Inference API | Free / Freemium | [huggingface.co/inference-api](https://huggingface.co/docs/api-inference/index) |
| **Advanced NLP Model** | `vaderSentiment` Python package | Free Open Source | [github.com/cjhutto/vaderSentiment](https://github.com/cjhutto/vaderSentiment) |

---

## 🛠️ 6. Technical Stack Summary
- **Backend**: FastAPI (Python), NetworkX (Routing), SQLAlchemy (SQLite), Pydantic (Validation).
- **Frontend**: React (Vite), Leaflet (Mapping), Recharts (Analytics), Tailwind CSS (UI/UX).
- **AI**: Multi-backend support (Groq Llama 3.3, OpenAI GPT-4o, Google Gemini Pro).
- **Orchestration**: Parallel execution using `asyncio` and `ThreadPoolExecutor`.

---
*(Document generated: February 2026)*

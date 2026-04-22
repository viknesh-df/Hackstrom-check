# ZeroNorth Reference Plan & Competitor Case Study

This document serves as a comprehensive case study and implementation plan. It draws inspiration from the ZeroNorth platform while critically analyzing its limitations. By understanding what ZeroNorth does well—and where it falls short for various stakeholders—we can build a more robust, transparent, and dynamic routing & tracking platform.

---

## 🏗️ 1. Our Proposed System: Dynamic & Multi-Modal Routing

Unlike platforms that constrain users into a single "optimal" path based purely on their own proprietary algorithms, our system will empower users by asking exactly what they prioritize. 

**User-Selected Routing Modes:**
- **Smart Optimized Route:** A balanced algorithm weighing time, fuel, safety, and emissions (The default).
- **Fastest Route:** Pure time-minimization strictly adhering to safe bathymetry and constraints.
- **Fuel Conserved Route:** Slow-steaming and wind-assisted routing to minimize fuel burn.
- **CO2 Conserved Route:** Strict adherence to ECA zones and lowest-carbon output profiles.
- **Cost Conserved (Cost-Based) Route:** Factors in live Bunker Arbitrage, canal toll costs, demurrage risks, and overall OPEX to deliver the highest USD yield.

**Dynamic Weather Re-Routing:**
Routing is not static. Our system will continuously poll meteorological APIs. When weather changes significantly (e.g., unexpected swells, storms developing), the system will recalculate the active voyage and *dynamically push a re-routing recommendation* to the master and onshore teams.

---

## 📊 2. Data Infrastructure Requirements

To power this level of dynamic routing and intelligence, we require an expansive and live data lake. Based on our `Dataset` directory and reference `Data List`, our engine runs on:

### Static & Structural Data — Datasets, Sources & Links

#### 🗺️ Primary Maritime Shipping Routes & Passages (NEW — Authoritative Sources)

> This replaces the earlier `Shipping-Lanes-v1.shp` from GitHub. The following are the definitive route datasets we use.

**1. Map of Passages with Shipping Routes (Local PDF)**
- **File:** `Dataset/Map-Passages-with-Shipping-Routes.pdf`
- **Description:** Our primary hard-copy authoritative reference defining all named maritime passages, key straits (Malacca, Hormuz, Suez, Panama, Drake, Bab-el-Mandeb, Dover, Lombok, Luzon, Tsugaru, etc.) and their associated shipping corridor alignments. This is the ground truth for:
  - Named passage definitions (choke points, restricted zones, width constraints)
  - Canonical north/south/eastbound lane separations
  - Traffic separation schemes (TSS) at key passages
  - Draft/depth limits per passage used to validate vessel routing eligibility

**2. ArcGIS Global Shipping Lanes Layer (Live Map)**
- **URL:** [ArcGIS Map Viewer — Global Shipping Lanes](https://www.arcgis.com/apps/mapviewer/index.html?layers=12c0789207e64714b9545ad30fca1633)
- **Item ID:** `12c0789207e64714b9545ad30fca1633`
- **Source Authority:** Based on CIA *Map of the World's Oceans, October 2012* — the most widely referenced global maritime route network in academic and environmental literature.
- **Description:** Polyline features representing the principal global shipping lane network, used to construct our routing graph. Every major ocean highway (Trans-Pacific, North Atlantic, Cape of Good Hope, Suez corridor, etc.) is represented.
- **Programmatic GeoJSON Download:**
  ```
  https://services.arcgis.com/P3ePLMYs2RVChkJx/ArcGIS/rest/services/World_Shipping_Lanes/FeatureServer/0/query?where=1=1&outSR=4326&f=geojson
  ```

**3. Zenodo Mirror — GeoJSON + Shapefile (Programmatic Download)**
- **URL:** [doi.org/10.5281/zenodo.6361763](https://doi.org/10.5281/zenodo.6361763)
- **Description:** A clean, versioned GeoJSON and Shapefile export of the same CIA-sourced shipping lane network. This is what we use as our locally cached routing graph, loaded at startup by the backend routing engine.

**How We Build the Routing Graph from These Sources:**
1. Load the Zenodo GeoJSON (or ArcGIS query) as a `NetworkX` / `igraph` polyline graph.
2. Cross-reference each edge/segment against the PDF passage definitions to assign passage-specific constraints (draft limits, required speed reductions, TSS rules).
3. Overlay bathymetry (`Bathymetry.nc`) to validate each edge is deep enough for the vessel's draft.
4. Clip routing edges against land polygons (`coastlines-split-4326`) to remove any incorrect over-land segments.
5. The final validated graph is the input to our 5-mode optimization engine (Smart, Fastest, Fuel, CO2, Cost).

---

#### 🌊 Supporting Geospatial Data

- **Bathymetry (Draft Validation):** [`Bathymetry.nc`] sourced from [GEBCO](https://www.gebco.net/) and [NOAA NCEI](https://www.ncei.noaa.gov/maps/bathymetry/).
- **Land Polygons & Coastlines:** `coastlines-split-4326` sourced from [OpenStreetMap Export](https://www.openstreetmap.org/export) — used to verify no route crosses land.
- **Canal & Chokepoint Constraints:** [`Canal & Chokepoint Constraint.csv`] supplemented by [EIA World Oil Transit Chokepoints](https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints).

#### 🏭 Maritime Infrastructure Data

- **World Port Index:** [`Updated Pub 150.csv`] sourced from [NGA/MSI Publications](https://msi.nga.mil/Publications/) — origin/destination port lookup, depth, facilities.
- **Port Performance:** [`Maritime Port Performance.csv`] supplemented by [IMF PortWatch](https://portwatch.imf.org/) for live congestion data.
- **UN/LOCODE Port Codes:** [UNECE LOCODE](https://unece.org/trade/uncefact/unlocode) for standardized port identification.
- **Vessel Specifications:** [`IMO Data.xlsx`] + [Global Cargo Ships Dataset](https://www.gigasheet.com/sample-data/global-cargo-ships-dataset).

#### 📡 Emissions & Fuel Data

- **Emission Factors:** [`EFDB_output.xlsx`] from [IPCC EFDB](https://www.ipcc-nggip.iges.or.jp/EFDB/main.php).
- **Fuel Types & Conversions:** [`Fuel Conversion.xlsx`] + [`Ship Fuel Efficiency.csv`] aligned with [IMO GHG Strategy](https://www.imo.org/en/ourwork/environment/pages/technical-and-implementation/reducing-greenhouse-gas-emissions-from-ships.aspx).
- **EEA Guidebook:** [European Environment Agency EMEP-EEA Guidebook 2023](https://www.eea.europa.eu/en/analysis/publications/emep-eea-guidebook-2023).

### Live & Dynamic Telemetry

- **Vessel Tracking & AIS:** Real-time & Historical tracking via Global AIS Vessel Presence datasets from [Global Fishing Watch](https://globalfishingwatch.org/datasets-and-code-vessel-identity/) and [AIS Vessel Presence Updates](https://globalfishingwatch.org/platform-update/global-ais-vessel-presence-dataset/).
- **Meteorological/Oceanographic Feeds:** Live wind, wave height, swell period, and current vectors from Copernicus Marine Service or [EMODnet](https://emodnet.ec.europa.eu/en) — used by the Dynamic Re-Routing engine.
- **Bunker Market Data:** Live port-level pricing for HSFO, VLSFO, and LSMGO — required for the Cost Conserved routing mode.
- **Marine Incident & EONET Events:** Real-time hazard overlays (seismic events, cyclones) from USGS/NASA EONET feeds.

---

## 🚨 3. ZeroNorth — Disadvantages & Limitations by Stakeholder

Below is a critical analysis of ZeroNorth's platform features from every major stakeholder perspective. We will use these limitations to target functional advantages in our own platform.

### 👑 Vessel Owners
**SMARTShip / Vessel Optimisation**
- The platform's fuel modelling combines naval architecture with ML — but the model's accuracy depends on quality sensor data. Older vessels with legacy onboard systems may struggle to provide reliable inputs, making optimisation outputs unreliable or misleading.
- Hull fouling alerts are reactive trend-based signals, not direct hull inspection data. Owners still need third-party underwater surveys to act — the platform doesn't eliminate that cost.
- AI anomaly detection for machinery failures is probabilistic. False positives can create maintenance fatigue; false negatives can give a false sense of security.

**ShipPalm (Ship Management)**
- A comprehensive tool that addresses maintenance, dry docking, and procurement — but this breadth means high implementation complexity. Smaller owners without a dedicated IT/data team will struggle to operationalise it fully.
- No clear mention of integration with industry-standard PMS systems (e.g., AMOS, DNV Nauticus). Migration from existing systems is a significant cost and risk.

### ⚙️ Commercial Operators
**Voyage Optimisation**
- Multiple route comparisons with weather, speed, and CO₂ insights sound powerful, but route recommendations are only as good as the weather data feed. In rapidly changing sea conditions (e.g., cyclones, unexpected swells), algorithmic suggestions can lag real conditions. *[Our Solution: Dynamic Weather Re-routing]*
- Optimisation is heavily focused on fuel. Operators with complex multi-port itineraries, cargo laycan constraints, or demurrage exposure may find the tool oversimplifies commercial trade-offs.

**Charter Select**
- Automatically extracts information from cargo and position emails using ML — but this creates a risk of mis-parsing broker language, abbreviations, or non-standard formats. A fixation error here (wrong cargo size, wrong port) at the chartering stage has serious financial consequences.
- Integration via API with existing tools is mentioned, but chartering desks often rely on highly customised workflows. Real-world API alignment is rarely plug-and-play.

### 📋 Charterers
**Vessel Reporting & Emission Analytics**
- 200+ data validation points in vessel reporting may be thorough, but this also means significant crew workload. Seafarers can experience report fatigue, leading to data entry errors that then propagate through the analytics chain.
- Charterers ultimately depend on what owners and operators input. If counterparties aren't on ZeroNorth — or aren't disciplined users — the claimed "single source of truth" breaks down.
- Benchmark comparisons against charter party demands are useful, but disputed performance claims (e.g., speed/consumption warranties) still require legal processes that the platform doesn't resolve.

### ⛽ Bunker Stakeholders (Buyers & Suppliers)
**Bunker Procurement / Bunker Pricer**
- Daily price indications from 170+ ports across 3 fuel grades — but these are *indications*, not binding quotes. Actual traded prices from suppliers can deviate significantly, especially in thin-market ports.
- Port arbitrage features are useful but don't account for port congestion, stem availability, or logistical delays — all of which dominate actual bunker decisions.
- The platform has no credit risk or counterparty assessment tools. Physical bunker procurement involves significant credit exposure, which operators must manage entirely outside ZeroNorth.

**eBDN (Electronic Bunker Delivery Note)**
- Digital BDN adoption requires both the ship and the bunker supplier to be on the system. In ports where suppliers haven't adopted eBDN, the feature is unusable — and many smaller or regional ports lag significantly on digital adoption.

### 🌍 Across All Stakeholders — Systemic Limitations
- **Data Dependency:** The platform claims over 1.2 billion data points, but the quality of insight is only as good as the underlying data. Inaccurate noon reports, sensor drift, or inconsistent manual inputs degrade every model downstream.
- **Connectivity at Sea:** The platform is fully web-based. While offline support exists for vessel reporting, real-time voyage optimisation requires satellite connectivity.
- **Vendor Lock-in:** A single unified platform with proprietary data models means deep dependency on ZeroNorth.
- **Regulatory Coverage:** The regulatory landscape is evolving fast. There's no transparent guarantee of how quickly new mandates are incorporated.
- **Crew & Change Management:** The platform assumes crew adoption. In practice, multinational crews with varying digital literacy make consistent platform usage a persistent operational challenge.

---

## 🚀 4. Identifying Our Competitive Blue Ocean (Feature Gaps to Fill)

To beat platforms like this, we need to introduce features that directly solve the unaddressed pain points highlighted above. 

### For Vessel Owners
*   **Integrated P&I / Insurance Linkage:** Flag when a voyage or maintenance decision creates insurance risk. Very few, if any, platforms natively tie dynamic routing to underwriters' risk models today.
*   **Crew Performance Analytics:** Fuel consumption varies enormously by crew behavior. We will link reporting data to crew efficiency scoring (for owners managing manning companies) to train and incentivize specific behaviors.

### Data Transparency & Verification
*   **Input Audit Trail:** Show every user who entered what data, when, and from which device. If a noon report gets disputed, you can trace it to the exact officer. Full visibility builds immutable trust between owners, charterers, and operators.
*   **Data Confidence Scoring:** Every output metric (fuel consumption, ETA, emissions figure) should carry a visible reliability score based on how complete and consistent the underlying inputs were. Users shouldn't be left guessing if they’re looking at solid data or garbage-in-garbage-out.

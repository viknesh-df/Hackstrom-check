# The Big Picture: Plain Human View

**Imagine the system as a super-experienced global maritime advisor.**

It watches millions of past voyages, learns how ships behaved in different conditions, understands weather, traffic, fuel efficiency, and environmental risk, and then gives captains:

> “Given everything happening right now, this route is safer, cheaper, and greener.”

* It does not drive the ship.
* It thinks and recommends.

## 1. What Data Is Collected

The system learns from observation, not control.
* No engine data.
* No ship automation.
* No risky experiments.
* Only externally observable information.

### A. Environmental Data (The Ocean Situation)
Collected continuously from global services:
* **Weather:** wind speed and direction, storms, pressure systems, precipitation, cyclone tracks
* **Ocean Conditions:** wave height, wave direction, ocean currents, swell patterns

**Why needed:** Ships behave differently depending on sea state. The AI learns how humans actually react to weather.

### B. Traffic Data (What Other Ships Are Doing)
From AIS (Automatic Identification System). Every large vessel broadcasts:
* position
* speed over ground
* heading
* destination
* timestamp

This creates a global live map of shipping behavior. From this, the system learns:
* common routes
* congestion zones
* collision-risk areas
* port delays
* chokepoint patterns

### C. Historical Voyage Behavior
**This is the most important dataset.** The system reconstructs:
* millions of past voyages
* route deviations
* slow steaming decisions
* weather avoidance patterns
* arrival success or delay

**Basically:** the AI learns from decades of human navigation experience.

### D. Derived Signals (Not Directly Measured)
The system infers things like:
* ETA reliability
* congestion buildup
* fuel usage trends
* environmental exposure

These are learned statistically.

## 2. How the System Understands the World

All incoming data is merged into something called the **Maritime State**.

Think of it as: *A live digital understanding of the ocean right now.*

It includes:
* ship position
* nearby traffic
* future weather evolution
* regulations
* environmental risks
* voyage goals

### Why Graph Neural Networks Are Used
Shipping is a network:
* ports = nodes
* routes = connections
* ships = moving agents

A Graph Neural Network compresses the entire global shipping system into something AI can reason about efficiently. Instead of seeing isolated ships, the system sees patterns.

## 3. How the AI Learns (Very Important)

This is where your architecture becomes unique. The system uses **Conservative Offline Reinforcement Learning**. Let’s unpack this.

### Traditional Reinforcement Learning
Normal RL learns like this: Try → fail → learn → try again.
Works for video games. Dangerous for ships. A ship cannot “try a bad route” just for learning.

### Your Approach: Offline Learning
The AI never experiments in real life. Instead:
1. It studies historical voyages.
2. It asks:
   * Which decisions worked best?
   * Which caused delays?
   * Which avoided storms?
3. It improves policies offline. Ships are never experiments.

#### Step 1: Behavior Cloning
First, the AI copies human navigators. It learns:
* where ships normally sail
* safe decisions
* typical responses

**Result:** AI starts already behaving like an experienced captain.

#### Step 2: Conservative Q Learning
Now optimization begins. The AI evaluates:
*“Among all historical safe actions, which performed better?”*

**Important rule:** It cannot invent completely new risky behavior. It can only improve within proven safe boundaries.

#### Step 3: Policy Constraints
Hard safety rules block dangerous ideas:
* avoid restricted waters
* obey COLREG navigation rules
* stay within realistic headings
* avoid hazards

Even if AI suggests something unsafe → system rejects it.

## 4. Learning Rare Events Safely

**Problem:** Extreme storms are rare.

**Solution:** The system replays historical voyages but changes conditions:
* stronger storms
* altered currents
* heavy congestion
* closed ports

This creates synthetic training scenarios. The AI learns rare situations without risking real ships.

## 5. Routing Decision Engine (What the AI Actually Does)

When a voyage is active:
1. Current ocean state is analyzed.
2. AI generates several possible routes.
3. Each route is scored based on:
   * travel time
   * congestion risk
   * safety
   * emissions impact
   * environmental exposure

**Output is NOT:** “Turn ship left.”
**Output is:** “Route A reduces fuel and storm exposure with similar ETA.”

*Captain decides.*

## 6. Traffic Intelligence (Fleet Awareness)

The system studies how thousands of ships interact. It predicts:
* port congestion hours before it forms
* chokepoint slowdowns
* traffic convergence
* collision risk probability

It *does not* coordinate ships. It *predicts* behavior.

## 7. Environmental Intelligence

The system also evaluates environmental impact.

### Fuel & Emissions Modeling
Even without engine data, the AI estimates fuel usage from:
* vessel type
* speed
* weather resistance
* historical behavior

**Outputs:** fuel estimate, CO₂ emissions, carbon intensity risk.

### Oil Spill Risk Modeling
The system estimates environmental exposure risk. It considers:
* sensitive ecosystems
* grounding-prone areas
* traffic density
* weather drift patterns

It predicts impact risk, not spill occurrence itself.

### Bayesian Updating
Environmental data always contains uncertainty. The AI continuously updates probability ranges as new weather data arrives.
Instead of saying: “Risk = 10%”
It says: “Risk likely between 8–14%.”

## 8. Safety Framework (Most Important Part)

A separate deterministic system validates everything. Before recommendations reach humans:
* rules checked
* hazards verified
* historical safety envelope enforced
* past voyages replayed for validation

**This guarantees:** ships never become experiments.

## 9. Continuous Learning (How It Improves Over Time)

After voyages, the system records:
* what AI suggested
* what captain chose
* actual outcome
* prediction errors

Learning happens later, offline. New models deploy only after validation.

### Federated Learning
Different shipping companies can contribute learning without sharing raw data. Each fleet trains locally → shares only model updates.
**Result:** Global intelligence grows while privacy remains protected.

### Regulatory Intelligence
An automated agent monitors IMO regulation updates. When rules change:
* optimization objectives adjust automatically
* compliance remains current
* **No manual redesign needed.**

## 10. Human Interface

Final output to operators includes:
* recommended routes
* explanation of reasoning
* fuel and emissions forecast
* environmental risk score
* confidence intervals

**Human remains in control. Always.**

## 11. How the System Evolves

As more voyages occur:
* routing improves
* congestion prediction improves
* environmental accuracy improves
* uncertainty decreases

The system becomes a collective maritime intelligence network.

## 12. What the System Intentionally Does NOT Do

To remain safe and certifiable, it **does NOT**:
* steer ships
* control engines
* experiment at sea
* perform autonomous navigation

It is **intelligence, not autonomy**.

## Final Mental Model

Think of it as:
* A global AI navigator advisor.
* It learns from humanity’s entire navigational history.

---

# The Real Operational Picture

Your platform becomes something like:
**An AI operations analyst sitting inside the Fleet Operations Center 24/7.**

It continuously watches: oceans, weather, ports, fleet movements, regulations, environmental risks, and advises humans.

## 1. Where the System Lives

Physically, the system is not on the ship. It runs mainly in:
✔ Cloud infrastructure
✔ Fleet Operations Centers
✔ Shore-based routing teams

**Typical users:**
* fleet operations managers
* voyage planners
* chartering teams
* sustainability officers
* captains (via reports)

Ships receive recommendations, not control signals.

## 2. Before a Voyage Starts (Planning Phase)

### Step 1: Voyage Request
**Example:** A vessel must sail: Singapore → Rotterdam.
Operator inputs: vessel type, cargo constraints, ETA requirement, fuel priorities, environmental policies.

### Step 2: System Builds Situation Awareness
The platform gathers live data:
* weather forecasts for next 15–30 days
* expected currents
* piracy warnings
* congestion predictions
* emission exposure zones
* historical routes used by similar vessels

It creates a future prediction map of the ocean.

### Step 3: Routing Intelligence Agent Works
Instead of computing one route, the AI generates multiple candidate strategies.
**Example:**
* **Route A:** Fastest ETA but higher fuel burn.
* **Route B:** Slightly longer but avoids storms.
* **Route C:** Lower emissions exposure.

Each route receives scores: ETA probability, fuel estimate, congestion risk, environmental risk, regulatory exposure.

### Step 4: Safety Validation
Before humans even see results, the Safety Framework checks:
* COLREG compliance
* restricted zones
* unsafe weather exposure
* unrealistic maneuvers

*Unsafe routes never appear.*

### Step 5: Human Decision
Operations team sees:
* ranked route options
* explanation
* risk tradeoffs
* confidence intervals

They select one. The captain receives the voyage plan.
**AI advised. Human decided.**

## 3. During the Voyage (Live Operation)

Now the ship is sailing. The system shifts into continuous monitoring mode.

### Continuous Monitoring Loop
Every few minutes, the system ingests:
* updated weather
* ship AIS position
* traffic changes
* new hazards
* port delays

It constantly asks: *“Is the original plan still optimal?”*

### Example Situation
Mid-ocean storm intensifies unexpectedly. The system detects:
* increasing wave resistance
* rising fuel risk
* ETA degradation probability

Routing Agent recomputes alternatives. It may recommend:
*“Shift 2° north to avoid developing wave system.”*

Captain receives advisory update. No automatic maneuver occurs.

### Traffic Intelligence in Action
Approaching Suez Canal: System predicts congestion forming 18 hours ahead using fleet behavior patterns.
**Recommendation:** slow steam early, reduce fuel burn, arrive exactly when queue clears.
**Result:** Fuel saved without delaying arrival.

### Environmental Intelligence in Action
If route approaches sensitive ecological region, system flags: ecological exposure risk, emissions impact, liability probability.
Operations team can choose safer alternative.

## 4. After Voyage Completion (Most Important Part)

This is where learning actually happens.

### Data Collected After Voyage
The system records:
* route taken
* weather encountered
* ETA accuracy
* fuel estimation error
* operator decisions
* captain overrides
* unexpected events

This becomes new experience.

**Crucial Concept:**
The ship did NOT train the AI.
The ship produced experience.
Learning happens later.

## 5. Offline Learning Cycle

Periodically (weekly/monthly), training infrastructure activates.

### Step 1: Dataset Update
Millions of voyages accumulate. System builds updated training dataset.

### Step 2: Behavior Comparison
AI compares:
* recommended route vs actual route
* predicted outcome vs real outcome

It learns where it was wrong.

### Step 3: Conservative RL Training
The AI improves policy only within safe historical limits. It cannot invent radical behavior. It can only refine proven strategies.

### Step 4: Synthetic Scenario Training
Historical voyages are replayed under modified conditions (stronger storms, heavier traffic, altered currents). This teaches rare situations safely.

### Step 5: Validation
Before deployment, the new model is tested against thousands of past voyages.
If performance worsens even slightly → rejected.

### Step 6: Shadow Deployment
New AI runs silently alongside old model. If stable → becomes active advisor.

## 6. Continuous Fleet Intelligence Growth

As more companies use the platform, the system learns collectively:
* global congestion patterns
* new trade routes
* changing climate effects
* operational best practices

Federated learning allows this without sharing private data. The platform gradually becomes: **A global maritime intelligence network.**

## 7. Role of Humans (Extremely Important)

Humans remain central.
* **Captains:** Execute navigation.
* **Fleet Operators:** Choose strategies.
* **AI:** Provides probabilistic intelligence.

*This alignment is why regulators will accept the system.*

## 8. Infrastructure Behind the Scenes

Real deployment involves:
* **Cloud Systems:** data ingestion pipelines, ML training clusters, forecasting engines.
* **Real-Time Systems:** streaming AIS ingestion, event processing, recommendation services.
* **Model Systems:** RL policy servers, validation engines, safety rule engines.

## 9. What Makes This Architecture Powerful

It combines three normally separate worlds:
1. Reinforcement learning
2. Maritime operations knowledge
3. Environmental risk intelligence

*...without introducing unsafe autonomy.*

## 10. Mental Model to Remember

Your system is not: **An autonomous ship.**
It is: **An always-learning maritime operations brain assisting humans worldwide.**

---

# The Offline Plan: Fully Disconnected Operation (Vessel-Side)

While the primary intelligence lives in the cloud and shore-based Fleet Operations Centers, ships at sea may experience **complete satellite communication blackouts** (due to extreme weather, geopolitical jamming, or hardware failure). For the system to be truly robust, it must continue protecting the vessel while entirely offline.

## 1. The Onboard "Shadow" Edge Node
A lightweight, physics-only version of Gubernator is installed on the ship's local edge server before departure. 

It does **not** contain the massive Global Maritime State, but it DOES contain:
* The pre-computed voyage plan (the chosen route and acceptable alternatives).
* The ship’s physical Digital Twin (Holtrop-Mennen models for fuel consumption and resistance).
* Downloaded static hazards (e.g., shallow waters, static piracy zones).

## 2. Ingesting Local Sensor Data (No Internet Required)
When disconnected from the global cloud, the Edge Node shifts to reading data directly from the ship's local instruments:
* **Local AIS Receiver:** Tracking ships within VHF radio line-of-sight (approx 20-30 nautical miles).
* **Ship's Anemometer & Barometer:** Measuring immediate local wind speed and pressure drops.
* **ECDIS & GPS:** To maintain exact coordinates without external API calls.

## 3. The Offline Routing Engine
Without the internet, the AI cannot download the newest weather forecasts or global port congestion. However, it can still function as a localized tactical advisor:

### Tactical Hazard Avoidance
If the onboard radar and local AIS detect an unexpected cluster of vessels or localized storm conditions blocking the pre-planned route, the Edge Node uses its local routing logic to suggest a COLREG-compliant deviation that minimizes fuel penalty.

### Fuel Optimization Under Blind Conditions
If the ship hits heavier-than-expected waves (detected by sudden changes in RPM vs speed-through-water), the Edge Node re-calculates the optimal engine load needed to safely reach the next waypoint, keeping fuel burns as close to the master plan as physically possible.

## 4. Reconnection and State Sync
Once the satellite connection is restored:
* **Upload (Experience Transfer):** The ship uploads the high-fidelity sensor logs and any offline tactical deviations it made.
* **Download (State Refresh):** The Global Cloud pushes the updated ocean state, new weather forecasts, and revised ETA targets.
* **Seamless Handoff:** The local Edge Node steps back, and the shore-based intelligence network resumes primary advisory control.

This guarantees that the ship is **never truly blind**, even when completely disconnected from the digital world.

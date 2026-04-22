# Gubernator Project Plan: Agile Development & Timeline

## 1. Project Overview
This document outlines the project plan, methodology, and Scrum framework for the development of **Gubernator**, an AI-native, dynamic maritime routing engine utilizing a Hybrid Reinforcement Learning (PPO + DDPG) framework.

---

## 2. Agile Methodology Formulation
The project will be executed using the **Agile Scrum framework** to iteratively deliver value, adapt to complex RL model training challenges, and ensure continuous alignment with maritime industry standards (e.g., IMO, CII compliance). The iterative nature of Scrum is ideal for machine learning projects where model performance and reward function tuning require constant feedback loops.

---

## 3. Scrum Roles and Responsibilities
Detailed definitions of the roles within the Gubernator Scrum Team:

### 3.1 Product Owner (PO)
- **Role:** Defines the product vision and maximizes the value of the product resulting from the work of the Development Team.
- **Responsibilities:**
  - Manages, refines, and prioritizes the **Product Backlog**.
  - Ensures the backlog aligns with business goals (fuel efficiency, CII compliance, safety optimization).
  - Acts as the primary liaison between stakeholders (captains, fleet managers, maritime regulatory bodies) and the development team.
  - Makes definitive decisions on product features and accepts or rejects work results at Sprint Reviews.

### 3.2 Scrum Master
- **Role:** Servant-leader for the Scrum Team, ensuring Scrum practices, events, and artifacts are understood and enacted.
- **Responsibilities:**
  - Facilitates Scrum events (Daily Standup, Sprint Planning, Sprint Review, Sprint Retrospective).
  - Actively identifies and removes impediments blocking the Development Team (e.g., unblocking API access to CMEMS or NOAA, resolving cloud infrastructure bottlenecks for Ray RLlib).
  - Coaches the team in self-organization and cross-functional collaboration.
  - Protects the team from external interruptions and scope creep during Sprints.

### 3.3 Development Team (Developers)
- **Role:** A cross-functional group of professionals who do the work of delivering a potentially releasable Increment of "Done" product at the end of each Sprint.
- **Responsibilities:**
  - Comprised of **Data Scientists** (RL models, Reward tuning), **Backend Engineers** (FastAPI, Redis, Data Pipelines), **Frontend Engineers** (React, Leaflet, UI/UX), and **MLOps Engineers**.
  - Self-organizes to turn the prioritized Product Backlog items into working increments.
  - Collaborates to train models, integrate real-time APIs (Open-Meteo, NOAA), build the UI dashboard, and maintain system architecture.

---

## 4. Sprint Structure
- **Sprint Duration:** 2 Weeks (14 days).
- **Sprint Planning:** At the start of each sprint to define the *Sprint Goal* and select backlog items to formulate the *Sprint Backlog*.
- **Daily Scrum:** 15-minute daily synchronization meeting for the Development Team to plan work for the next 24 hours.
- **Sprint Review:** At the end of the sprint to demonstrate the working increment to stakeholders (e.g., showcasing a working PPO agent navigating a simulated hazard).
- **Sprint Retrospective:** A continuous improvement meeting held after the review for the team to inspect itself and create a plan for improvements to be enacted during the next Sprint.

---

## 5. Product Backlog
A high-level view of the prioritized Epics and User Stories.

### Epic 1: Foundation and Simulation Environment Setup
- **Story:** As a Data Scientist, I need a Holtrop-Mennen Digital Twin simulation mapped to a Gymnasium environment to train our agents.
- **Story:** As a Backend Engineer, I need to set up data ingestion pipelines for historical AIS tracking data and NASA MERRA-2 weather data.
- **Story:** As an MLOps Engineer, I need to establish the foundational backend infrastructure using FastAPI and Redis mapping.

### Epic 2: Reinforcement Learning Engine (Core)
- **Story:** As a Data Scientist, I need to implement Proximal Policy Optimization (PPO) for discrete waypoint selection and hazard avoidance logic.
- **Story:** As a Data Scientist, I need to implement Deep Deterministic Policy Gradient (DDPG) for continuous engine RPM and speed control.
- **Story:** As a Product Owner, I need reward functions correctly balancing ETA targets, fuel minimization, and CII carbon compliance constraints.
- **Story:** As an MLOps Engineer, I need to configure distributed training for our RL models using Ray RLlib.

### Epic 3: Real-Time Live API Integrations
- **Story:** As a Backend Engineer, I need to integrate Copernicus Marine Service (CMEMS) to provide real-time ocean current u/v vectors.
- **Story:** As a Backend Engineer, I need to integrate NOAA ERMA for dynamic, real-time oil spill polygon detection and exclusion.
- **Story:** As a Backend Engineer, I need to implement routing constraints based on Open-Meteo live wind and wave condition vectors.

### Epic 4: AI Orchestration & User Interface
- **Story:** As a Frontend Engineer, I need to design a React and WebGL map (Leaflet) dashboard to render the active voyage.
- **Story:** As a Frontend Engineer, I need to establish WebSocket connections to stream RL agent actions to the dashboard dynamically.
- **Story:** As an orchestration dev, I need to implement an LLM mechanism (Groq/Llama-3.3) to provide human-readable explanations of the RL routing decisions.

---

## 6. Project Timeline (Jan 5 - May 5 Roadmap)

The 4-month timeline utilizes intensive 2-week sprints to deliver the core functionality rapidly.

**Phase 1: Initiation, Dataset Acquisition & Foundational Architecture (Jan 5 - Jan 31)**
- *Sprints 1-2* (✅ **COMPLETED**)
- Finalize system architecture and acquire historical dataset access (AISdb, Global Ports, MERRA-2).
- Establish backend framework (FastAPI) and set up local SQLite/database indexing.
- Initialize React frontend repository with routing and basic component structures.
- **Milestone:** Scaffolding complete and live data endpoints successfully reachable.

**Phase 2: Dashboard UI & Heuristic Backend (Feb 1 - Feb 28)**
- *Sprints 3-4* (✅ **COMPLETED**)
- Develop interactive React Dashboard with WebGL Leaflet map (`CIIDashboard`, `EngineLog`, `TrafficDensity`).
- Develop robust heuristic routing backend integrating various APIs (Weather, Tide, Port info, Geography queries).
- Orchestrate basic Multi-Agent interactions in backend (`agent_orchestrator.py`).
- **Milestone:** Minimum Viable Product (MVP) dashboard running with active API feeds and static network analysis.

**Phase 3: Core RL Simulation & Training (Mar 1 - Mar 31)**
- *Sprints 5-6* (🚀 **UPCOMING**)
- Develop the core Gymnasium digital twin wrapper embedding Holtrop-Mennen physics.
- Implement Hybrid RL logic: PPO for discrete waypoint adjustments, DDPG for continuous engine RPM.
- Pre-train RL models on historical AIS tracking data (Imitation Learning).
- **Milestone:** Initial RL agents learn to navigate historical routes optimizing for fuel vs. time.

**Phase 4: Real-Time RL Inference Integration (Apr 1 - Apr 30)**
- *Sprints 7-8* (🚀 **UPCOMING**)
- Connect live CMEMS and NOAA ERMA data explicitly into the RL State Vector ($S_t$) caching layer via Redis.
- Transition routing engine from Static graph searches to live RL model inference.
- Hook websocket streams to push live RL agent route deviations directly to the React map.
- Integrate the LLM (Llama 3.3/GPT-4o) to natively translate RL mathematical outputs into readable notifications.
- **Milestone:** Full real-time RL dynamic route rerouting operational.

**Phase 5: Stress Testing, CII Optimization & Launch (May 1 - May 5)**
- *Sprint 9 (Final Polish Sprint)* (🚀 **UPCOMING**)
- End-to-end simulation stress tests scaling edge cases (e.g., hurricane evasions vs oil spills).
- Fine-tune RL Reward functions targeting multi-objective Pareto frontiers explicitly for CII carbon compliance.
- UI bug squashing and final deployment containerization.
- **Milestone: Version 1.0 Release Candidate delivered by May 5.**

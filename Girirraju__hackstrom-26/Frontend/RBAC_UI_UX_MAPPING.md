# RBAC Frontend UI/UX Mapping

## User Journey & Role-Based Navigation

### Complete User Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        Landing Page                              │
│              "Welcome to Gubernator Maritime Platform"           │
│                                                                  │
│        [Get Started] [Learn More] [Sign In]                     │
└──────────────────────┬──────────────────────────────────────────┘
                       │
        ┌──────────────┴──────────────┐
        │                             │
        ▼                             ▼
   [Sign In]                    [Get Started]
   /login                       /role-selection
        │                             │
        │                    ┌────────┴────────┐
        │                    │                 │
        │          ┌─────────▼────────┐   ┌───▼─────────────┐
        │          │ Role Selection   │   │ Register        │
        │          │                  │   │ (Role chosen)   │
        │          │ ┌──────────────┐ │   │                 │
        │          │ │    Admin     │ │   │ Name:           │
        │          │ │  (Global)    │ │   │ Email:          │
        │          │ └──────────────┘ │   │ Password:       │
        │          │                  │   │ Role: [Selected]│
        │          │ ┌──────────────┐ │   │ [Create Acc]    │
        │          │ │ Fleet Manager│ │   └───┬────────────┘
        │          │ │ (Fleet-level)│ │       │
        │          │ └──────────────┘ │       │
        │          │                  │       │
        │          │ ┌──────────────┐ │       │
        │          │ │  Captain     │ │       │
        │          │ │(Vessel-level)│ │       │
        │          │ └──────────────┘ │       │
        │          └──────────┬───────┘       │
        │                     │               │
        └──────────┬──────────┴───────────────┘
                   │
                   ▼
        ┌──────────────────────┐
        │  Authenticate User   │
        │  (Email + Password)  │
        └──────────┬───────────┘
                   │
        ┌──────────▼───────────┐
        │  Validate Role &     │
        │  Load Permissions    │
        └──────────┬───────────┘
                   │
        ┌──────────▼────────────────────────┐
        │  Smart Dashboard Redirect         │
        │  (/dashboard → role-specific)     │
        └────┬─────────────┬────────────┬───┘
             │             │            │
    ┌────────▼──────┐  ┌───▼────────┐  ┌──▼──────────────┐
    │ ADMIN         │  │ FLEET MGR  │  │ CAPTAIN         │
    │ /admin/dash   │  │ /fleet/dash│  │ /captain/dash   │
    └───────────────┘  └────────────┘  └─────────────────┘
```

---

## Admin Role - System Administrator

### Login & Dashboard Entry

```
┌─────────────────────────────────────────────────────────┐
│            ADMIN DASHBOARD - System Overview              │
├─────────────────────────────────────────────────────────┤
│                                                           │
│  📊 ADMIN STATISTICS                                     │
│  ┌──────────────────────────────────────────────────┐   │
│  │ Total Users    │ Active Fleets │ Active Vessels  │   │
│  │     150        │      10       │      45         │   │
│  └──────────────────────────────────────────────────┘   │
│  │ System Alerts  │ Worker Load   │ Queue Depth     │   │
│  │       5        │    65%        │      23         │   │
│  └──────────────────────────────────────────────────┘   │
│                                                           │
│  🎛️ QUICK ACTIONS                                        │
│  ┌────────────────┬──────────────┬─────────────────┐   │
│  │ User           │ System       │ Worker &        │   │
│  │ Management     │ Settings     │ Queue Mon.      │   │
│  │ [→]            │ [→]          │ [→]             │   │
│  └────────────────┴──────────────┴─────────────────┘   │
│  ┌────────────────┬──────────────┐                      │
│  │ Fleet          │ Audit        │                      │
│  │ Analytics      │ Logs         │                      │
│  │ [→]            │ [→]          │                      │
│  └────────────────┴──────────────┘                      │
│                                                           │
└─────────────────────────────────────────────────────────┘
```

### Admin Navigation Sidebar

```
┌──────────────────┐
│   GUBERNATOR     │
├──────────────────┤
│ 🏠 Admin         │
│    Dashboard     │
├──────────────────┤
│ 👥 User          │
│    Management    │
├──────────────────┤
│ ⚙️  System        │
│    Monitor       │
├──────────────────┤
│ 📊 Fleet         │
│    Analytics     │
├──────────────────┤
│ 📋 Audit         │
│    Logs          │
├──────────────────┤
│ ⚙️  Settings      │
├──────────────────┤
│                  │
│ ▲ Admin          │
│   Global Scope   │
└──────────────────┘
```

### Admin Accessible Routes

| Route | Permission | Purpose |
|-------|-----------|---------|
| `/admin/dashboard` | N/A | System statistics & overview |
| `/admin/users` | `create_users` | User account management |
| `/admin/system` | `monitor_workers_and_agents` | Worker & queue monitoring |
| `/admin/analytics` | `access_all_dashboards` | Global fleet analytics |
| `/admin/logs` | `access_logs_and_audit_trails` | Audit trail viewing |
| `/admin/settings` | `configure_system_settings` | System configuration |

---

## Fleet Manager Role - Fleet Operations

### Login & Dashboard Entry

```
┌──────────────────────────────────────────────────────┐
│         FLEET DASHBOARD - Fleet Operations             │
├──────────────────────────────────────────────────────┤
│                                                       │
│  🚢 FLEET STATISTICS                                  │
│  ┌────────────────────────────────────────────────┐  │
│  │ Total Vessels   │ In Transit  │ Routes Optimized│  │
│  │      15        │     12      │       8         │  │
│  └────────────────────────────────────────────────┘  │
│  │ Fuel Savings   │ Carbon Red. │ Pending Alerts  │  │
│  │    12.5%       │   18.3%     │       2         │  │
│  └────────────────────────────────────────────────┘  │
│                                                       │
│  📍 QUICK ACTIONS                                     │
│  ┌──────────────┬──────────────┬─────────────────┐   │
│  │ Vessel       │ Route        │ Analytics &     │   │
│  │ Tracking     │ Optimization │ Carbon Reports  │   │
│  │ [→]          │ [→]          │ [→]             │   │
│  └──────────────┴──────────────┴─────────────────┘   │
│  ┌──────────────┬──────────────┐                      │
│  │ Decisions    │ Alerts &     │                      │
│  │ Support      │ Risks        │                      │
│  │ [→]          │ [→]          │                      │
│  └──────────────┴──────────────┘                      │
│                                                       │
│  🌐 INTELLIGENCE                                      │
│  • Weather Data     • Traffic Density • News Events   │
│                                                       │
└──────────────────────────────────────────────────────┘
```

### Fleet Manager Navigation Sidebar

```
┌──────────────────┐
│   GUBERNATOR     │
├──────────────────┤
│ 🏠 Fleet         │
│    Dashboard     │
├──────────────────┤
│ 🚢 Vessel        │
│    Tracking      │
├──────────────────┤
│ 🧭 Route         │
│    Optimization  │
├──────────────────┤
│ 📊 Analytics     │
├──────────────────┤
│ 🌱 Carbon &      │
│    ESG           │
├──────────────────┤
│ ⚠️  Alerts &      │
│    Risks         │
├──────────────────┤
│                  │
│ ▲ Fleet Manager  │
│   Fleet-level    │
└──────────────────┘
```

### Fleet Manager Accessible Routes

| Route | Permission | Purpose |
|-------|-----------|---------|
| `/fleet/dashboard` | N/A | Fleet statistics & overview |
| `/fleet/vessels` | `view_all_vessels_in_fleet` | Real-time vessel tracking |
| `/fleet/routes` | `run_route_optimization` | Route optimization & comparison |
| `/fleet/analytics` | `access_carbon_dashboard` | Carbon & ESG analytics |
| `/fleet/sustainability` | `access_esg_reports` | ESG reporting |
| `/fleet/alerts` | N/A | Risk and alert management |

---

## Captain Role - Vessel Operations

### Login & Dashboard Entry

```
┌───────────────────────────────────────────────────────┐
│       NAVIGATION CENTER - Vessel Operations            │
├───────────────────────────────────────────────────────┤
│                                                        │
│  🚢 MV GUBERNATOR (IMO: 1234567)  [Status: In Transit]│
│                                                        │
│  NAVIGATION STATS                                      │
│  ┌──────────────┬──────────────┬────────────────────┐ │
│  │ Location     │ Speed        │ Heading            │ │
│  │ 40.7128°N    │ 18.5 kts     │ 245°               │ │
│  │ 74.0060°W    │              │                    │ │
│  └──────────────┴──────────────┴────────────────────┘ │
│  │ ETA                                                │ │
│  │ 2024-01-15 14:30                                  │ │
│  └────────────────────────────────────────────────────┘ │
│                                                        │
│  📍 ROUTE PROGRESS: [═══════════════════   ] 45%      │
│                                                        │
│  ⚠️  ACTIVE ALERTS (1)                                │
│  ┌─────────────────────────────────────────────────┐ │
│  │ 🌪️  Weather Alert: Storm approaching northeast   │ │
│  └─────────────────────────────────────────────────┘ │
│                                                        │
│  VESSEL SYSTEMS                                        │
│  ┌──────────────┬──────────────┬────────────────────┐ │
│  │ Fuel: 75%    │ Engine: ✓    │ GPS: ✓ Lock       │ │
│  └──────────────┴──────────────┴────────────────────┘ │
│                                                        │
│  🎯 QUICK ACTIONS                                     │
│  ┌────────────────┬──────────────┬──────────────────┐ │
│  │ Request Route  │ Voice Cmd    │ Query System     │ │
│  │ Adjustment     │              │                  │ │
│  │ [→]            │ [→]          │ [→]              │ │
│  └────────────────┴──────────────┴──────────────────┘ │
│                                                        │
└───────────────────────────────────────────────────────┘
```

### Captain Navigation Sidebar

```
┌──────────────────┐
│   GUBERNATOR     │
├──────────────────┤
│ 🧭 Navigation    │
│    Center        │
├──────────────────┤
│ 📍 Route         │
│    Details       │
├──────────────────┤
│ 🌦️  Weather &    │
│    Traffic       │
├──────────────────┤
│ ⚠️  Alerts        │
├──────────────────┤
│ 🚢 Vessel        │
│    Status        │
├──────────────────┤
│                  │
│ ▲ Captain        │
│   Vessel-level   │
└──────────────────┘
```

### Captain Accessible Routes

| Route | Permission | Purpose |
|-------|-----------|---------|
| `/captain/dashboard` | N/A | Navigation center & status |
| `/captain/route` | `view_current_route` | Detailed route information |
| `/captain/conditions` | `view_local_weather_conditions` | Real-time weather & traffic |
| `/captain/alerts` | N/A | Active alerts & notifications |
| `/captain/vessel` | `view_assigned_vessel_only` | Vessel systems & status |

---

## Role Badge & Navigation Header

```
┌────────────────────────────────────────────────────────────────┐
│ 🏛️ GUBERNATOR      [🔍 Global Search...]    [Admin ▼] [👤] [🚪]│
└────────────────────────────────────────────────────────────────┘
                          ↑
                     Role Badge showing:
                     - Label: "Admin" / "Fleet Manager" / "Captain"
                     - Scope: "Global" / "Fleet-level" / "Vessel-level"
                     - Color-coded by role
```

---

## Permission-Based UI Rendering

### Example 1: Route Optimization Feature

```
FLEET MANAGER VIEW:
┌──────────────────────────────┐
│ 🧭 Route Optimization        │
│ Run optimization algorithms  │
│ Compare alternative routes   │
│ [Optimize Routes] Button     │
└──────────────────────────────┘

ADMIN VIEW (Access but limited):
┌──────────────────────────────┐
│ 🧭 Route Optimization        │
│ (View fleet results only)    │
│ [View Routes] Button         │
└──────────────────────────────┘

CAPTAIN VIEW:
[Hidden/No Access - 403 Page if accessed directly]
```

### Example 2: User Management

```
ADMIN VIEW:
┌────────────────────────────────┐
│ 👥 User Management             │
│ ┌──────────────────────────┐   │
│ │ Create User   [+]        │   │
│ │ Assign Roles  [Edit]     │   │
│ │ Delete User   [Delete]   │   │
│ └──────────────────────────┘   │
└────────────────────────────────┘

FLEET MANAGER VIEW:
[Feature Completely Hidden]

CAPTAIN VIEW:
[Feature Completely Hidden]
```

---

## Login Flow - Visual Steps

### Step 1: Credential Entry
```
┌──────────────────────────────┐
│  Sign In to Gubernator        │
├──────────────────────────────┤
│                              │
│ Email: [________________]    │
│ Password: [_______________] │
│                              │
│ [Sign In]  [Or Google Login] │
│                              │
│ No account? [Sign up]        │
└──────────────────────────────┘
```

### Step 2: Role Selection (First Time)
```
┌──────────────────────────────────────────┐
│   Choose Your Role                        │
├──────────────────────────────────────────┤
│                                           │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐  │
│ │  🏛️      │ │  🚢      │ │  ⚓      │  │
│ │ Admin    │ │ Fleet    │ │ Captain  │  │
│ │          │ │ Manager  │ │          │  │
│ │ Platform │ │ Fleet    │ │ Navigate │  │
│ │ owner    │ │ operator │ │ vessel   │  │
│ │ Global   │ │ Fleet-   │ │ Vessel-  │  │
│ │          │ │ level    │ │ level    │  │
│ └──────────┘ └──────────┘ └──────────┘  │
│                                           │
│ Already have account? [Sign In]          │
└──────────────────────────────────────────┘
```

### Step 3: Smart Redirect to Dashboard
```
Authentication
      ↓
Validate Role & Permissions
      ↓
      ├→ role = "Admin" → /admin/dashboard
      ├→ role = "FleetManager" → /fleet/dashboard
      └→ role = "Captain" → /captain/dashboard
```

---

## Access Denied Scenarios

### Unauthorized (403) Page

```
┌────────────────────────────────────────┐
│                                         │
│           🔒 Access Denied              │
│                                         │
│  You don't have permission to access    │
│  this resource.                         │
│                                         │
│  Your role: Fleet Manager               │
│  Required: Admin Only                   │
│                                         │
│  ┌────────────────────────────────────┐│
│  │ [Return to Dashboard]              ││
│  │ [View Profile]                     ││
│  └────────────────────────────────────┘│
│                                         │
│  Contact your administrator if you      │
│  believe this is a mistake.             │
│                                         │
│  Error Code: 403 Forbidden              │
└────────────────────────────────────────┘
```

### Expired Session

```
Attempt to access /admin/dashboard
      ↓
Check token in localStorage
      ↓
Token missing/expired
      ↓
Redirect to /login
      ↓
Display login form
```

---

## Permission Gate Examples in UI

### Admin Only Content
```tsx
<PermissionGate permission="configure_system_settings">
  <SystemSettingsPanel />
</PermissionGate>
// Renders: Yes (if Admin)
// Renders: No (if Fleet Manager or Captain)
```

### Fleet Manager Only
```tsx
<PermissionGate permission="run_route_optimization">
  <RouteOptimizer />
</PermissionGate>
// Renders: Yes (if Fleet Manager)
// Renders: No (if Admin or Captain)
```

### Multiple Permissions
```tsx
<PermissionGate 
  permission={["view_all_vessels", "access_all_vessel_data"]}
  requireAll={true}
>
  <AllVesselsView />
</PermissionGate>
// Renders: Yes (if both permissions exist)
// Renders: No (if missing any)
```

---

## Summary: Role-Based UI Mapping

| Feature | Admin | Fleet Manager | Captain |
|---------|-------|---------------|---------|
| **Dashboard** | System Overview | Fleet Overview | Navigation Center |
| **User Mgmt** | ✅ Full Control | ❌ None | ❌ None |
| **Fleet View** | ✅ All Fleets | ✅ Own Fleet | ❌ None |
| **Route Opt** | ✅ View/Override | ✅ Run/Compare | ❌ Follow Only |
| **Analytics** | ✅ All Systems | ✅ Fleet Only | ❌ None |
| **Settings** | ✅ All Settings | ❌ None | ❌ None |
| **Vessel Status** | ✅ All Vessels | ✅ All Fleet Vessels | ✅ Own Vessel |
| **Weather** | ✅ Global View | ✅ Fleet Area | ✅ Local Only |
| **Alerts** | ✅ System Alerts | ✅ Fleet Alerts | ✅ Vessel Alerts |

This comprehensive UI/UX mapping ensures that each role:
- ✅ Sees only relevant features
- ✅ Can perform role-specific actions
- ✅ Has clear scope boundaries
- ✅ Gets appropriate dashboards
- ✅ Receives role-specific navigation

# Frontend RBAC Architecture - Visual Guide

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                      GUBERNATOR FRONTEND                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              App.tsx (Root Component)                    │   │
│  │  - AuthProvider wrapper                                 │   │
│  │  - BrowserRouter setup                                  │   │
│  │  - Protected routes configuration                       │   │
│  └────────────────────┬─────────────────────────────────────┘   │
│                       │                                          │
│  ┌────────────────────▼─────────────────────────────────────┐   │
│  │         AuthContext (Context + Hooks)                   │   │
│  ├─────────────────────────────────────────────────────────┤   │
│  │ ├─ useAuth()                                            │   │
│  │ ├─ login(email, password)                               │   │
│  │ ├─ signup(name, email, password, role)                  │   │
│  │ ├─ logout()                                             │   │
│  │ ├─ hasPermission(permission)                            │   │
│  │ └─ hasAnyPermission(permissions[])                      │   │
│  └──────────────────┬─────────────────────────────────────┘    │
│                     │                                           │
│  ┌──────────────────┴───────────────────────────────────────┐   │
│  │            Route Protection Layer                        │   │
│  ├──────────────────────────────────────────────────────────┤   │
│  │ ├─ ProtectedRoute (HOC)                                 │   │
│  │ ├─ PermissionGate (Component)                           │   │
│  │ ├─ RoleGate (Component)                                 │   │
│  │ ├─ useHasPermission (Hook)                              │   │
│  │ ├─ useHasRole (Hook)                                    │   │
│  │ └─ useHasAnyPermission (Hook)                           │   │
│  └──────────────────┬───────────────────────────────────────┘   │
│                     │                                           │
│  ┌──────────────────┴───────────────────────────────────────┐   │
│  │              Layout Components                          │   │
│  ├──────────────────────────────────────────────────────────┤   │
│  │ ├─ AppLayout                                            │   │
│  │ │  └─ RoleBasedSidebar (Dynamic nav per role)          │   │
│  │ ├─ AppNav (Top navigation with role badge)             │   │
│  │ └─ RoleBasedSidebar (Icon utils for display)           │   │
│  └────────────────────┬─────────────────────────────────────┘   │
│                       │                                          │
│  ┌────────────────────▼─────────────────────────────────────┐   │
│  │            Role-Specific Pages                          │   │
│  ├─────────────────────────────────────────────────────────┤   │
│  │ ├─ AdminDashboard (/admin/dashboard)                   │   │
│  │ ├─ FleetManagerDashboard (/fleet/dashboard)            │   │
│  │ ├─ CaptainDashboard (/captain/dashboard)               │   │
│  │ ├─ RoleSelection (/role-selection)                     │   │
│  │ ├─ Unauthorized (/unauthorized - 403)                  │   │
│  │ └─ Others (existing pages)                             │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │
            ┌─────────────────▼─────────────────┐
            │      Backend APIs (Protected)     │
            ├──────────────────────────────────┤
            │ /auth/signup (with role)         │
            │ /auth/login (returns role)       │
            │ /admin/* (Admin only)            │
            │ /fleet/* (Fleet Manager only)    │
            │ /captain/* (Captain only)        │
            └──────────────────────────────────┘
```

---

## Authentication Flow Sequence Diagram

```
User                Frontend              Auth Context         Backend
 │                     │                      │                  │
 │── Click Register ──→ │                      │                  │
 │                     │                      │                  │
 │← Show Role Sel ─────│                      │                  │
 │                     │                      │                  │
 │── Select Role ─────→│                      │                  │
 │                     │                      │                  │
 │← Show Reg Form ─────│                      │                  │
 │                     │                      │                  │
 │── Fill Form+Role ──→│ → signup() ───────→ │                  │
 │                     │                      │── POST /auth/signup
 │                     │                      │    {role: "Admin"}
 │                     │                      │                  │
 │                     │← Response ────────────────────────────←│
 │                     │    {token, user}                       │
 │                     │                      │                  │
 │                     │  → Store in Context  │                  │
 │                     │  → localStorage      │                  │
 │                     │                      │                  │
 │← Redirect Dashboard─│                      │                  │
 │                     │← Switch(role)        │                  │
 │                     │    Admin→/admin/dash │                  │
 │                     │                      │                  │
 │── View Admin Dash ──→ ProtectedRoute ──→  │                  │
 │                     │ Check: Auth? Role?   │                  │
 │                     │ ✓ Allowed            │                  │
 │                     │                      │                  │
 │← Display Dashboard ─│                      │                  │
 │                     │                      │                  │
 │── Request Data ────→│ → API Call ─────────────→ GET /admin/stats
 │                     │  {Authorization: token}         │        │
 │                     │                      │← Response ──────→│
 │                     │← Display Stats ──────│                  │
 │                     │                      │                  │
 │── Logout ──────────→│ → logout() ──────→  │                  │
 │                     │  Clear localStorage  │                  │
 │                     │  Clear context       │                  │
 │← Redirect Login ────│                      │                  │
```

---

## Role-Based Access Control Matrix

```
Feature/Endpoint      │  Admin  │ Fleet Mgr │ Captain
──────────────────────┼─────────┼──────────┼─────────
User Management       │  ✅ Full│  ❌ None │ ❌ None
System Config         │  ✅ Full│  ❌ None │ ❌ None
System Monitoring     │  ✅ Full│  ❌ None │ ❌ None
Audit Logs            │  ✅ Full│  ❌ None │ ❌ None
──────────────────────┼─────────┼──────────┼─────────
Fleet Statistics      │  ✅ View│  ✅ View │ ❌ None
Vessel Tracking       │  ✅ View│  ✅ View │ ✅ Own
Route Optimization    │  ✅ Override│ ✅ Full│ ❌ None
Route Following       │  ✅ View│  ✅ View │ ✅ Follow
──────────────────────┼─────────┼──────────┼─────────
Carbon Dashboard      │  ✅ View│  ✅ View │ ❌ None
ESG Reports          │  ✅ View│  ✅ View │ ❌ None
Weather Data         │  ✅ Global│ ✅ Fleet│ ✅ Local
Traffic Density      │  ✅ Global│ ✅ Fleet│ ✅ Local
──────────────────────┼─────────┼──────────┼─────────
Alerts & Notifications│  ✅ All │ ✅ Fleet │ ✅ Vessel
Voice Commands       │  ❌ None│  ❌ None │ ✅ Yes
Route Adjustments    │  ❌ None│  ❌ None │ ✅ Request
```

---

## Data Flow - Permission Check Example

```
Component wants to check permission
              │
              ▼
    ┌─────────────────────┐
    │ useAuth() Hook      │
    └──────────┬──────────┘
               │
               ▼ Returns
    ┌─────────────────────┐
    │ user: {            │
    │   id, email, name  │
    │   role: "Admin"    │
    │   permissions: {   │
    │     user_mgmt: [...],
    │     fleet: [...],  │
    │     routing: [...]  │
    │   }                │
    │ }                  │
    └──────────┬──────────┘
               │
               ▼
    ┌─────────────────────┐
    │ hasPermission(perm) │
    │ loops through perms │
    │ checks if exists    │
    └──────────┬──────────┘
               │
    ┌──────────┴──────────┐
    │                     │
    ▼ Yes/No             ▼ 
Render Feature     Hide Feature
```

---

## Component Hierarchy

```
App
├── AuthProvider (Context Wrapper)
├── QueryClientProvider
├── TooltipProvider
└── BrowserRouter
    └── Routes
        ├── Public Routes
        │   ├── / (Landing)
        │   ├── /login (Login)
        │   ├── /register (Register)
        │   └── /role-selection (Role Selection)
        │
        ├── Protected Routes
        │   ├── /dashboard (Smart Redirect)
        │   ├── /admin/* (Admin Only)
        │   │   ├── AppLayout
        │   │   │   ├── RoleBasedSidebar (Admin Nav)
        │   │   │   ├── AppNav
        │   │   │   └── AdminDashboard
        │   │   └── Other Admin Routes...
        │   │
        │   ├── /fleet/* (Fleet Manager Only)
        │   │   ├── AppLayout
        │   │   │   ├── RoleBasedSidebar (Fleet Nav)
        │   │   │   ├── AppNav
        │   │   │   └── FleetManagerDashboard
        │   │   └── Other Fleet Routes...
        │   │
        │   ├── /captain/* (Captain Only)
        │   │   ├── AppLayout
        │   │   │   ├── RoleBasedSidebar (Captain Nav)
        │   │   │   ├── AppNav
        │   │   │   └── CaptainDashboard
        │   │   └── Other Captain Routes...
        │   │
        │   └── Legacy Routes (Protected)
        │       ├── /profile
        │       ├── /cii
        │       └── etc...
        │
        ├── Error Routes
        │   ├── /unauthorized (403 Page)
        │   └── * (404 Page)
```

---

## State Management Flow

```
┌─────────────────────────────────────────┐
│         localStorage                     │
│  ┌──────────────────────────────────┐   │
│  │ token: "jwt_token_here"          │   │
│  │ user_id: "user_123"              │   │
│  │ user_email: "user@example.com"   │   │
│  │ user_name: "John Doe"            │   │
│  │ user_role: "Admin"               │   │
│  └──────────────────────────────────┘   │
└─────────────────┬───────────────────────┘
                  │
                  ▼
         ┌────────────────────────┐
         │  AuthContext           │
         │  (Global State)        │
         ├────────────────────────┤
         │ user: UserProfile      │
         │ isAuthenticated: bool  │
         │ isLoading: bool        │
         │ error: string | null   │
         └────────────┬───────────┘
                      │
        ┌─────────────┼─────────────┐
        │             │             │
        ▼             ▼             ▼
    useAuth()   ProtectedRoute  useHasPermission()
    (Hook)      (Component)     (Hook)
       │             │             │
       └─────────────┴─────────────┘
                     │
                     ▼
          Render Component or Gate
```

---

## Permission Checking Hierarchy

```
User Request
    │
    ▼
┌─────────────────────────┐
│ Is Token Valid?         │ ← Check localStorage
└────────┬────────────────┘
         │
    Yes  │  No
        │
    ┌───┴────┐
    │        │
    ▼        ▼
  Next   Redirect
  Check  to /login
    │
    ▼
┌──────────────────────────┐
│ Does Role Match?         │ ← Check user.role
└────────┬─────────────────┘
         │
    Yes  │  No
        │
    ┌───┴────┐
    │        │
    ▼        ▼
  Next   Redirect
  Check  to /unauthorized
    │
    ▼
┌──────────────────────────┐
│ Has Permission?          │ ← Check user.permissions
└────────┬─────────────────┘
         │
    Yes  │  No
        │
    ┌───┴────┐
    │        │
    ▼        ▼
 Allow    Redirect
 Access   to /unauthorized
    │
    ▼
┌──────────────────────────┐
│ Render Component         │
│ with User Context        │
└──────────────────────────┘
```

---

## Data Structure Deep Dive

### User Profile Object
```typescript
UserProfile {
  id: "user_123"
  email: "admin@example.com"
  full_name: "John Smith"
  role: "Admin"
  permissions: {
    user_management: ["create_users", "delete_users", ...],
    fleet_access: ["view_all_vessels", ...],
    routing_control: ["run_route_optimization", ...],
    analytics: ["access_all_dashboards", ...],
    system_control: ["configure_system_settings", ...]
  }
  fleet_id: null (Admin has none)
  vessel_id: null (Admin has none)
  created_at: "2024-01-15T10:30:00Z"
}
```

### Role Configuration Object
```typescript
RoleConfig {
  role: "Admin"
  label: "Administrator"
  description: "System administrator with complete control..."
  icon: "Shield"
  permissions: { ... }
  defaultDashboard: "/admin/dashboard"
  scope: "global"
  navItems: [
    { label: "Admin Dashboard", to: "/admin/dashboard", icon: "LayoutDashboard" },
    { label: "User Management", to: "/admin/users", icon: "Users" },
    ...
  ]
}
```

### Auth Context Type
```typescript
AuthContextType {
  user: UserProfile | null
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null
  login: (email, password) => Promise<void>
  signup: (name, email, password, role) => Promise<void>
  logout: () => void
  setRole: (role) => void
  hasPermission: (permission) => boolean
  hasAnyPermission: (permissions) => boolean
}
```

---

## File Size & Complexity Reference

| File | Lines | Purpose | Complexity |
|------|-------|---------|-----------|
| AuthContext.tsx | 200+ | Auth management | Medium |
| roleConfig.ts | 150+ | Config & helpers | Low |
| ProtectedRoute.tsx | 180+ | Access control | Medium |
| RoleBasedSidebar.tsx | 100+ | Navigation | Low |
| AdminDashboard.tsx | 180+ | Admin UI | Medium |
| FleetManagerDashboard.tsx | 200+ | Fleet UI | Medium |
| CaptainDashboard.tsx | 220+ | Captain UI | Medium |
| App.tsx | 250+ | Routing | Medium |
| Total Frontend Code | 1,500+ | Complete RBAC | Medium |
| Documentation | 1,500+ | Guides & Ref | Low |

---

## Integration Points with Backend

```
Frontend                    API Calls              Backend
┌─────────────────┐                          ┌──────────────┐
│ Login Component │─────────────────────────→│ /auth/login  │
└─────────────────┘  POST username, password └──────────────┘
                               ←───────────────
                        {token, user, role}

┌─────────────────┐                          ┌──────────────┐
│ Register        │─────────────────────────→│ /auth/signup │
│ Component       │  POST email, pwd, role   │  (UPDATED)   │
└─────────────────┘                          └──────────────┘
                               ←───────────────
                        {token, user, role}

┌─────────────────┐                          ┌──────────────┐
│ Admin           │─────────────────────────→│ /admin/stats │
│ Dashboard       │  GET + Bearer token      │ (NEW)        │
└─────────────────┘                          └──────────────┘
                               ←───────────────
                        {stats: {...}}

┌─────────────────┐                          ┌──────────────┐
│ Fleet Manager   │─────────────────────────→│ /fleet/stats │
│ Dashboard       │  GET + Bearer token      │ (NEW)        │
└─────────────────┘                          └──────────────┘
                               ←───────────────
                        {stats: {...}}

┌─────────────────┐                          ┌──────────────┐
│ Captain         │─────────────────────────→│ /captain/    │
│ Dashboard       │  GET + Bearer token      │ vessel-status│
└─────────────────┘                          └──────────────┘
                               ←───────────────
                        {vessel_status: {...}}
```

---

## Performance Optimization Areas

```
Component Render Path
    │
    ▼
┌──────────────────────┐
│ useAuth() Hook       │ ← Memoized in context
│ (Check permissions)  │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ ProtectedRoute       │ ← Fast path check
│ (Role + Permission)  │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│ Render Component     │ ← Only if allowed
│ with Data            │
└──────────────────────┘
```

---

## Error Handling Flow

```
API Call Made
    │
    ├─ Success (200) → Update State
    │                    Display Content
    │
    ├─ Unauthorized (401) → Redirect /login
    │                         Clear Auth
    │
    ├─ Forbidden (403) → Redirect /unauthorized
    │                     Show Access Denied
    │
    ├─ Server Error (500) → Show Error Message
    │                        Log to Console
    │
    └─ Network Error → Retry Logic
                        Show Connection Error
```

---

This architecture provides:
- ✅ Secure authentication
- ✅ Fine-grained access control
- ✅ Role-specific UX
- ✅ Type safety
- ✅ Maintainability
- ✅ Scalability
- ✅ Performance
- ✅ Developer experience

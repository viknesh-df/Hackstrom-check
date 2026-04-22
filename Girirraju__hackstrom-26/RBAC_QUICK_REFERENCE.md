# RBAC Quick Reference

## Role Summary

| Role | Access Level | Use Case | Key Permissions |
|------|---|---|---|
| **Admin** | System-wide | Platform owner, System administrator | Full access to all features |
| **Fleet Manager** | Fleet-level | Shipping company operator, Logistics manager | Fleet optimization, route management, analytics |
| **Captain** | Vessel-level | Ship captain, Navigation officer | Vessel operations, route following, alerts |

## Permission Matrix

### User Management
| Permission | Admin | Fleet Manager | Captain |
|---|:---:|:---:|:---:|
| user_create | ✅ | ❌ | ❌ |
| user_delete | ✅ | ❌ | ❌ |
| user_assign_roles | ✅ | ❌ | ❌ |
| user_update_profiles | ✅ | ❌ | ❌ |

### Fleet Access
| Permission | Admin | Fleet Manager | Captain |
|---|:---:|:---:|:---:|
| fleet_view_all_vessels | ✅ | ❌ | ❌ |
| fleet_view_own_vessels | ✅ | ✅ | ❌ |
| fleet_view_all_routes | ✅ | ❌ | ❌ |
| fleet_access_all_vessel_data | ✅ | ❌ | ❌ |
| fleet_track_vessel_locations | ✅ | ✅ | ❌ |
| fleet_monitor_fleet_status | ✅ | ✅ | ❌ |
| fleet_view_assigned_vessel_only | ❌ | ❌ | ✅ |

### Routing Control
| Permission | Admin | Fleet Manager | Captain |
|---|:---:|:---:|:---:|
| routing_run_optimization | ✅ | ✅ | ❌ |
| routing_override_recommendations | ✅ | ❌ | ❌ |
| routing_access_all_route_comparisons | ✅ | ❌ | ❌ |
| routing_compare_alternative_routes | ✅ | ✅ | ❌ |
| routing_select_preferred_route | ✅ | ✅ | ❌ |
| routing_view_recommendations | ✅ | ✅ | ✅ |
| routing_request_adjustments | ✅ | ✅ | ✅ |

### Analytics & Dashboards
| Permission | Admin | Fleet Manager | Captain |
|---|:---:|:---:|:---:|
| analytics_access_all_dashboards | ✅ | ❌ | ❌ |
| analytics_view_carbon_reports | ✅ | ✅ | ❌ |
| analytics_view_esg_reports | ✅ | ✅ | ❌ |
| analytics_view_system_wide_metrics | ✅ | ❌ | ❌ |
| analytics_access_carbon_dashboard | ✅ | ✅ | ❌ |
| analytics_monitor_delay_probabilities | ✅ | ✅ | ❌ |
| analytics_analyze_risk_factors | ✅ | ✅ | ❌ |

### System Control
| Permission | Admin | Fleet Manager | Captain |
|---|:---:|:---:|:---:|
| system_configure_settings | ✅ | ❌ | ❌ |
| system_monitor_workers | ✅ | ❌ | ❌ |
| system_monitor_redis | ✅ | ❌ | ❌ |
| system_monitor_queue_status | ✅ | ❌ | ❌ |
| system_access_logs | ✅ | ❌ | ❌ |
| system_access_audit_trails | ✅ | ❌ | ❌ |

### Decision Support
| Permission | Admin | Fleet Manager | Captain |
|---|:---:|:---:|:---:|
| decision_view_ai_recommendations | ✅ | ✅ | ❌ |
| decision_apply_speed_adjustments | ✅ | ✅ | ❌ |
| decision_approve_rerouting | ✅ | ✅ | ❌ |

### Navigation Support
| Permission | Admin | Fleet Manager | Captain |
|---|:---:|:---:|:---:|
| navigation_view_current_route | ✅ | ✅ | ✅ |
| navigation_view_waypoints | ✅ | ✅ | ✅ |
| navigation_receive_weather_alerts | ✅ | ✅ | ✅ |
| navigation_receive_risk_notifications | ✅ | ✅ | ✅ |
| navigation_follow_optimized_route | ✅ | ✅ | ✅ |
| navigation_use_voice_commands | ✅ | ✅ | ✅ |

### Intelligence Access
| Permission | Admin | Fleet Manager | Captain |
|---|:---:|:---:|:---:|
| intelligence_view_weather | ✅ | ✅ | ❌ |
| intelligence_view_traffic | ✅ | ✅ | ❌ |
| intelligence_view_news_events | ✅ | ✅ | ❌ |
| intelligence_view_local_weather | ✅ | ✅ | ✅ |
| intelligence_view_nearby_traffic | ✅ | ✅ | ✅ |
| intelligence_view_alerts | ✅ | ✅ | ✅ |

## Role Scope & Access Level

### Admin
- **Scope**: Global (entire system)
- **Access**: Full access to all modules
- **Restrictions**: None
- **Key Features**:
  - User management and role assignment
  - System configuration and monitoring
  - Access to all dashboards and reports
  - Override capabilities
  - Audit trail and logs

### Fleet Manager
- **Scope**: Fleet-level (multiple vessels)
- **Access**: Fleet-specific operations
- **Restrictions**:
  - Cannot manage system users
  - Cannot modify system configuration
  - Cannot access system-level logs
  - Cannot access other fleets' data
- **Key Features**:
  - Monitor fleet status
  - Run route optimization
  - Compare alternative routes
  - View carbon and ESG reports
  - Analyze risk and delay probabilities
  - Approve rerouting strategies

### Captain
- **Scope**: Vessel-level (single assigned vessel)
- **Access**: Assigned vessel operations only
- **Restrictions**:
  - Cannot access other vessels
  - Cannot run fleet-level analytics
  - Cannot modify routes globally
  - Cannot access carbon or ESG dashboards
- **Key Features**:
  - View assigned vessel information
  - Follow optimized routes
  - Receive weather and risk alerts
  - View nearby traffic
  - Request route adjustments
  - Use voice commands

## Common Use Cases

### 1. Creating New Users

**Admin creating Fleet Manager**:
```
POST /api/v1/rbac/users
{
  "email": "manager@shipping.com",
  "full_name": "John Manager",
  "password": "secure_password",
  "role": "fleet_manager",
  "fleet_id": 1
}
```

**Admin creating Captain**:
```
POST /api/v1/rbac/users
{
  "email": "captain@shipping.com",
  "full_name": "Captain Smith",
  "password": "secure_password",
  "role": "captain",
  "fleet_id": 1,
  "vessel_id": 5
}
```

### 2. Checking User Permissions

**Get current user role/permissions**:
```
GET /api/v1/rbac/me
```

**Check specific permission**:
```
POST /api/v1/rbac/check-permission
{
  "permission": "routing_run_optimization"
}
```

### 3. Updating User Role

**Admin promoting Captain to Fleet Manager**:
```
PUT /api/v1/rbac/users/5
{
  "role": "fleet_manager",
  "fleet_id": 2
}
```

## Permission Categories

### 1. User Management (Admin Only)
Controls user lifecycle management
- Create/delete users
- Assign roles
- Update profiles

### 2. Fleet Access
Controls visibility and access to fleet/vessel data
- Levels: All vessels (Admin), Fleet vessels (Fleet Manager), Assigned vessel (Captain)

### 3. Routing Control
Controls route optimization and management
- Levels: Full control (Admin), Fleet optimization (Fleet Manager), Follow route (Captain)

### 4. Analytics
Controls access to reports and dashboards
- Levels: System-wide (Admin), Fleet-level (Fleet Manager), Vessel alerts (Captain)

### 5. System Control (Admin Only)
Controls system monitoring and configuration
- Worker monitoring
- Redis/Queue monitoring
- Logs and audit trails
- System settings

### 6. Decision Support (Admin/Fleet Manager)
Controls advanced operational decisions
- View AI recommendations
- Apply speed adjustments
- Approve rerouting

### 7. Navigation Support (All Roles)
Supports vessel navigation operations
- Route information
- Alerts and notifications
- Navigation commands

### 8. Intelligence Access
Provides access to external intelligence
- Weather data
- Traffic information
- News and events
- Localized intelligence

## Security Guidelines

1. **Never expose permissions in client-side code**
   - Always validate permissions on the backend
   - Use `@require_permission` decorators on all routes

2. **Always validate role changes**
   - Only admins can assign roles
   - Log all role changes in audit trail

3. **Restrict fleet/vessel access**
   - Fleet Managers can only see their fleet
   - Captains can only see their assigned vessel

4. **Use appropriate HTTP status codes**
   - 401 for authentication failures
   - 403 for permission denied
   - 404 for resources not found

5. **Monitor permission usage**
   - Track which permissions are frequently denied
   - Alert on unusual permission requests

## Integration Checklist

- [ ] Update User model with role/fleet_id/vessel_id fields
- [ ] Run database migrations
- [ ] Import RBAC modules in routers
- [ ] Add `@require_role()` decorators to admin endpoints
- [ ] Add `@require_permission()` decorators to protected endpoints
- [ ] Update frontend to check user permissions before showing UI elements
- [ ] Add role-based logic to conditional endpoints
- [ ] Test all role-based access scenarios
- [ ] Document role requirements for each endpoint
- [ ] Set up audit logging for permission denials

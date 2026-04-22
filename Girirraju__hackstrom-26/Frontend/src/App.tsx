import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { RouteProvider } from "@/context/RouteContext";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import RoleSelection from "./pages/RoleSelection";
import Profile from "./pages/Profile";
import Dashboard from "./pages/Dashboard";
import AdminDashboard from "./pages/AdminDashboard";
import FleetManagerDashboard from "./pages/FleetManagerDashboard";
import CaptainDashboard from "./pages/CaptainDashboard";
import CIIDashboard from "./pages/CIIDashboard";
import EngineLog from "./pages/EngineLog";
import Charts from "./pages/Charts";
import TrafficDensity from "./pages/TrafficDensity";
import Unauthorized from "./pages/Unauthorized";
import NotFound from "./pages/NotFound";
import { AppLayout } from "@/components/layout/AppLayout";

const queryClient = new QueryClient();

// Smart dashboard router that redirects to role-specific dashboard
const RoleDashboardRedirect = () => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  switch (user.role) {
    case "Admin":
      return <AdminDashboard />;
    case "FleetManager":
      return <FleetManagerDashboard />;
    case "Captain":
      return <CaptainDashboard />;
    default:
      return <Dashboard />;
  }
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <RouteProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/role-selection" element={<RoleSelection />} />
              <Route path="/unauthorized" element={<Unauthorized />} />

              {/* Protected Routes */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <RoleDashboardRedirect />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />

              {/* Admin Routes */}
              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute requiredRole={["Admin"]}>
                    <AppLayout>
                      <AdminDashboard />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute requiredRole={["Admin"]} requiredPermissions={["create_users"]}>
                    <AppLayout>
                      <div className="p-8">Admin Users Management</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/system"
                element={
                  <ProtectedRoute requiredRole={["Admin"]} requiredPermissions={["monitor_workers_and_agents"]}>
                    <AppLayout>
                      <div className="p-8">System Monitoring</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/analytics"
                element={
                  <ProtectedRoute requiredRole={["Admin"]} requiredPermissions={["access_all_dashboards"]}>
                    <AppLayout>
                      <div className="p-8">Fleet Analytics</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/logs"
                element={
                  <ProtectedRoute requiredRole={["Admin"]} requiredPermissions={["access_logs_and_audit_trails"]}>
                    <AppLayout>
                      <div className="p-8">Audit Logs</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/settings"
                element={
                  <ProtectedRoute requiredRole={["Admin"]} requiredPermissions={["configure_system_settings"]}>
                    <AppLayout>
                      <div className="p-8">System Settings</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />

              {/* Fleet Manager Routes */}
              <Route
                path="/fleet/dashboard"
                element={
                  <ProtectedRoute requiredRole={["FleetManager"]}>
                    <AppLayout>
                      <FleetManagerDashboard />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/fleet/vessels"
                element={
                  <ProtectedRoute requiredRole={["FleetManager"]} requiredPermissions={["view_all_vessels_in_fleet"]}>
                    <AppLayout>
                      <div className="p-8">Vessel Tracking</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/fleet/routes"
                element={
                  <ProtectedRoute requiredRole={["FleetManager"]} requiredPermissions={["run_route_optimization"]}>
                    <AppLayout>
                      <div className="p-8">Route Optimization</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/fleet/sustainability"
                element={
                  <ProtectedRoute requiredRole={["FleetManager"]} requiredPermissions={["access_carbon_dashboard"]}>
                    <AppLayout>
                      <div className="p-8">Carbon & ESG Reports</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/fleet/alerts"
                element={
                  <ProtectedRoute requiredRole={["FleetManager"]}>
                    <AppLayout>
                      <div className="p-8">Alerts & Risks</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />

              {/* Captain Routes */}
              <Route
                path="/captain/dashboard"
                element={
                  <ProtectedRoute requiredRole={["Captain"]}>
                    <AppLayout>
                      <CaptainDashboard />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/captain/route"
                element={
                  <ProtectedRoute requiredRole={["Captain"]} requiredPermissions={["view_current_route"]}>
                    <AppLayout>
                      <div className="p-8">Route Details</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/captain/conditions"
                element={
                  <ProtectedRoute requiredRole={["Captain"]} requiredPermissions={["view_local_weather_conditions"]}>
                    <AppLayout>
                      <div className="p-8">Weather & Traffic</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/captain/alerts"
                element={
                  <ProtectedRoute requiredRole={["Captain"]}>
                    <AppLayout>
                      <div className="p-8">Vessel Alerts</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/captain/vessel"
                element={
                  <ProtectedRoute requiredRole={["Captain"]} requiredPermissions={["view_assigned_vessel_only"]}>
                    <AppLayout>
                      <div className="p-8">Vessel Status</div>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />

              {/* Legacy Routes */}
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <Profile />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/cii"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <CIIDashboard />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/engine-log"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <EngineLog />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/charts"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <Charts />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/traffic-density"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <TrafficDensity />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />

              {/* Catch-all */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </RouteProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

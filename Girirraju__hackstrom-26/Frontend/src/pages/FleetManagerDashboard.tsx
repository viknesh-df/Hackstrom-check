import React, { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { Ship, Navigation, TrendingUp, AlertCircle, Fuel, Clock } from "lucide-react";
import apiClient from "@/api/client";

interface FleetStats {
  total_vessels: number;
  vessels_in_transit: number;
  routes_optimized: number;
  avg_fuel_savings: number;
  carbon_reduction: number;
  pending_alerts: number;
}

const FleetManagerDashboard = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<FleetStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await apiClient.get("/fleet/stats");
        setStats(response.data);
      } catch (err) {
        setError("Failed to load fleet statistics");
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading fleet dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 bg-slate-50 min-h-screen">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">Fleet Dashboard</h1>
        <p className="text-slate-600 mt-2">Monitor fleet operations and optimize routes</p>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-700">{error}</p>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        {/* Total Vessels */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-blue-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">Total Vessels</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.total_vessels || 0}</p>
            </div>
            <Ship className="w-10 h-10 text-blue-500 opacity-20" />
          </div>
        </div>

        {/* In Transit */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-green-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">In Transit</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.vessels_in_transit || 0}</p>
            </div>
            <Navigation className="w-10 h-10 text-green-500 opacity-20" />
          </div>
        </div>

        {/* Optimized Routes */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-purple-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">Optimized Routes</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.routes_optimized || 0}</p>
            </div>
            <TrendingUp className="w-10 h-10 text-purple-500 opacity-20" />
          </div>
        </div>

        {/* Fuel Savings */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-orange-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">Avg Fuel Savings</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.avg_fuel_savings || 0}%</p>
            </div>
            <Fuel className="w-10 h-10 text-orange-500 opacity-20" />
          </div>
        </div>

        {/* Carbon Reduction */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-green-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">Carbon Reduction</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.carbon_reduction || 0}%</p>
            </div>
            <TrendingUp className="w-10 h-10 text-green-600 opacity-20" />
          </div>
        </div>

        {/* Pending Alerts */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-red-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">Pending Alerts</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.pending_alerts || 0}</p>
            </div>
            <AlertCircle className="w-10 h-10 text-red-500 opacity-20" />
          </div>
        </div>
      </div>

      {/* Fleet Operations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Vessel Tracking */}
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-3 mb-4">
            <Ship className="w-6 h-6 text-blue-600" />
            <h3 className="text-lg font-bold text-slate-900">Vessel Tracking</h3>
          </div>
          <p className="text-slate-600 text-sm mb-4">
            Track real-time vessel locations and monitor fleet status
          </p>
          <button className="w-full py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">
            View Fleet Locations
          </button>
        </div>

        {/* Route Optimization */}
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-3 mb-4">
            <Navigation className="w-6 h-6 text-green-600" />
            <h3 className="text-lg font-bold text-slate-900">Route Optimization</h3>
          </div>
          <p className="text-slate-600 text-sm mb-4">
            Run optimization algorithms and compare alternative routes
          </p>
          <button className="w-full py-2 px-4 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium">
            Optimize Routes
          </button>
        </div>

        {/* Analytics & Reporting */}
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-3 mb-4">
            <TrendingUp className="w-6 h-6 text-purple-600" />
            <h3 className="text-lg font-bold text-slate-900">Carbon & ESG Reports</h3>
          </div>
          <p className="text-slate-600 text-sm mb-4">
            Access carbon dashboards and ESG reporting for sustainability tracking
          </p>
          <button className="w-full py-2 px-4 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors text-sm font-medium">
            View Reports
          </button>
        </div>

        {/* Decision Support */}
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-3 mb-4">
            <AlertCircle className="w-6 h-6 text-orange-600" />
            <h3 className="text-lg font-bold text-slate-900">Decision Support</h3>
          </div>
          <p className="text-slate-600 text-sm mb-4">
            View AI recommendations and analyze risk factors for fleet
          </p>
          <button className="w-full py-2 px-4 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium">
            View Recommendations
          </button>
        </div>
      </div>

      {/* Intelligence Access */}
      <div className="mt-8 bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-bold text-slate-900 mb-4">Intelligence Access</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm font-semibold text-blue-900">Weather Data</p>
            <p className="text-xs text-slate-600 mt-1">Real-time weather conditions and forecasts</p>
          </div>
          <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-sm font-semibold text-green-900">Traffic Density</p>
            <p className="text-xs text-slate-600 mt-1">Monitor maritime traffic and congestion</p>
          </div>
          <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
            <p className="text-sm font-semibold text-orange-900">News & Events</p>
            <p className="text-xs text-slate-600 mt-1">Track news signals and geopolitical events</p>
          </div>
        </div>
      </div>

      {/* Current User Info */}
      <div className="mt-8 p-4 bg-sky-50 border border-sky-200 rounded-lg">
        <p className="text-sm text-slate-600">
          Logged in as: <span className="font-semibold text-slate-900">{user?.full_name}</span> ({user?.role})
        </p>
      </div>
    </div>
  );
};

export default FleetManagerDashboard;

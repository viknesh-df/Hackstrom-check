import React, { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { Users, Ship, Activity, AlertCircle, Settings, BarChart3 } from "lucide-react";
import apiClient from "@/api/client";

interface SystemStats {
  total_users: number;
  active_fleets: number;
  active_vessels: number;
  system_alerts: number;
  worker_load: number;
  queue_depth: number;
}

const AdminDashboard = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await apiClient.get("/admin/stats");
        setStats(response.data);
      } catch (err) {
        setError("Failed to load system statistics");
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
          <p className="text-slate-600">Loading admin dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 bg-slate-50 min-h-screen">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">Admin Dashboard</h1>
        <p className="text-slate-600 mt-2">System overview and platform management</p>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-700">{error}</p>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        {/* Users */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-blue-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">Total Users</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.total_users || 0}</p>
            </div>
            <Users className="w-10 h-10 text-blue-500 opacity-20" />
          </div>
        </div>

        {/* Fleets */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-green-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">Active Fleets</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.active_fleets || 0}</p>
            </div>
            <Ship className="w-10 h-10 text-green-500 opacity-20" />
          </div>
        </div>

        {/* Vessels */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-purple-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">Active Vessels</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.active_vessels || 0}</p>
            </div>
            <Activity className="w-10 h-10 text-purple-500 opacity-20" />
          </div>
        </div>

        {/* Alerts */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-red-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">System Alerts</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.system_alerts || 0}</p>
            </div>
            <AlertCircle className="w-10 h-10 text-red-500 opacity-20" />
          </div>
        </div>

        {/* Worker Load */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-orange-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">Worker Load</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.worker_load || 0}%</p>
            </div>
            <Activity className="w-10 h-10 text-orange-500 opacity-20" />
          </div>
        </div>

        {/* Queue Depth */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-indigo-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 text-sm font-medium">Queue Depth</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.queue_depth || 0}</p>
            </div>
            <BarChart3 className="w-10 h-10 text-indigo-500 opacity-20" />
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* User Management */}
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-3 mb-4">
            <Users className="w-6 h-6 text-blue-600" />
            <h3 className="text-lg font-bold text-slate-900">User Management</h3>
          </div>
          <p className="text-slate-600 text-sm mb-4">
            Manage user accounts, assign roles, and control access permissions
          </p>
          <button className="w-full py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">
            Manage Users
          </button>
        </div>

        {/* System Settings */}
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-3 mb-4">
            <Settings className="w-6 h-6 text-orange-600" />
            <h3 className="text-lg font-bold text-slate-900">System Settings</h3>
          </div>
          <p className="text-slate-600 text-sm mb-4">
            Configure system parameters and platform-wide settings
          </p>
          <button className="w-full py-2 px-4 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium">
            Configure Settings
          </button>
        </div>

        {/* Monitoring */}
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-3 mb-4">
            <Activity className="w-6 h-6 text-green-600" />
            <h3 className="text-lg font-bold text-slate-900">Worker & Queue Monitoring</h3>
          </div>
          <p className="text-slate-600 text-sm mb-4">
            Monitor agent workers, Redis status, and queue performance
          </p>
          <button className="w-full py-2 px-4 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium">
            View Monitoring
          </button>
        </div>

        {/* Audit Logs */}
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-3 mb-4">
            <BarChart3 className="w-6 h-6 text-indigo-600" />
            <h3 className="text-lg font-bold text-slate-900">Audit Logs</h3>
          </div>
          <p className="text-slate-600 text-sm mb-4">
            View system logs and audit trails for security and compliance
          </p>
          <button className="w-full py-2 px-4 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm font-medium">
            View Logs
          </button>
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

export default AdminDashboard;

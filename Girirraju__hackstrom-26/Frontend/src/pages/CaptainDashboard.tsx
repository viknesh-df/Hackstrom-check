import React, { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { Navigation, AlertCircle, Wind, Zap, Compass, MapPin } from "lucide-react";
import apiClient from "@/api/client";

interface VesselStatus {
  vessel_name: string;
  vessel_imo: string;
  current_location: string;
  speed: number;
  heading: number;
  eta: string;
  fuel_level: number;
  weather_condition: string;
  alerts_count: number;
  route_progress: number;
}

const CaptainDashboard = () => {
  const { user } = useAuth();
  const [vesselStatus, setVesselStatus] = useState<VesselStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchVesselStatus = async () => {
      try {
        const response = await apiClient.get("/captain/vessel-status");
        setVesselStatus(response.data);
      } catch (err) {
        setError("Failed to load vessel status");
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchVesselStatus();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading vessel dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 bg-slate-50 min-h-screen">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">Navigation Center</h1>
        <p className="text-slate-600 mt-2">Real-time vessel operations and route guidance</p>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-700">{error}</p>
        </div>
      )}

      {/* Vessel Information Card */}
      {vesselStatus && (
        <div className="bg-white p-6 rounded-lg shadow mb-8 border-l-4 border-sky-500">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 mb-1">{vesselStatus.vessel_name}</h2>
              <p className="text-slate-600 text-sm">IMO: {vesselStatus.vessel_imo}</p>
            </div>
            <div className="text-right">
              <div className="inline-block px-4 py-2 bg-green-100 border border-green-300 rounded-lg">
                <p className="text-xs font-semibold text-green-700 mb-1">Status</p>
                <p className="text-lg font-bold text-green-900">In Transit</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Current Navigation Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {/* Current Location */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-blue-500">
          <div className="flex items-center justify-between mb-2">
            <p className="text-slate-600 text-sm font-medium">Current Location</p>
            <MapPin className="w-5 h-5 text-blue-500" />
          </div>
          <p className="text-lg font-bold text-slate-900">{vesselStatus?.current_location}</p>
        </div>

        {/* Speed */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-green-500">
          <div className="flex items-center justify-between mb-2">
            <p className="text-slate-600 text-sm font-medium">Current Speed</p>
            <Navigation className="w-5 h-5 text-green-500" />
          </div>
          <p className="text-lg font-bold text-slate-900">{vesselStatus?.speed} kts</p>
        </div>

        {/* Heading */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-purple-500">
          <div className="flex items-center justify-between mb-2">
            <p className="text-slate-600 text-sm font-medium">Heading</p>
            <Compass className="w-5 h-5 text-purple-500" />
          </div>
          <p className="text-lg font-bold text-slate-900">{vesselStatus?.heading}°</p>
        </div>

        {/* ETA */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-orange-500">
          <div className="flex items-center justify-between mb-2">
            <p className="text-slate-600 text-sm font-medium">ETA</p>
            <Zap className="w-5 h-5 text-orange-500" />
          </div>
          <p className="text-lg font-bold text-slate-900">{vesselStatus?.eta}</p>
        </div>
      </div>

      {/* Route Progress */}
      <div className="bg-white p-6 rounded-lg shadow mb-8">
        <h3 className="text-lg font-bold text-slate-900 mb-4">Route Progress</h3>
        <div className="w-full bg-slate-200 rounded-full h-4">
          <div
            className="bg-sky-600 h-4 rounded-full transition-all"
            style={{ width: `${vesselStatus?.route_progress || 0}%` }}
          ></div>
        </div>
        <p className="text-slate-600 text-sm mt-2">{vesselStatus?.route_progress || 0}% Complete</p>
      </div>

      {/* Navigation Support */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Route Details */}
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-3 mb-4">
            <Navigation className="w-6 h-6 text-blue-600" />
            <h3 className="text-lg font-bold text-slate-900">Route Details</h3>
          </div>
          <p className="text-slate-600 text-sm mb-4">
            View current route waypoints and navigation parameters
          </p>
          <button className="w-full py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">
            View Route
          </button>
        </div>

        {/* Weather & Conditions */}
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-3 mb-4">
            <Wind className="w-6 h-6 text-green-600" />
            <h3 className="text-lg font-bold text-slate-900">Weather & Traffic</h3>
          </div>
          <p className="text-slate-600 text-sm mb-4">
            Current: <span className="font-semibold">{vesselStatus?.weather_condition}</span>
          </p>
          <button className="w-full py-2 px-4 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium">
            View Conditions
          </button>
        </div>
      </div>

      {/* Alerts & Notifications */}
      <div className="bg-white p-6 rounded-lg shadow mb-8">
        <div className="flex items-center gap-3 mb-4">
          <AlertCircle className="w-6 h-6 text-red-600" />
          <h3 className="text-lg font-bold text-slate-900">Active Alerts</h3>
          <span className="ml-auto px-3 py-1 bg-red-100 text-red-700 text-sm font-semibold rounded-full">
            {vesselStatus?.alerts_count || 0}
          </span>
        </div>
        {vesselStatus?.alerts_count === 0 ? (
          <p className="text-slate-600 text-sm">No active alerts. All systems operating normally.</p>
        ) : (
          <div className="space-y-3">
            <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-sm font-semibold text-yellow-900">Weather Alert</p>
              <p className="text-xs text-slate-600 mt-1">Storm system approaching from northeast</p>
            </div>
          </div>
        )}
      </div>

      {/* Vessel Systems */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        {/* Fuel Management */}
        <div className="bg-white p-6 rounded-lg shadow">
          <p className="text-slate-600 text-sm font-medium mb-2">Fuel Level</p>
          <div className="w-full bg-slate-200 rounded-full h-3 mb-2">
            <div
              className="bg-orange-500 h-3 rounded-full"
              style={{ width: `${vesselStatus?.fuel_level || 0}%` }}
            ></div>
          </div>
          <p className="text-slate-900 font-semibold">{vesselStatus?.fuel_level || 0}%</p>
        </div>

        {/* Engine Status */}
        <div className="bg-white p-6 rounded-lg shadow">
          <p className="text-slate-600 text-sm font-medium mb-2">Engine Status</p>
          <div className="inline-block px-3 py-1 bg-green-100 border border-green-300 rounded-full">
            <p className="text-sm font-semibold text-green-700">Operating Normally</p>
          </div>
        </div>

        {/* Navigation Status */}
        <div className="bg-white p-6 rounded-lg shadow">
          <p className="text-slate-600 text-sm font-medium mb-2">Navigation System</p>
          <div className="inline-block px-3 py-1 bg-green-100 border border-green-300 rounded-full">
            <p className="text-sm font-semibold text-green-700">GPS Lock</p>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-bold text-slate-900 mb-4">Quick Actions</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button className="py-2 px-4 bg-sky-600 text-white rounded-lg hover:bg-sky-700 transition-colors text-sm font-medium">
            Request Route Adjustment
          </button>
          <button className="py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">
            Voice Command
          </button>
          <button className="py-2 px-4 bg-slate-600 text-white rounded-lg hover:bg-slate-700 transition-colors text-sm font-medium">
            Query System
          </button>
        </div>
      </div>

      {/* Current User Info */}
      <div className="mt-8 p-4 bg-sky-50 border border-sky-200 rounded-lg">
        <p className="text-sm text-slate-600">
          Logged in as: <span className="font-semibold text-slate-900">{user?.full_name}</span> ({user?.role}) • Vessel: {vesselStatus?.vessel_name}
        </p>
      </div>
    </div>
  );
};

export default CaptainDashboard;

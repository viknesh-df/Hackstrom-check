import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { UserRole } from "@/types/auth";
import { getRoleConfig } from "@/lib/roleConfig";
import { getIconComponent as getIcon } from "@/lib/iconUtils";

const RoleSelection = () => {
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [showRegister, setShowRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const { signup } = useAuth();

  const roles: UserRole[] = ["Admin", "FleetManager", "Captain"];

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) {
      setError("Please select a role");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      await signup(name, email, password, selectedRole);
      navigate(getRoleConfig(selectedRole)?.defaultDashboard || "/dashboard");
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Registration failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  if (!showRegister) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center px-4">
        <div className="max-w-2xl w-full">
          {/* Logo/Brand */}
          <div className="text-center mb-12">
            <div className="flex items-center justify-center gap-3 mb-4">
              <img
                src="/Gubernator Transparent.png"
                alt="Gubernator"
                className="h-12 w-12 object-contain opacity-90 brightness-200"
              />
              <h1 className="text-4xl font-bold text-white tracking-wider">GUBERNATOR</h1>
            </div>
            <p className="text-blue-200 text-lg">Maritime Intelligence Platform</p>
          </div>

          {/* Welcome */}
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-white mb-2">Welcome to Gubernator</h2>
            <p className="text-slate-300 mb-8">
              Select your role to get started with the platform
            </p>
          </div>

          {/* Role Selection Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            {roles.map((role) => {
              const roleConfig = getRoleConfig(role);
              const IconComponent = getIcon(roleConfig?.icon || "Shield");

              return (
                <button
                  key={role}
                  onClick={() => {
                    setSelectedRole(role);
                    setShowRegister(true);
                  }}
                  className={`p-6 rounded-lg border-2 transition-all transform hover:scale-105 ${
                    selectedRole === role
                      ? "border-sky-500 bg-sky-50 shadow-lg"
                      : "border-slate-300 bg-white hover:border-sky-300"
                  }`}
                >
                  <div className="flex flex-col items-center">
                    {IconComponent && (
                      <div className="w-12 h-12 bg-sky-100 rounded-full flex items-center justify-center mb-3">
                        <IconComponent className="w-6 h-6 text-sky-600" />
                      </div>
                    )}
                    <h3 className="text-lg font-bold text-slate-900 mb-2">{roleConfig?.label}</h3>
                    <p className="text-sm text-slate-600 text-center mb-4">
                      {roleConfig?.description}
                    </p>
                    <div className="text-xs text-sky-600 font-semibold">
                      Scope: {roleConfig?.scope}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Login Link */}
          <div className="text-center">
            <p className="text-slate-300">
              Already have an account?{" "}
              <a href="/login" className="text-sky-400 hover:text-sky-300 font-semibold">
                Sign in
              </a>
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Registration Form
  const selectedRoleConfig = getRoleConfig(selectedRole!);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center px-4">
      <div className="max-w-md w-full">
        {/* Back Button */}
        <button
          onClick={() => {
            setShowRegister(false);
            setSelectedRole(null);
          }}
          className="mb-6 text-blue-200 hover:text-white flex items-center gap-2"
        >
          ← Back to Role Selection
        </button>

        {/* Form Container */}
        <div className="bg-white rounded-lg shadow-2xl p-8">
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold text-slate-900 mb-1">Create {selectedRoleConfig?.label} Account</h2>
            <p className="text-slate-600 text-sm">{selectedRoleConfig?.description}</p>
          </div>

          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            {/* Full Name */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="John Doe"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
            </div>

            {/* Role Display */}
            <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg">
              <p className="text-xs text-slate-600">Role:</p>
              <p className="text-sm font-semibold text-sky-700">{selectedRoleConfig?.label}</p>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2 px-4 bg-sky-600 text-white font-semibold rounded-lg hover:bg-sky-700 disabled:bg-slate-400 transition-colors"
            >
              {isLoading ? "Creating Account..." : "Create Account"}
            </button>
          </form>

          {/* Sign In Link */}
          <p className="text-center text-slate-600 text-sm mt-4">
            Already have an account?{" "}
            <a href="/login" className="text-sky-600 hover:text-sky-700 font-semibold">
              Sign in
            </a>
          </p>
        </div>
      </div>
    </div>
  );
};

export default RoleSelection;

import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, User, Search } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getRoleConfig } from "@/lib/roleConfig";
import "./AppNav.css";

interface AppNavProps {
  section?: "main" | "analytical";
  ciiRating?: string | null;
  attainedCii?: number | null;
  ciiLoading?: boolean;
  onOpenAnalytics?: () => void;
}

const AppNav: React.FC<AppNavProps> = ({
  ciiRating,
  attainedCii,
  ciiLoading,
  onOpenAnalytics,
}) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const roleConfig = user ? getRoleConfig(user.role) : null;

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="w-full flex items-center justify-between px-6 py-2 bg-white border-b border-border shadow-sm z-50 shrink-0">
      {/* Brand */}
      <Link to="/dashboard" className="flex items-center gap-3 no-underline shrink-0">
        <img
          src="/Gubernator Transparent.png"
          alt="Gubernator"
          className="h-8 w-8 object-contain opacity-90"
          style={{ filter: 'brightness(0.2)' }}
        />
        <span className="font-heading text-[18px] font-bold text-slate-800 tracking-wider">
          GUBERNATOR
        </span>
      </Link>

      {/* Center: Search */}
      <div className="flex-1 flex justify-center max-w-lg mx-4">
        <div className="relative w-full shadow-sm rounded-md">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="h-4 w-4 text-slate-400" />
          </div>
          <input
            type="text"
            className="block w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-md leading-5 bg-slate-50 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-primary focus:border-primary text-sm transition-colors text-slate-700"
            placeholder="Global Search..."
          />
        </div>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-4 shrink-0 text-slate-600">
        {/* Role Badge */}
        {roleConfig && (
          <div className="px-3 py-1.5 bg-sky-50 border border-sky-200 rounded-md text-xs font-semibold text-sky-700">
            {roleConfig.label}
          </div>
        )}

        <button
          type="button"
          onClick={() => navigate("/profile")}
          className="flex items-center gap-2 hover:bg-slate-100 px-3 py-1.5 rounded-md transition-colors text-xs font-semibold"
        >
          <User className="w-4 h-4" />
          <span>Profile</span>
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-2 hover:bg-slate-100 px-3 py-1.5 rounded-md transition-colors text-xs font-semibold"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </button>
      </div>
    </header>
  );
};

export default AppNav;

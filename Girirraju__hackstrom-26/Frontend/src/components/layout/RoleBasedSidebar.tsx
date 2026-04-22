import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getRoleConfig } from "@/lib/roleConfig";
import { getIconComponent } from "@/lib/iconUtils";

interface RoleBasedSidebarProps {
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
}

/**
 * Role-based sidebar that displays different navigation items
 * based on the user's role (Admin, FleetManager, Captain)
 */
export const RoleBasedSidebar: React.FC<RoleBasedSidebarProps> = ({ collapsed, setCollapsed }) => {
  const location = useLocation();
  const { user } = useAuth();

  if (!user) return null;

  const roleConfig = getRoleConfig(user.role);
  if (!roleConfig) return null;

  const navItems = roleConfig.navItems;

  return (
    <aside
      className={`bg-white border-r border-slate-200 transition-all duration-300 flex flex-col items-center py-4 ${
        collapsed ? "w-[60px]" : "w-60"
      }`}
      style={{ zIndex: 50, position: "relative" }}
    >
      <div className="flex flex-col gap-6 w-full px-2 mt-4 flex-1">
        {navItems.map((item) => {
          const isActive = location.pathname === item.to || location.pathname.startsWith(item.to);
          const IconComponent = getIconComponent(item.icon);

          return (
            <Link
              key={item.label}
              to={item.to}
              title={item.label}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-all ${
                collapsed ? "w-10 h-10 justify-center" : "w-full"
              } ${
                isActive
                  ? "bg-sky-600 text-white shadow-md"
                  : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              }`}
            >
              {IconComponent && <IconComponent className="w-5 h-5 flex-shrink-0" />}
              {!collapsed && <span className="text-sm font-medium">{item.label}</span>}
            </Link>
          );
        })}
      </div>

      {/* Role badge */}
      {!collapsed && (
        <div className="w-full px-2 mb-4 pb-4 border-t border-slate-200 pt-4">
          <div className="bg-sky-50 rounded-lg px-3 py-2 text-center">
            <div className="text-xs font-semibold text-sky-700">{roleConfig.label}</div>
            <div className="text-xs text-slate-500 mt-1">Scope: {roleConfig.scope}</div>
          </div>
        </div>
      )}

      {/* Collapse button */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors mb-4"
        title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
      >
        <ChevronRight className={`w-5 h-5 transition-transform ${collapsed ? "" : "rotate-180"}`} />
      </button>
    </aside>
  );
};

export default RoleBasedSidebar;

import React from "react";
import { Link, useLocation } from "react-router-dom";
import { LayoutDashboard, BarChart3, Activity, Anchor, FileText, ChevronLeft, ChevronRight } from "lucide-react";

const SIDEBAR_ITEMS = [
  { label: "Dashboard", icon: <LayoutDashboard className="w-5 h-5" />, to: "/dashboard" },
  { label: "Analytics", icon: <BarChart3 className="w-5 h-5" />, to: "/cii" },
  { label: "Performance Predictor", icon: <Activity className="w-5 h-5" />, to: "/charts" },
  { label: "Traffic Density", icon: <Anchor className="w-5 h-5" />, to: "/traffic-density" },
  { label: "Engine Log", icon: <FileText className="w-5 h-5" />, to: "/engine-log" },
];

interface SidebarProps {
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ collapsed, setCollapsed }) => {
  const location = useLocation();

  return (
    <aside
      className={`bg-white border-r border-slate-200 transition-all duration-300 flex flex-col items-center py-4 ${
        collapsed ? "w-[60px]" : "w-[60px]"
      }`}
      style={{ zIndex: 50, position: 'relative' }}
    >
      <div className="flex flex-col gap-6 w-full px-2 mt-4 flex-1">
        {SIDEBAR_ITEMS.map((item) => {
          const isActive = location.pathname === item.to;
          return (
            <Link
              key={item.label}
              to={item.to}
              title={item.label}
              className={`w-10 h-10 flex items-center justify-center rounded-lg transition-colors ${
                isActive ? "bg-sky-600 text-white shadow-md mx-auto" : "text-slate-400 hover:text-slate-700 hover:bg-slate-100 mx-auto"
              }`}
            >
              {item.icon}
            </Link>
          );
        })}
      </div>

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

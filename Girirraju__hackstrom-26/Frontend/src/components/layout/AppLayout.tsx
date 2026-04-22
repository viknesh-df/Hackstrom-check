import React, { useState } from "react";
import AppNav from "@/components/shared/AppNav";
import { RoleBasedSidebar } from "./RoleBasedSidebar";
import LiveIntelligenceBar from "@/components/dashboard/LiveIntelligenceBar";

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const [collapsed, setCollapsed] = useState(true);

  return (
    <div className="flex h-screen w-screen bg-slate-50 overflow-hidden font-body text-slate-900">
      <RoleBasedSidebar collapsed={collapsed} setCollapsed={setCollapsed} />
      <div className="flex flex-col flex-1 relative overflow-hidden h-full">
        <AppNav />
        <LiveIntelligenceBar />
        <div className="flex-1 relative w-full overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
};

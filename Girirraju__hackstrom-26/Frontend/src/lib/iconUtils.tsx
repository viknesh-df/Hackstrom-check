import {
  LayoutDashboard,
  Users,
  Activity,
  BarChart3,
  FileText,
  Settings,
  Ship,
  Shield,
  Anchor,
  AlertCircle,
  TrendingUp,
  Navigation,
  Zap,
  LogOut,
  User,
  Menu,
  Search,
  Bell,
  Clock,
  Compass,
  Gauge,
  Wind,
  Droplets,
  Crosshair,
  Eye,
  Radio,
  Voice,
  MapPin,
  LucideIcon
} from "lucide-react";

// Icon map for converting string icon names to Lucide components
const iconMap: Record<string, LucideIcon> = {
  LayoutDashboard,
  Users,
  Activity,
  BarChart3,
  FileText,
  Settings,
  Ship,
  Shield,
  Anchor,
  AlertCircle,
  TrendingUp,
  Navigation,
  Zap,
  LogOut,
  User,
  Menu,
  Search,
  Bell,
  Clock,
  Compass,
  Gauge,
  Wind,
  Droplets,
  Crosshair,
  Eye,
  Radio,
  Voice,
  MapPin
};

/**
 * Get icon component by name
 */
export const getIconComponent = (iconName: string): LucideIcon | null => {
  return iconMap[iconName] || null;
};

/**
 * Render icon by name with optional className
 */
export const Icon: React.FC<{ name: string; className?: string }> = ({
  name,
  className = "w-5 h-5"
}) => {
  const IconComponent = getIconComponent(name);
  if (!IconComponent) return null;
  return <IconComponent className={className} />;
};

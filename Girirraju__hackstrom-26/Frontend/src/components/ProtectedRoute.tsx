import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { UserRole } from "@/types/auth";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: UserRole[];
  requiredPermissions?: string[];
  requireAllPermissions?: boolean;
}

/**
 * ProtectedRoute component for role-based access control
 * Restricts access based on user role and/or specific permissions
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredRole,
  requiredPermissions,
  requireAllPermissions = false
}) => {
  const { isAuthenticated, user, isLoading } = useAuth();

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

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  // Check role access
  if (requiredRole && !requiredRole.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  // Check permissions
  if (requiredPermissions && requiredPermissions.length > 0) {
    const hasAccess = requireAllPermissions
      ? requiredPermissions.every(perm => 
          Object.values(user.permissions).some(perms =>
            Array.isArray(perms) && perms.includes(perm)
          )
        )
      : requiredPermissions.some(perm =>
          Object.values(user.permissions).some(perms =>
            Array.isArray(perms) && perms.includes(perm)
          )
        );

    if (!hasAccess) {
      return <Navigate to="/unauthorized" replace />;
    }
  }

  return <>{children}</>;
};

/**
 * Hook to check if current user has a specific permission
 */
export const useHasPermission = (permission: string): boolean => {
  const { user } = useAuth();
  if (!user) return false;
  return Object.values(user.permissions).some(perms =>
    Array.isArray(perms) && perms.includes(permission)
  );
};

/**
 * Hook to check if current user has any of the specified permissions
 */
export const useHasAnyPermission = (permissions: string[]): boolean => {
  const { user } = useAuth();
  if (!user) return false;
  return permissions.some(perm =>
    Object.values(user.permissions).some(perms =>
      Array.isArray(perms) && perms.includes(perm)
    )
  );
};

/**
 * Hook to check if current user has a specific role
 */
export const useHasRole = (role: UserRole | UserRole[]): boolean => {
  const { user } = useAuth();
  if (!user) return false;
  const roles = Array.isArray(role) ? role : [role];
  return roles.includes(user.role);
};

/**
 * Component to conditionally render based on permissions
 */
interface PermissionGateProps {
  children: React.ReactNode;
  permission?: string | string[];
  requireAll?: boolean;
  fallback?: React.ReactNode;
}

export const PermissionGate: React.FC<PermissionGateProps> = ({
  children,
  permission,
  requireAll = false,
  fallback = null
}) => {
  const { user } = useAuth();

  if (!user) return <>{fallback}</>;

  if (!permission) return <>{children}</>;

  const permissions = Array.isArray(permission) ? permission : [permission];
  const hasAccess = requireAll
    ? permissions.every(perm =>
        Object.values(user.permissions).some(perms =>
          Array.isArray(perms) && perms.includes(perm)
        )
      )
    : permissions.some(perm =>
        Object.values(user.permissions).some(perms =>
          Array.isArray(perms) && perms.includes(perm)
        )
      );

  return <>{hasAccess ? children : fallback}</>;
};

/**
 * Component to conditionally render based on role
 */
interface RoleGateProps {
  children: React.ReactNode;
  role: UserRole | UserRole[];
  fallback?: React.ReactNode;
}

export const RoleGate: React.FC<RoleGateProps> = ({
  children,
  role,
  fallback = null
}) => {
  const { user } = useAuth();

  if (!user) return <>{fallback}</>;

  const roles = Array.isArray(role) ? role : [role];
  const hasAccess = roles.includes(user.role);

  return <>{hasAccess ? children : fallback}</>;
};

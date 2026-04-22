import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { AuthContextType, UserProfile, UserRole } from "@/types/auth";
import apiClient from "@/api/client";
import { getRolePermissions, hasPermission, hasAnyPermission } from "@/lib/roleConfig";

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Initialize auth from localStorage
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        const token = localStorage.getItem("token");
        const userRole = localStorage.getItem("user_role") as UserRole | null;
        const userId = localStorage.getItem("user_id");
        const email = localStorage.getItem("user_email");
        const fullName = localStorage.getItem("user_name");

        if (token && email && fullName && userRole && userId) {
          const permissions = getRolePermissions(userRole);
          setUser({
            id: userId,
            email,
            full_name: fullName,
            role: userRole,
            permissions,
            created_at: new Date().toISOString()
          });
        }
      } catch (err) {
        console.error("Auth initialization error:", err);
        setError("Failed to initialize authentication");
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("username", email);
      formData.append("password", password);

      const response = await apiClient.post("/auth/login", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });

      const { access_token, user: userData } = response.data;

      // Store auth data
      localStorage.setItem("token", access_token);
      localStorage.setItem("user_id", userData.id);
      localStorage.setItem("user_email", userData.email);
      localStorage.setItem("user_name", userData.full_name);
      localStorage.setItem("user_role", userData.role);

      // Set auth context
      const permissions = getRolePermissions(userData.role);
      setUser({
        id: userData.id,
        email: userData.email,
        full_name: userData.full_name,
        role: userData.role,
        permissions,
        fleet_id: userData.fleet_id,
        vessel_id: userData.vessel_id,
        created_at: userData.created_at
      });
    } catch (err: any) {
      const errorMsg = err?.response?.data?.detail || "Login failed";
      setError(errorMsg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string, role: UserRole) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiClient.post("/auth/signup", {
        email,
        password,
        full_name: name,
        role
      });

      const { access_token, user: userData } = response.data;

      // Store auth data
      localStorage.setItem("token", access_token);
      localStorage.setItem("user_id", userData.id);
      localStorage.setItem("user_email", userData.email);
      localStorage.setItem("user_name", userData.full_name);
      localStorage.setItem("user_role", userData.role);

      // Set auth context
      const permissions = getRolePermissions(userData.role);
      setUser({
        id: userData.id,
        email: userData.email,
        full_name: userData.full_name,
        role: userData.role,
        permissions,
        fleet_id: userData.fleet_id,
        vessel_id: userData.vessel_id,
        created_at: userData.created_at
      });
    } catch (err: any) {
      const errorMsg = err?.response?.data?.detail || "Registration failed";
      setError(errorMsg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user_id");
    localStorage.removeItem("user_email");
    localStorage.removeItem("user_name");
    localStorage.removeItem("user_role");
    setUser(null);
    setError(null);
  }, []);

  const setRole = useCallback((role: UserRole) => {
    if (user) {
      const permissions = getRolePermissions(role);
      const updatedUser = { ...user, role, permissions };
      setUser(updatedUser);
      localStorage.setItem("user_role", role);
    }
  }, [user]);

  const checkPermission = useCallback((permission: string): boolean => {
    if (!user) return false;
    return hasPermission(user.permissions, permission);
  }, [user]);

  const checkAnyPermission = useCallback((permissions: string[]): boolean => {
    if (!user) return false;
    return hasAnyPermission(user.permissions, permissions);
  }, [user]);

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    error,
    login,
    signup,
    logout,
    setRole,
    hasPermission: checkPermission,
    hasAnyPermission: checkAnyPermission
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

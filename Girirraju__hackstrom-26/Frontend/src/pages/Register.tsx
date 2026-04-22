import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { AuthUI } from "@/components/ui/auth-fuse";
import apiClient from "@/api/client";

const Register = () => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSignIn = useCallback(async (email: string, password: string) => {
    setIsLoading(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append('username', email);
      formData.append('password', password);

      const response = await apiClient.post("/auth/login", formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      localStorage.setItem('token', response.data.access_token);
      navigate("/dashboard");
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } }; message?: string };
      console.error("Login failed:", err);
      setError(axiosErr?.response?.data?.detail || "Login failed. Please check your credentials.");
    } finally {
      setIsLoading(false);
    }
  }, [navigate]);

  const handleSignUp = useCallback(async (name: string, email: string, password: string) => {
    setIsLoading(true);
    setError("");

    try {
      const response = await apiClient.post("/auth/signup", {
        email,
        password,
        full_name: name
      });

      if (response.data?.access_token) {
        localStorage.setItem('token', response.data.access_token);
        localStorage.setItem('user_email', email);
        localStorage.setItem('user_name', name);
        navigate("/dashboard");
      } else {
        throw new Error("No access token received from server");
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } }; message?: string; code?: string };
      console.error("Registration failed:", err);

      let errorMessage = "Registration failed. Please try again.";
      if (axiosErr?.response?.data?.detail) {
        errorMessage = axiosErr.response.data.detail;
      } else if (axiosErr?.message) {
        errorMessage = axiosErr.message;
      } else if (axiosErr?.code === "ERR_NETWORK") {
        errorMessage = "Network error. Please check your connection and ensure the backend server is running.";
      }

      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [navigate]);

  const handleGoogleSignIn = useCallback(async (credential: string) => {
    setIsLoading(true);
    setError("");

    try {
      const response = await apiClient.post("/auth/google", { credential });
      localStorage.setItem("token", response.data.access_token);
      navigate("/dashboard");
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } } };
      setError(axiosErr?.response?.data?.detail || "Google sign-in failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [navigate]);

  // Debug: Verify handlers are defined
  useEffect(() => {
    console.log("Register component mounted", { hasHandleSignUp: !!handleSignUp, hasHandleSignIn: !!handleSignIn });
  }, [handleSignUp, handleSignIn]);

  return (
    <AuthUI
      onSignIn={handleSignIn}
      onSignUp={handleSignUp}
      onGoogleSignIn={handleGoogleSignIn}
      isLoading={isLoading}
      error={error}
      defaultView="signup"
    />
  );
};

export default Register;

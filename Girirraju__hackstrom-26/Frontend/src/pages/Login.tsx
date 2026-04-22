import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthUI } from "@/components/ui/auth-fuse";
import apiClient from "@/api/client";

const Login = () => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  // Normal login flow
  const handleSignIn = async (email: string, password: string) => {
    setIsLoading(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append('username', email); // backend expects username for OAuth2
      formData.append('password', password);

      const response = await apiClient.post("/auth/login", formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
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
  };

  const handleGoogleSignIn = async (credential: string) => {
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
  };

  // When user toggles to "Sign up" from this page,
  // just send them to the dedicated /register route.
  const handleSignUpRedirect = (
    _name: string,
    _email: string,
    _password: string,
  ) => {
    navigate("/register");
  };

  return (
    <AuthUI 
      onSignIn={handleSignIn}
      onSignUp={handleSignUpRedirect}
      onGoogleSignIn={handleGoogleSignIn}
      isLoading={isLoading}
      error={error}
      defaultView="signin"
    />
  );
};

export default Login;

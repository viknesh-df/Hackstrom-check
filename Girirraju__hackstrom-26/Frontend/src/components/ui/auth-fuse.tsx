import * as React from "react";
import { useState, useId, useEffect, useCallback } from "react";
import { Slot } from "@radix-ui/react-slot";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cva, type VariantProps } from "class-variance-authority";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import WaveShaderBackground from "@/components/ui/wave-shader-background";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: Record<string, string | number | boolean>,
          ) => void;
        };
      };
    };
  }
}

export interface TypewriterProps {
  text: string | string[];
  speed?: number;
  cursor?: string;
  loop?: boolean;
  deleteSpeed?: number;
  delay?: number;
  className?: string;
}

export function Typewriter({
  text,
  speed = 100,
  cursor = "|",
  loop = false,
  deleteSpeed = 50,
  delay = 1500,
  className,
}: TypewriterProps) {
  const [displayText, setDisplayText] = useState("");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [textArrayIndex, setTextArrayIndex] = useState(0);

  const textArray = Array.isArray(text) ? text : [text];
  const currentText = textArray[textArrayIndex] || "";

  useEffect(() => {
    if (!currentText) return;

    const timeout = setTimeout(
      () => {
        if (!isDeleting) {
          if (currentIndex < currentText.length) {
            setDisplayText((prev) => prev + currentText[currentIndex]);
            setCurrentIndex((prev) => prev + 1);
          } else if (loop) {
            setTimeout(() => setIsDeleting(true), delay);
          }
        } else {
          if (displayText.length > 0) {
            setDisplayText((prev) => prev.slice(0, -1));
          } else {
            setIsDeleting(false);
            setCurrentIndex(0);
            setTextArrayIndex((prev) => (prev + 1) % textArray.length);
          }
        }
      },
      isDeleting ? deleteSpeed : speed,
    );

    return () => clearTimeout(timeout);
  }, [
    currentIndex,
    isDeleting,
    currentText,
    loop,
    speed,
    deleteSpeed,
    delay,
    displayText,
    text,
    textArray.length,
  ]);

  return (
    <span className={className}>
      {displayText}
      <span className="animate-pulse">{cursor}</span>
    </span>
  );
}

const labelVariants = cva(
  "text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
);

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> &
    VariantProps<typeof labelVariants>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn(labelVariants(), className)}
    {...props}
  />
));
Label.displayName = LabelPrimitive.Root.displayName;

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-white/30 bg-black/40 backdrop-blur-sm hover:bg-black/60 hover:border-[#1E90FF]/50 text-white shadow-xl shadow-black/40",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-white/10 hover:text-white text-white/70",
        link: "text-white/70 underline-offset-4 hover:underline hover:text-white",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-12 rounded-md px-6",
        icon: "h-8 w-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
Button.displayName = "Button";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-12 w-full rounded-lg border border-white/20 bg-black/40 backdrop-blur-sm px-4 py-3 text-sm text-white placeholder:text-white/50 shadow-xl shadow-black/40 transition-all focus-visible:bg-black/60 focus-visible:border-[#1E90FF]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E90FF]/30 disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export interface PasswordInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: string;
}
const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, label, ...props }, ref) => {
    const id = useId();
    const [showPassword, setShowPassword] = useState(false);
    const togglePasswordVisibility = () => setShowPassword((prev) => !prev);
    return (
      <div className="grid w-full items-center gap-2">
        {label && <Label htmlFor={id} className="text-white/90 drop-shadow-md">{label}</Label>}
        <div className="relative">
          <Input id={id} type={showPassword ? "text" : "password"} className={cn("pe-12", className)} ref={ref} {...props} />
          <button type="button" onClick={togglePasswordVisibility} className="absolute inset-y-0 end-0 flex h-full w-12 items-center justify-center text-white/60 transition-colors hover:text-white focus-visible:text-white focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50" aria-label={showPassword ? "Hide password" : "Show password"}>
            {showPassword ? (<EyeOff className="size-5" aria-hidden="true" />) : (<Eye className="size-5" aria-hidden="true" />)}
          </button>
        </div>
      </div>
    );
  }
);
PasswordInput.displayName = "PasswordInput";

interface SignInFormProps {
  onSubmit: (email: string, password: string) => void;
  isLoading?: boolean;
  error?: string;
}

function SignInForm({ onSubmit, isLoading = false, error }: SignInFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSignIn = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(email, password);
  };

  return (
    <form onSubmit={handleSignIn} autoComplete="on" className="flex flex-col gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex items-center justify-center gap-2.5 mb-2">
            <img src="/Gubernator.png" alt="Gubernator" className="h-12 w-12 object-contain drop-shadow-lg" />
          </div>
          <h1 className="text-3xl font-heading font-bold text-white drop-shadow-lg">Welcome Back</h1>
          <p className="text-balance text-sm text-white/70 drop-shadow-md">Sign in to continue your journey</p>
        </div>
      {error && (
        <div className="bg-red-500/30 border border-red-500/50 text-red-100 text-sm p-4 rounded-lg text-center backdrop-blur-md shadow-xl shadow-red-900/30">
          {error}
        </div>
      )}
      <div className="grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="email" className="text-white/90 drop-shadow-md">Email</Label>
          <Input 
            id="email" 
            name="email" 
            type="email" 
            placeholder="Enter your email" 
            required 
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <PasswordInput 
          name="password" 
          label="Password" 
          required 
          autoComplete="current-password" 
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" variant="outline" className="mt-2 font-semibold" disabled={isLoading}>
          {isLoading ? "Signing in..." : "Sign In"}
        </Button>
      </div>
    </form>
  );
}

interface SignUpFormProps {
  onSubmit: (name: string, email: string, password: string) => void;
  isLoading?: boolean;
  error?: string;
}

function SignUpForm({ onSubmit, isLoading = false, error }: SignUpFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSignUp = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(name, email, password);
  };

  return (
    <form onSubmit={handleSignUp} autoComplete="on" className="flex flex-col gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex items-center justify-center gap-2.5 mb-2">
            <img src="/Gubernator.png" alt="Gubernator" className="h-12 w-12 object-contain drop-shadow-lg" />
          </div>
          <h1 className="text-3xl font-heading font-bold text-white drop-shadow-lg">Create Account</h1>
          <p className="text-balance text-sm text-white/70 drop-shadow-md">Start your maritime intelligence journey</p>
        </div>
      {error && (
        <div className="bg-red-500/30 border border-red-500/50 text-red-100 text-sm p-4 rounded-lg text-center backdrop-blur-md shadow-xl shadow-red-900/30">
          {error}
        </div>
      )}
      <div className="grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="name" className="text-white/90 drop-shadow-md">Full Name</Label>
          <Input 
            id="name" 
            name="name" 
            type="text" 
            placeholder="Enter your full name" 
            required 
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="email" className="text-white/90 drop-shadow-md">Email</Label>
          <Input 
            id="email" 
            name="email" 
            type="email" 
            placeholder="Enter your email" 
            required 
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <PasswordInput 
          name="password" 
          label="Password" 
          required 
          autoComplete="new-password" 
          placeholder="Create a password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" variant="outline" className="mt-2 font-semibold" disabled={isLoading}>
          {isLoading ? "Creating Account..." : "Sign Up"}
        </Button>
      </div>
    </form>
  );
}

function AuthFormContainer({ 
  isSignIn, 
  onToggle,
  onSignIn,
  onSignUp,
  onGoogleSignIn,
  googleClientId,
  isLoading,
  error,
}: { 
  isSignIn: boolean; 
  onToggle: () => void;
  onSignIn: (email: string, password: string) => void;
  onSignUp: (name: string, email: string, password: string) => void;
  onGoogleSignIn?: (credential: string) => void;
  googleClientId?: string;
  isLoading?: boolean;
  error?: string;
}) {
    const googleButtonRef = React.useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!googleClientId || !onGoogleSignIn || !googleButtonRef.current) {
            return;
        }

        let cancelled = false;
        const buttonEl = googleButtonRef.current;

        const renderGoogleButton = () => {
            if (cancelled || !buttonEl || !window.google?.accounts?.id) {
                return;
            }

            buttonEl.innerHTML = "";
            window.google.accounts.id.initialize({
                client_id: googleClientId,
                callback: (response) => {
                    if (response.credential) {
                        onGoogleSignIn(response.credential);
                    }
                },
            });
            window.google.accounts.id.renderButton(buttonEl, {
                theme: "outline",
                size: "large",
                text: "continue_with",
                shape: "pill",
                width: Math.max(buttonEl.clientWidth, 280),
            });
        };

        if (window.google?.accounts?.id) {
            renderGoogleButton();
            return () => {
                cancelled = true;
            };
        }

        const existingScript = document.getElementById("google-identity-services") as HTMLScriptElement | null;
        if (existingScript) {
            existingScript.addEventListener("load", renderGoogleButton);
            return () => {
                cancelled = true;
                existingScript.removeEventListener("load", renderGoogleButton);
            };
        }

        const script = document.createElement("script");
        script.id = "google-identity-services";
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.addEventListener("load", renderGoogleButton);
        document.head.appendChild(script);

        return () => {
            cancelled = true;
            script.removeEventListener("load", renderGoogleButton);
        };
    }, [googleClientId, onGoogleSignIn]);

    return (
        <div className="mx-auto w-full max-w-md space-y-6">
            {isSignIn ? (
              <SignInForm onSubmit={onSignIn} isLoading={isLoading} error={error} />
            ) : (
              <SignUpForm onSubmit={onSignUp} isLoading={isLoading} error={error} />
            )}
            <div className="text-center text-sm">
                <span className="text-white/70 drop-shadow-md">{isSignIn ? "Don't have an account?" : "Already have an account?"}{" "}</span>
                <Button variant="link" className="pl-1 text-white/90 hover:text-white drop-shadow-md" onClick={onToggle} type="button">
                    {isSignIn ? "Sign up" : "Sign in"}
                </Button>
            </div>
            <div className="relative text-center text-sm after:absolute after:inset-0 after:top-1/2 after:z-0 after:flex after:items-center after:border-t after:border-white/20">
                <span className="relative z-10 bg-transparent px-3 text-white/60 drop-shadow-md">Or continue with</span>
            </div>
            {googleClientId ? (
                <div className="w-full overflow-hidden rounded-md border border-white/20 bg-white/95 p-1 shadow-xl shadow-black/30">
                    <div ref={googleButtonRef} className="flex min-h-11 items-center justify-center" />
                </div>
            ) : (
                <Button variant="outline" type="button" disabled className="w-full">
                    Google OAuth Not Configured
                </Button>
            )}
        </div>
    )
}

interface AuthUIProps {
    onSignIn?: (email: string, password: string) => void;
    onSignUp?: (name: string, email: string, password: string) => void;
    onGoogleSignIn?: (credential: string) => void;
    isLoading?: boolean;
    error?: string;
    defaultView?: "signin" | "signup";
}

export function AuthUI({ 
  onSignIn,
  onSignUp,
  onGoogleSignIn,
  isLoading = false,
  error,
  defaultView = "signin",
}: AuthUIProps) {
  const [isSignIn, setIsSignIn] = useState(defaultView === "signin");
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  const toggleForm = () => setIsSignIn((prev) => !prev);

  // Debug: Log props on mount and when they change
  useEffect(() => {
    console.log("AuthUI mounted/updated", { 
      hasOnSignIn: !!onSignIn, 
      hasOnSignUp: !!onSignUp,
      defaultView,
      isLoading,
      isSignIn 
    });
  }, [onSignIn, onSignUp, defaultView, isLoading, isSignIn]);

  // Use useCallback to ensure stable function references
  const handleSignIn = useCallback((email: string, password: string) => {
    console.log("AuthUI.handleSignIn called", { hasOnSignIn: !!onSignIn, email });
    if (onSignIn) {
      onSignIn(email, password);
    } else {
      console.error("onSignIn prop is not provided to AuthUI");
    }
  }, [onSignIn]);

  const handleSignUp = useCallback((name: string, email: string, password: string) => {
    console.log("AuthUI.handleSignUp called", { 
      hasOnSignUp: !!onSignUp, 
      onSignUpType: typeof onSignUp,
      name, 
      email,
      isSignIn // Debug: check if we're in sign-in mode when we shouldn't be
    });
    if (onSignUp) {
      onSignUp(name, email, password);
    } else {
      console.error("onSignUp prop is not provided to AuthUI", {
        props: { 
          onSignIn: !!onSignIn, 
          onSignUp: !!onSignUp, 
          defaultView,
          isSignIn 
        }
      });
    }
  }, [onSignUp, onSignIn, defaultView, isSignIn]);

  return (
    <div className="relative w-full min-h-screen overflow-hidden">
      <style>{`
        input[type="password"]::-ms-reveal,
        input[type="password"]::-ms-clear {
          display: none;
        }
      `}</style>
      
      {/* Full-screen immersive wave background */}
      <WaveShaderBackground className="absolute inset-0 h-full w-full" />
      
      {/* Ocean depth gradient overlays */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B1F3A]/40 via-transparent to-[#0B1F3A]/60" />
      <div className="pointer-events-none absolute inset-0 [background:radial-gradient(120%_80%_at_50%_50%,_transparent_45%,_rgba(11,31,58,0.7)_100%)]" />
      
      {/* Floating form - no box, directly on waves */}
      <div className="relative z-10 flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md space-y-8">
          <AuthFormContainer 
            isSignIn={isSignIn} 
            onToggle={toggleForm}
            onSignIn={handleSignIn || (() => console.error("onSignIn not provided"))}
            onSignUp={handleSignUp || (() => console.error("onSignUp not provided"))}
            onGoogleSignIn={onGoogleSignIn}
            googleClientId={googleClientId}
            isLoading={isLoading}
            error={error}
          />
          
          {/* Floating quote at bottom - subtle, ocean-themed */}
          <div className="text-center">
            <blockquote className="space-y-2">
              <p className="text-sm font-light text-white/60 italic drop-shadow-lg">
                "{isSignIn ? "Welcome Back! The journey continues." : "Create an account. A new chapter awaits."}"
              </p>
              <cite className="block text-xs text-white/50 not-italic drop-shadow-md">— Gubernator</cite>
            </blockquote>
          </div>
        </div>
      </div>
    </div>
  );
}

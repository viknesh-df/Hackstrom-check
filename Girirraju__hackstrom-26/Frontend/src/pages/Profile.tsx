import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Check, ArrowLeft } from "lucide-react";
import WaveShaderBackground from "@/components/ui/wave-shader-background";

// Avatar options from https://github.com/alohe/avatars
const avatarOptions = [
  { id: 1, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/vibrent_1.png" },
  { id: 2, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/vibrent_2.png" },
  { id: 3, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/vibrent_3.png" },
  { id: 4, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/vibrent_4.png" },
  { id: 5, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/vibrent_5.png" },
  { id: 6, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/vibrent_6.png" },
  { id: 7, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/vibrent_7.png" },
  { id: 8, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/vibrent_8.png" },
  { id: 9, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/vibrent_9.png" },
  { id: 10, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/vibrent_10.png" },
  { id: 11, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/bluey_1.png" },
  { id: 12, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/bluey_2.png" },
  { id: 13, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/bluey_3.png" },
  { id: 14, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/memo_1.png" },
  { id: 15, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/memo_2.png" },
  { id: 16, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/memo_3.png" },
  { id: 17, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/notion_1.png" },
  { id: 18, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/notion_2.png" },
  { id: 19, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/teams_1.png" },
  { id: 20, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/teams_2.png" },
  { id: 21, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/toon_1.png" },
  { id: 22, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/toon_2.png" },
  { id: 23, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/upstream_1.png" },
  { id: 24, url: "https://cdn.jsdelivr.net/gh/alohe/avatars/png/upstream_2.png" },
];

const Profile = () => {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState<number | null>(null);
  
  // Load user data from localStorage (set during registration)
  useEffect(() => {
    const storedEmail = localStorage.getItem('user_email');
    const storedName = localStorage.getItem('user_name');
    if (storedEmail) setEmail(storedEmail);
    if (storedName) setName(storedName);
  }, []);
  
  // This will be replaced with actual auth state when authentication is implemented
  const isLoggedIn = !!localStorage.getItem('token');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Profile save logic would connect here
    navigate("/dashboard");
  };

  return (
    <div className="relative w-full min-h-screen overflow-hidden">
      {/* Full-screen immersive wave background */}
      <WaveShaderBackground className="absolute inset-0 h-full w-full" />
      
      {/* Ocean depth gradient overlays */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B1F3A]/40 via-transparent to-[#0B1F3A]/60" />
      <div className="pointer-events-none absolute inset-0 [background:radial-gradient(120%_80%_at_50%_50%,_transparent_45%,_rgba(11,31,58,0.7)_100%)]" />
      
      {/* Floating form - no box, directly on waves */}
      <div className="relative z-10 flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-2xl space-y-8">
          {/* Logo */}
          <div className="flex flex-col items-center gap-3 text-center mb-6">
            <div className="flex items-center justify-center mb-2">
              <img src="/Gubernator.png" alt="Gubernator" className="h-14 w-14 object-contain drop-shadow-lg" />
            </div>
            <h1 className="text-3xl font-heading font-bold text-white drop-shadow-lg">
              Complete Your Profile
            </h1>
            <p className="text-balance text-sm text-white/70 drop-shadow-md">
              Set up your personal information and choose an avatar
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-8">
            {/* Avatar Selection */}
            <div className="space-y-4">
              <Label className="text-white/90 drop-shadow-md text-sm font-medium">
                Select Avatar
              </Label>
              <div className="grid grid-cols-4 md:grid-cols-6 gap-4">
                {avatarOptions.map((avatar) => (
                  <button
                    key={avatar.id}
                    type="button"
                    onClick={() => setSelectedAvatar(avatar.id)}
                    className={`relative aspect-square rounded-lg overflow-hidden transition-all hover:scale-105 shadow-xl shadow-black/40 ${
                      selectedAvatar === avatar.id 
                        ? "ring-2 ring-[#1E90FF] ring-offset-2 ring-offset-[#0B1F3A]/50" 
                        : "ring-1 ring-white/20"
                    }`}
                  >
                    <img
                      src={avatar.url}
                      alt={`Avatar ${avatar.id}`}
                      className="w-full h-full object-cover"
                    />
                    {selectedAvatar === avatar.id && (
                      <div className="absolute top-1 right-1 bg-[#1E90FF] rounded-full p-1 shadow-lg">
                        <Check className="h-3 w-3 text-white" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-5">
              <div className="grid gap-2">
                <Label htmlFor="name" className="text-white/90 drop-shadow-md">
                  Full Name
                </Label>
                <Input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  required
                  className="bg-black/40 border-white/20 text-white placeholder:text-white/40 focus-visible:bg-black/60 focus-visible:border-[#1E90FF]/50 shadow-xl shadow-black/40"
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="email" className="text-white/90 drop-shadow-md flex items-center gap-2">
                  Email Address
                  <span className="text-xs text-white/50">(read-only)</span>
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Your email address"
                  className="bg-black/40 border-white/20 text-white/70 placeholder:text-white/40 focus-visible:bg-black/60 focus-visible:border-[#1E90FF]/50 shadow-xl shadow-black/40"
                  readOnly
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="phone" className="text-white/90 drop-shadow-md flex items-center gap-2">
                  Phone Number
                  <span className="text-xs text-white/50">(optional)</span>
                </Label>
                <Input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Your phone number"
                  className="bg-black/40 border-white/20 text-white placeholder:text-white/40 focus-visible:bg-black/60 focus-visible:border-[#1E90FF]/50 shadow-xl shadow-black/40"
                />
              </div>

              <Button 
                type="submit" 
                variant="outline" 
                className="mt-2 font-semibold bg-[#1E90FF]/20 hover:bg-[#1E90FF]/30 border-[#1E90FF]/50 text-white shadow-xl shadow-black/40"
                size="lg"
              >
                Save Profile
              </Button>
            </div>
          </form>

          {/* Back Navigation */}
          <div className="text-center pt-4">
            <Link 
              to={isLoggedIn ? "/dashboard" : "/"} 
              className="font-body text-sm text-white/60 hover:text-white transition-colors inline-flex items-center gap-2 drop-shadow-md"
            >
              <ArrowLeft className="h-4 w-4" />
              {isLoggedIn ? "Back to Dashboard" : "Back to Home"}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;

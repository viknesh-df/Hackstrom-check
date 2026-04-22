import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import InfiniteHero from "@/components/ui/infinite-hero";
import { GridPatternCard, GridPatternCardBody } from "@/components/ui/card-with-grid-ellipsis-pattern";
import "./Landing.css";
import {
  LayoutDashboard,
  AlertTriangle,
  FileCheck,
  TrendingUp,
  FileText,
  Activity,
  Menu,
  X,
  Facebook,
  Twitter,
  Linkedin,
  ArrowUp,
} from "lucide-react";

const Landing = () => {
  const navigate = useNavigate();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
      setShowScrollTop(window.scrollY > 500);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
      setIsMobileMenuOpen(false);
    }
  };

  const modules = [
    {
      title: "Dashboard Intelligence",
      icon: LayoutDashboard,
      description: "Unified command center for all operational metrics",
    },
    {
      title: "Risk Assessment Engine",
      icon: AlertTriangle,
      description: "AI-powered risk analysis and threat detection",
    },
    {
      title: "Compliance Tracker",
      icon: FileCheck,
      description: "Automated compliance monitoring and reporting",
    },
    {
      title: "Performance Metrics",
      icon: TrendingUp,
      description: "Real-time KPIs and performance analytics",
    },
    {
      title: "Incident Management",
      icon: Activity,
      description: "Streamlined incident tracking and resolution",
    },
    {
      title: "Reporting System",
      icon: FileText,
      description: "Automated report generation and distribution",
    },
  ];

  return (
    <div className="min-h-screen bg-black text-white overflow-x-hidden">
      {/* Navigation - Glass Style */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
          isScrolled
            ? "bg-[#0B1F3A]/80 backdrop-blur-xl border-b border-white/5"
            : "bg-transparent"
        }`}
      >
        <nav className="max-w-7xl mx-auto px-6 lg:px-8 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <img src="/Gubernator Transparent.png" alt="Gubernator" className="h-9 w-9 object-contain" />
              <span className="text-white font-semibold text-lg tracking-wide landing-nav-wordmark">Gubernator</span>
            </div>

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-10">
              <button
                onClick={() => scrollToSection("modules")}
                className="text-xs font-medium tracking-wider text-white/70 hover:text-[#1E90FF] transition-colors uppercase"
              >
                MODULES
              </button>
              <Link to="/login">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs tracking-wider text-white/70 hover:text-white hover:bg-white/5 uppercase"
                >
                  LOGIN
                </Button>
              </Link>
              <Link to="/register">
                <Button
                  className="bg-[#1E90FF] hover:bg-[#1E90FF]/90 text-white border-0 text-xs tracking-wider px-6 uppercase"
                  size="sm"
                >
                  GET STARTED
                </Button>
              </Link>
            </div>

            {/* Mobile Menu Button */}
            <button
              className="md:hidden text-white"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            >
              {isMobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>

          {/* Mobile Menu */}
          {isMobileMenuOpen && (
            <div className="md:hidden mt-6 pb-4 space-y-4 border-t border-white/10 pt-4">
              <button
                onClick={() => scrollToSection("modules")}
                className="block w-full text-left text-xs tracking-wider text-white/70 hover:text-[#1E90FF] py-2 uppercase"
              >
                MODULES
              </button>
              <button
                onClick={() => scrollToSection("cta")}
                className="block w-full text-left text-xs tracking-wider text-white/70 hover:text-[#1E90FF] py-2 uppercase"
              >
                DEMO
              </button>
              <div className="flex gap-3 pt-2">
                <Link to="/login" className="flex-1">
                  <Button variant="ghost" size="sm" className="w-full text-xs uppercase">
                    LOGIN
                  </Button>
                </Link>
                <Link to="/register" className="flex-1">
                  <Button className="bg-[#1E90FF] hover:bg-[#1E90FF]/90 w-full text-xs uppercase" size="sm">
                    GET STARTED
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </nav>
      </header>

      {/* Hero Section with Infinite Hero Component */}
      <div className="relative">
        <InfiniteHero
          title="GUBERNATOR"
          subtitle="From departure clearance to final port entry, it continuously recalibrates routes to minimize fuel burn, reduce emissions, mitigate geopolitical and environmental risks, and maximize operational efficiency."
          ctaPrimary={{
            label: "GET STARTED",
            onClick: () => navigate("/register"),
          }}
          ctaSecondary={{
            label: "VIEW DASHBOARD",
            onClick: () => navigate("/dashboard"),
          }}
        />
      </div>

      {/* Featured Modules Grid with Grid Pattern Cards */}
      <section id="modules" className="relative py-32 px-6 lg:px-8 z-10 bg-gradient-to-b from-[#0B1F3A] via-[#0A1A2E] to-[#0B1F3A]">
        <div className="max-w-7xl mx-auto">
          <div className="mb-20">
            <div className="flex items-center gap-4 mb-4">
              <div className="h-px w-16 bg-gradient-to-r from-[#1E90FF] to-transparent"></div>
              <h2 className="font-heading text-4xl md:text-5xl font-bold text-white tracking-tight">
                FEATURED MODULES
              </h2>
            </div>
            <p className="font-body text-white/50 text-base mt-4 max-w-2xl">
              Comprehensive intelligence modules designed for enterprise governance
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {modules.map((module, index) => (
              <GridPatternCard
                key={index}
                className="border-white/10 hover:border-[#1E90FF]/30 transition-all duration-500 bg-gradient-to-br from-[#0B1F3A]/80 via-[#0A1A2E]/60 to-[#0B1F3A]/80 backdrop-blur-sm"
                gradientClassName="from-[#0B1F3A]/90 via-[#0A1A2E]/50 to-[#0B1F3A]/90"
              >
                <GridPatternCardBody>
                  <div className="flex items-start gap-4">
                    <div className="p-3 bg-gradient-to-br from-[#1E90FF]/20 to-[#00C2CB]/10 rounded-lg border border-[#1E90FF]/20">
                      <module.icon className="h-6 w-6 text-[#1E90FF]" />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-heading text-lg font-semibold text-white mb-2">
                        {module.title}
                      </h3>
                      <p className="font-body text-sm text-white/60">{module.description}</p>
                    </div>
                  </div>
                </GridPatternCardBody>
              </GridPatternCard>
            ))}
          </div>
        </div>
      </section>



      {/* Footer - Minimal & Clean */}
      <footer className="relative bg-gradient-to-b from-[#0B1F3A] to-[#0A1A2E] backdrop-blur-sm py-16 px-6 lg:px-8 z-10 border-t border-white/10">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8 mb-12">
            <div className="flex items-center">
              <img src="/Gubernator.png" alt="Gubernator" className="h-10 w-10 object-contain" />
            </div>
            <nav className="flex flex-wrap items-center justify-center gap-8">
              <button
                onClick={() => scrollToSection("modules")}
                className="font-body text-xs tracking-wider text-white/50 hover:text-[#1E90FF] transition-colors uppercase"
              >
                MODULES
              </button>
              <Link
                to="/about"
                className="font-body text-xs tracking-wider text-white/50 hover:text-[#1E90FF] transition-colors uppercase"
              >
                ABOUT
              </Link>
              <Link
                to="/privacy"
                className="font-body text-xs tracking-wider text-white/50 hover:text-[#1E90FF] transition-colors uppercase"
              >
                PRIVACY
              </Link>
              <Link
                to="/terms"
                className="font-body text-xs tracking-wider text-white/50 hover:text-[#1E90FF] transition-colors uppercase"
              >
                TERMS
              </Link>
            </nav>
            <div className="flex items-center gap-5">
              <a
                href="#"
                className="text-white/40 hover:text-[#1E90FF] transition-colors"
                aria-label="Facebook"
              >
                <Facebook className="h-4 w-4" />
              </a>
              <a
                href="#"
                className="text-white/40 hover:text-[#1E90FF] transition-colors"
                aria-label="Twitter"
              >
                <Twitter className="h-4 w-4" />
              </a>
              <a
                href="#"
                className="text-white/40 hover:text-[#1E90FF] transition-colors"
                aria-label="LinkedIn"
              >
                <Linkedin className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Scroll to Top Button */}
          <div className="flex items-center justify-center pt-8 border-t border-white/5">
            <button
              onClick={scrollToTop}
              className="text-white/30 hover:text-[#1E90FF] transition-colors"
              aria-label="Scroll to top"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
          </div>

          <div className="text-center pt-8">
            <p className="font-body text-xs text-white/30">
              Copyright © 2026 Gubernator, Inc. All rights reserved.
            </p>
          </div>
        </div>
      </footer>

      {/* Scroll to Top Button - Floating */}
      {showScrollTop && (
        <button
          onClick={scrollToTop}
          className="fixed bottom-8 right-8 z-50 p-4 bg-[#1E90FF] hover:bg-[#1E90FF]/90 text-white rounded-full shadow-lg shadow-[#1E90FF]/30 hover:shadow-[#1E90FF]/50 transition-all duration-300 backdrop-blur-sm"
          aria-label="Scroll to top"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      )}
    </div>
  );
};

export default Landing;

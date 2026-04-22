import React, { useState, useEffect } from "react";
import {
  AlertTriangle,
  Activity,
  TrendingUp,
  TrendingDown,
  Minus,
  Radio,
  Globe,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Flame,
  Waves,
  MessageCircle,
  Newspaper,
} from "lucide-react";
import intelligenceApi from "@/api/intelligence";

interface EarthquakeAlert {
  magnitude: number;
  place: string;
  tsunami: boolean;
  time: number;
}

interface RiskAlert {
  title: string;
  subreddit: string;
  risk_keywords: string[];
  url: string;
}

interface SentimentData {
  overall_sentiment: string;
  overall_score: number;
  total_posts: number;
  risk_alerts: RiskAlert[];
  sentiment_breakdown: {
    positive: number;
    negative: number;
    neutral: number;
  };
}

interface SystemHealth {
  scheduler: {
    running: boolean;
    uptime_seconds: number;
    active_pollers: number;
  };
}

const LiveIntelligenceBar = () => {
  const [earthquakes, setEarthquakes] = useState<EarthquakeAlert[]>([]);
  const [sentiment, setSentiment] = useState<SentimentData | null>(null);
  const [systemHealth, setSystemHealth] = useState<SystemHealth | null>(null);
  const [newsCount, setNewsCount] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [quakeRes, sentimentRes, healthRes, newsRes] = await Promise.allSettled([
        intelligenceApi.getEarthquakes(5),
        intelligenceApi.getSocialSentiment(),
        intelligenceApi.getSystemStatus(),
        intelligenceApi.getNews("shipping", 5),
      ]);

      if (quakeRes.status === "fulfilled") {
        setEarthquakes(quakeRes.value.data || []);
      }
      if (sentimentRes.status === "fulfilled") {
        setSentiment(sentimentRes.value.data);
      }
      if (healthRes.status === "fulfilled") {
        setSystemHealth(healthRes.value.data);
      }
      if (newsRes.status === "fulfilled") {
        const news = newsRes.value.data;
        setNewsCount(Array.isArray(news) ? news.length : 0);
      }
    } catch (err) {
      console.error("Intelligence bar fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5 * 60 * 1000); // Refresh every 5 min
    return () => clearInterval(interval);
  }, []);

  const tsunamiAlerts = earthquakes.filter((q) => q.tsunami);
  const sentimentIcon =
    sentiment?.overall_sentiment === "positive" ? (
      <TrendingUp className="h-3 w-3 text-green-400" />
    ) : sentiment?.overall_sentiment === "negative" ? (
      <TrendingDown className="h-3 w-3 text-red-400" />
    ) : (
      <Minus className="h-3 w-3 text-muted-foreground" />
    );

  const sentimentColor =
    sentiment?.overall_sentiment === "positive"
      ? "text-green-400"
      : sentiment?.overall_sentiment === "negative"
      ? "text-red-400"
      : "text-muted-foreground";

  const formatUptime = (seconds: number) => {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
    return `${Math.round(seconds / 3600)}h`;
  };

  return (
    <div className="bg-card/80 backdrop-blur-sm border-b border-border">
      {/* Compact Bar */}
      <div className="h-8 px-4 flex items-center justify-between">
        <div className="flex items-center gap-4 text-[10px]">
          {/* System Status */}
          <div className="flex items-center gap-1.5">
            <div
              className={`w-1.5 h-1.5 rounded-full ${
                systemHealth?.scheduler?.running
                  ? "bg-green-400 animate-pulse"
                  : "bg-red-400"
              }`}
            />
            <span className="text-muted-foreground">
              {systemHealth?.scheduler?.running ? "LIVE" : "OFFLINE"}
            </span>
            {systemHealth?.scheduler && (
              <span className="text-muted-foreground/60">
                {systemHealth.scheduler.active_pollers} pollers •{" "}
                {formatUptime(systemHealth.scheduler.uptime_seconds)}
              </span>
            )}
          </div>

          {/* Separator */}
          <div className="w-px h-3 bg-border" />

          {/* Earthquake Alerts */}
          <div className="flex items-center gap-1.5">
            <Waves className="h-3 w-3 text-orange-400" />
            <span className="text-muted-foreground">
              {earthquakes.length} quakes
            </span>
            {tsunamiAlerts.length > 0 && (
              <span className="px-1 py-0.5 bg-red-500/20 text-red-400 rounded text-[9px] font-bold animate-pulse flex items-center gap-1">
                <AlertTriangle className="h-2.5 w-2.5" /> {tsunamiAlerts.length} TSUNAMI
              </span>
            )}
          </div>

          {/* Separator */}
          <div className="w-px h-3 bg-border" />

          {/* Social Sentiment */}
          <div className="flex items-center gap-1.5">
            <MessageCircle className="h-3 w-3 text-blue-400" />
            <span className={sentimentColor}>
              {sentiment?.overall_sentiment?.toUpperCase() || "—"}
            </span>
            {sentimentIcon}
            <span className="text-muted-foreground/60">
              {sentiment?.total_posts || 0} posts
            </span>
          </div>

          {/* Separator */}
          <div className="w-px h-3 bg-border" />

          {/* News */}
          <div className="flex items-center gap-1.5">
            <Newspaper className="h-3 w-3 text-primary/70" />
            <span className="text-muted-foreground">
              {newsCount} articles
            </span>
          </div>
        </div>

        {/* Right side */}
        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            className="p-1 rounded hover:bg-muted/50 transition-colors"
            title="Refresh data"
          >
            <RefreshCw
              className={`h-3 w-3 text-muted-foreground ${
                isLoading ? "animate-spin" : ""
              }`}
            />
          </button>
          <button
            onClick={() => setExpanded(!expanded)}
            className="p-1 rounded hover:bg-muted/50 transition-colors"
          >
            {expanded ? (
              <ChevronUp className="h-3 w-3 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-3 w-3 text-muted-foreground" />
            )}
          </button>
        </div>
      </div>

      {/* Expanded Details */}
      {expanded && (
        <div className="px-4 pb-3 grid grid-cols-3 gap-3 border-t border-border/50 pt-3">
          {/* Earthquake Column */}
          <div>
            <h4 className="text-[10px] font-heading text-primary mb-2 flex items-center gap-1">
              <Waves className="h-3 w-3" /> Recent Earthquakes
            </h4>
            {earthquakes.length > 0 ? (
              <ul className="space-y-1.5">
                {earthquakes.slice(0, 4).map((q, i) => (
                  <li
                    key={i}
                    className={`text-[10px] p-1.5 rounded ${
                      q.tsunami
                        ? "bg-red-500/10 border border-red-500/20"
                        : "bg-muted/30"
                    }`}
                  >
                    <span className="font-bold text-foreground">
                      M{q.magnitude}
                    </span>{" "}
                    <span className="text-muted-foreground">{q.place}</span>
                    {q.tsunami && (
                      <span className="ml-1 text-red-400 font-bold flex items-center gap-1 inline-flex">
                        <AlertTriangle className="h-2 w-2" /> TSUNAMI
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[10px] text-muted-foreground italic">
                No significant earthquakes
              </p>
            )}
          </div>

          {/* Sentiment Column */}
          <div>
            <h4 className="text-[10px] font-heading text-primary mb-2 flex items-center gap-1">
              <MessageCircle className="h-3 w-3" /> Social Sentiment
            </h4>
            {sentiment ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  {sentimentIcon}
                  <span className={`text-xs font-bold ${sentimentColor}`}>
                    {sentiment.overall_sentiment.toUpperCase()}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    ({sentiment.overall_score > 0 ? "+" : ""}{sentiment.overall_score})
                  </span>
                </div>
                {sentiment.sentiment_breakdown && (
                  <div className="flex gap-3 text-[10px]">
                    <span className="text-green-400">
                      ↑ {sentiment.sentiment_breakdown.positive}
                    </span>
                    <span className="text-muted-foreground">
                      — {sentiment.sentiment_breakdown.neutral}
                    </span>
                    <span className="text-red-400">
                      ↓ {sentiment.sentiment_breakdown.negative}
                    </span>
                  </div>
                )}
                {sentiment.risk_alerts?.length > 0 && (
                  <div className="mt-1">
                    <span className="text-[9px] text-orange-400 font-bold">
                      RISK SIGNALS:
                    </span>
                    {sentiment.risk_alerts.slice(0, 2).map((alert, i) => (
                      <p key={i} className="text-[10px] text-muted-foreground truncate">
                        • {alert.title}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[10px] text-muted-foreground italic">
                No sentiment data yet
              </p>
            )}
          </div>

          {/* System Health Column */}
          <div>
            <h4 className="text-[10px] font-heading text-primary mb-2 flex items-center gap-1">
              <Activity className="h-3 w-3" /> System Health
            </h4>
            {systemHealth ? (
              <div className="space-y-1.5 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <span className={systemHealth.scheduler.running ? "text-green-400" : "text-red-400"}>
                    {systemHealth.scheduler.running ? "● Running" : "● Stopped"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Active Pollers</span>
                  <span className="text-foreground">
                    {systemHealth.scheduler.active_pollers}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Uptime</span>
                  <span className="text-foreground">
                    {formatUptime(systemHealth.scheduler.uptime_seconds)}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-[10px] text-muted-foreground italic">
                Connecting to backend...
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LiveIntelligenceBar;

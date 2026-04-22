import React, { useEffect, useMemo, useState, useRef } from "react";

interface WindTimelineProps {
  controllerRef: React.MutableRefObject<any | null>;
  hours?: number;
  stepHours?: number;
  onTimeChange?: (isoTime: string) => void;
}

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

const WindTimeline: React.FC<WindTimelineProps> = ({ controllerRef, hours = 120, stepHours = 3, onTimeChange }) => {
  const steps = useMemo(() => {
    const now = new Date();
    const arr: string[] = [];
    for (let h = 0; h <= hours; h += stepHours) {
      const dt = new Date(now.getTime() + h * 3600 * 1000);
      // ISO-like label without seconds to keep it compact
      arr.push(`${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}T${pad(dt.getUTCHours())}:00Z`);
    }
    return arr;
  }, [hours, stepHours]);

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (playing) {
      timerRef.current = window.setInterval(() => {
        setIndex((i) => (i + 1) % steps.length);
      }, 1200);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [playing, steps.length]);

  // Notify controller of time change
  useEffect(() => {
    const t = steps[index];
    try {
      const ctrl = controllerRef?.current;
      if (ctrl) {
        // Try common method names for MapsGL controller
        if (typeof ctrl.setTime === "function") {
          ctrl.setTime(t);
        } else if (typeof (ctrl as any).setFrame === "function") {
          (ctrl as any).setFrame(t);
        } else if (typeof (ctrl as any).setDate === "function") {
          (ctrl as any).setDate(new Date(t));
        } else if (typeof (ctrl as any).setForecastHour === "function") {
          // some SDKs accept numeric offset; try to derive
          (ctrl as any).setForecastHour(index * stepHours);
        }
      }
    } catch (e) {
      // swallow - non-critical UI feature
      // eslint-disable-next-line no-console
      console.warn("WindTimeline: controller time set failed", e);
    }
    // Notify external consumer (e.g., fetch velocity frames)
    try {
      if (onTimeChange) onTimeChange(t);
    } catch (e) {
      console.warn("WindTimeline: onTimeChange handler failed", e);
    }
  }, [index, steps, controllerRef, stepHours]);

  const onSeek = (v: number) => {
    setIndex(Math.max(0, Math.min(steps.length - 1, Math.round(v))));
  };

  return (
    <div className="absolute left-1/2 -translate-x-1/2 bottom-4 z-[1100] w-[720px] max-w-[94%]">
      <div className="bg-card/85 backdrop-blur-sm border border-border rounded-lg p-2 shadow-lg flex items-center gap-3">
        <button
          onClick={() => setPlaying((p) => !p)}
          className="w-10 h-10 rounded-md flex items-center justify-center bg-muted hover:bg-muted/80"
          title={playing ? "Pause" : "Play"}
        >
          {playing ? "⏸" : "▶️"}
        </button>
        <button
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          className="w-8 h-8 rounded-md bg-muted/80"
        >
          ◀
        </button>
        <button
          onClick={() => setIndex((i) => Math.min(steps.length - 1, i + 1))}
          className="w-8 h-8 rounded-md bg-muted/80"
        >
          ▶
        </button>
        <div className="flex-1">
          <input
            type="range"
            min={0}
            max={steps.length - 1}
            value={index}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="w-full"
          />
          <div className="text-xs text-muted-foreground mt-1 text-center">{steps[index]}</div>
        </div>
      </div>
    </div>
  );
};

export default WindTimeline;


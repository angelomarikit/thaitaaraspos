"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { manilaDateKey, rangeForPreset } from "@/lib/pos/manila";
import type { DatePreset, ResolvedRange } from "@/lib/pos/types";
import { PosButton, cn } from "@/components/pos/ui";

const PRESETS: { id: DatePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "custom", label: "Custom" },
];

interface DateRangeContextValue {
  range: ResolvedRange;
  preset: DatePreset;
  setPreset: (preset: DatePreset) => void;
  draftFrom: string;
  draftTo: string;
  setDraftFrom: (value: string) => void;
  setDraftTo: (value: string) => void;
  applyCustom: () => void;
  customError: string | null;
}

const DateRangeContext = createContext<DateRangeContextValue | null>(null);

export function DateRangeProvider({ children }: { children: React.ReactNode }) {
  const today = manilaDateKey(new Date());
  const [preset, setPresetState] = useState<DatePreset>("today");
  const [appliedFrom, setAppliedFrom] = useState(today);
  const [appliedTo, setAppliedTo] = useState(today);
  const [draftFrom, setDraftFrom] = useState(today);
  const [draftTo, setDraftTo] = useState(today);
  const [customError, setCustomError] = useState<string | null>(null);

  const range = useMemo(() => {
    const resolved = rangeForPreset(
      preset,
      new Date(),
      preset === "custom" ? { from: appliedFrom, to: appliedTo } : undefined,
    );
    if ("error" in resolved) return rangeForPreset("today", new Date()) as ResolvedRange;
    return resolved;
  }, [appliedFrom, appliedTo, preset]);

  function setPreset(next: DatePreset) {
    setPresetState(next);
    setCustomError(null);
  }

  function applyCustom() {
    const resolved = rangeForPreset("custom", new Date(), { from: draftFrom, to: draftTo });
    if ("error" in resolved) {
      setCustomError(resolved.error);
      return;
    }
    setCustomError(null);
    setAppliedFrom(draftFrom);
    setAppliedTo(draftTo);
    setPresetState("custom");
  }

  return (
    <DateRangeContext.Provider
      value={{
        range,
        preset,
        setPreset,
        draftFrom,
        draftTo,
        setDraftFrom,
        setDraftTo,
        applyCustom,
        customError,
      }}
    >
      {children}
    </DateRangeContext.Provider>
  );
}

export function useDateRange() {
  const value = useContext(DateRangeContext);
  if (!value) throw new Error("useDateRange must be used within DateRangeProvider");
  return value;
}

export function DateRangeBar() {
  const rangeState = useDateRange();
  return (
    <div className="rounded-xl border border-line bg-white p-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Sales dates">
        {PRESETS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={rangeState.preset === item.id}
            onClick={() => rangeState.setPreset(item.id)}
            className={cn(
              "min-h-11 rounded-lg px-3 text-sm font-semibold",
              rangeState.preset === item.id ? "bg-violet text-white" : "bg-soft text-plum",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      {rangeState.preset === "custom" ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="text-sm font-medium">
            Start date
            <input
              type="date"
              value={rangeState.draftFrom}
              onChange={(event) => rangeState.setDraftFrom(event.target.value)}
              className="pos-input mt-1"
            />
          </label>
          <label className="text-sm font-medium">
            End date
            <input
              type="date"
              value={rangeState.draftTo}
              onChange={(event) => rangeState.setDraftTo(event.target.value)}
              className="pos-input mt-1"
            />
          </label>
          <PosButton onClick={rangeState.applyCustom}>Apply dates</PosButton>
        </div>
      ) : null}
      {rangeState.customError ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-magenta">
          {rangeState.customError}
        </p>
      ) : null}
      <p className="mt-3 text-xs text-muted">{rangeState.range.label}</p>
    </div>
  );
}

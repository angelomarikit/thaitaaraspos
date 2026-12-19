import type { DatePreset, ResolvedRange } from "@/lib/pos/types";

export const MANILA = "Asia/Manila";

interface ManilaParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: string;
}

export function manilaParts(date: Date): ManilaParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: MANILA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  let hour = Number(get("hour"));
  if (hour === 24) hour = 0;
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour,
    minute: Number(get("minute")),
    weekday: get("weekday"),
  };
}

/** Midnight at the start of the Manila calendar day, plus a day offset. */
export function manilaMidnight(now: Date, dayOffset = 0): Date {
  const parts = manilaParts(now);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day + dayOffset, -8, 0, 0, 0));
}

export function manilaMonthStart(now: Date, monthOffset = 0): Date {
  const parts = manilaParts(now);
  return new Date(Date.UTC(parts.year, parts.month - 1 + monthOffset, 1, -8, 0, 0, 0));
}

export function manilaDateKey(date: Date): string {
  const parts = manilaParts(date);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function manilaWeekStart(now: Date): Date {
  const parts = manilaParts(now);
  const index: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = index[parts.weekday] ?? 1;
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  return manilaMidnight(now, mondayOffset);
}

export function parseManilaDateKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, -8, 0, 0, 0));
  const parts = manilaParts(date);
  if (parts.year !== year || parts.month !== month || parts.day !== day) return null;
  return date;
}

/** Interpret a datetime-local value as Asia/Manila wall time. */
export function fromManilaLocalInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const date = new Date(Date.UTC(year, month - 1, day, hour - 8, minute, 0, 0));
  const parts = manilaParts(date);
  if (parts.year !== year || parts.month !== month || parts.day !== day || parts.hour !== hour || parts.minute !== minute) {
    return null;
  }
  return date;
}

export function toManilaLocalInput(date: Date): string {
  const parts = manilaParts(date);
  const month = String(parts.month).padStart(2, "0");
  const day = String(parts.day).padStart(2, "0");
  const hour = String(parts.hour).padStart(2, "0");
  const minute = String(parts.minute).padStart(2, "0");
  return `${parts.year}-${month}-${day}T${hour}:${minute}`;
}

export function formatManilaDate(date: Date): string {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: MANILA,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatManilaDateTime(date: Date): string {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: MANILA,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatManilaTime(date: Date): string {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: MANILA,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function rangeLabel(preset: DatePreset, start: Date, endInclusive: Date): string {
  const from = formatManilaDate(start);
  const to = formatManilaDate(endInclusive);
  const span = from === to ? from : `${from} – ${to}`;
  const names: Record<DatePreset, string> = {
    today: "Today",
    yesterday: "Yesterday",
    week: "This week",
    month: "This month",
    custom: "Custom",
  };
  return `${names[preset]} · ${span} · Asia/Manila`;
}

export function rangeForPreset(
  preset: DatePreset,
  now: Date,
  custom?: { from: string; to: string },
): ResolvedRange | { error: string } {
  if (preset === "custom") {
    const fromDate = custom ? parseManilaDateKey(custom.from) : null;
    const toDate = custom ? parseManilaDateKey(custom.to) : null;
    if (!fromDate || !toDate) return { error: "Choose both a start date and an end date." };
    if (fromDate.getTime() > toDate.getTime()) {
      return { error: "The start date must be on or before the end date." };
    }
    const end = new Date(toDate.getTime() + 24 * 60 * 60 * 1000);
    return {
      preset,
      start: fromDate,
      end,
      from: custom!.from,
      to: custom!.to,
      label: rangeLabel(preset, fromDate, toDate),
    };
  }

  let start: Date;
  let end: Date;
  if (preset === "today") {
    start = manilaMidnight(now, 0);
    end = manilaMidnight(now, 1);
  } else if (preset === "yesterday") {
    start = manilaMidnight(now, -1);
    end = manilaMidnight(now, 0);
  } else if (preset === "week") {
    start = manilaWeekStart(now);
    end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  } else {
    start = manilaMonthStart(now, 0);
    end = manilaMonthStart(now, 1);
  }

  const inclusiveEnd = new Date(end.getTime() - 60 * 1000);
  return {
    preset,
    start,
    end,
    from: manilaDateKey(start),
    to: manilaDateKey(inclusiveEnd),
    label: rangeLabel(preset, start, inclusiveEnd),
  };
}

export function inRange(iso: string, range: ResolvedRange): boolean {
  const time = new Date(iso).getTime();
  return time >= range.start.getTime() && time < range.end.getTime();
}

export function minutesFromMidnight(now: Date, dayOffset: number, minutes: number): string {
  return new Date(manilaMidnight(now, dayOffset).getTime() + minutes * 60_000).toISOString();
}

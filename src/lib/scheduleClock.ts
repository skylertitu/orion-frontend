export interface ScheduleWindow {
  start: string; // HH:MM
  end: string; // HH:MM
}

export type ScheduleTimezoneId =
  | "America/Guayaquil"
  | "America/New_York"
  | "Europe/London"
  | "UTC";

export const TIMEZONE_OPTIONS: Array<{
  id: ScheduleTimezoneId;
  label: string;
  short: string;
}> = [
  { id: "America/Guayaquil", label: "Ecuador (UTC-5)", short: "EC" },
  { id: "America/New_York", label: "Nueva York (ET)", short: "NY" },
  { id: "Europe/London", label: "Londres (UK)", short: "LDN" },
  { id: "UTC", label: "UTC Universal", short: "UTC" },
];

export interface SessionPreset {
  id: string;
  label: string;
  timezone: ScheduleTimezoneId;
  windows: ScheduleWindow[];
  days: number[];
  autoCloseAt?: string;
}

export const SESSION_PRESETS: SessionPreset[] = [
  {
    id: "oro_ec",
    label: "Oro EC",
    timezone: "America/Guayaquil",
    windows: [
      { start: "00:00", end: "10:00" },
      { start: "13:00", end: "16:00" },
    ],
    days: [1, 2, 3, 4, 5],
    autoCloseAt: "16:00",
  },
  {
    id: "ny",
    label: "Nueva York",
    timezone: "America/New_York",
    windows: [{ start: "08:00", end: "12:00" }],
    days: [1, 2, 3, 4, 5],
    autoCloseAt: "12:00",
  },
  {
    id: "london",
    label: "Londres",
    timezone: "Europe/London",
    windows: [{ start: "08:00", end: "12:00" }],
    days: [1, 2, 3, 4, 5],
  },
  {
    id: "asia",
    label: "Asia",
    timezone: "America/Guayaquil",
    windows: [{ start: "19:00", end: "02:00" }],
    days: [0, 1, 2, 3, 4],
  },
  {
    id: "24_7",
    label: "24/7",
    timezone: "UTC",
    windows: [{ start: "00:00", end: "24:00" }],
    days: [0, 1, 2, 3, 4, 5, 6],
  },
];

export function parseHmToSeconds(hm: string): number | null {
  const m = (hm || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 24 || mm < 0 || mm > 59) {
    return null;
  }
  if (hh === 24 && mm > 0) return null;
  return (hh * 60 + mm) * 60;
}

export function formatCountdown(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function tzShortLabel(tz: string): string {
  return TIMEZONE_OPTIONS.find((t) => t.id === tz)?.short || "UTC";
}

export interface LiveScheduleStatus {
  clockText: string;
  tzShort: string;
  inSession: boolean;
  countdownLabel: string;
  countdownText: string;
}

function zonedParts(nowMs: number, tz: string) {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const parts = fmt.formatToParts(new Date(nowMs));
    const map: Record<string, string> = {};
    for (const p of parts) map[p.type] = p.value;
    const wkMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const h = Number(map.hour) % 24;
    const m = Number(map.minute) || 0;
    const s = Number(map.second) || 0;
    return {
      weekday: wkMap[map.weekday] ?? new Date(nowMs).getUTCDay(),
      h,
      m,
      s,
      secOfDay: h * 3600 + m * 60 + s,
    };
  } catch {
    const d = new Date(nowMs);
    const h = d.getUTCHours();
    const m = d.getUTCMinutes();
    const s = d.getUTCSeconds();
    return {
      weekday: d.getUTCDay(),
      h,
      m,
      s,
      secOfDay: h * 3600 + m * 60 + s,
    };
  }
}

export function computeLiveScheduleStatus(
  nowMs: number,
  timezone: string,
  windows: ScheduleWindow[],
  activeDays: number[]
): LiveScheduleStatus {
  const p = zonedParts(nowMs, timezone);
  const clockText = `${String(p.h).padStart(2, "0")}:${String(p.m).padStart(2, "0")}:${String(
    p.s
  ).padStart(2, "0")}`;
  const tzShort = tzShortLabel(timezone);

  const parsed = windows
    .map((w) => ({
      s: parseHmToSeconds(w.start),
      e: parseHmToSeconds(w.end),
    }))
    .filter((w): w is { s: number; e: number } => w.s !== null && w.e !== null);

  if (parsed.length === 0 || activeDays.length === 0) {
    return {
      clockText,
      tzShort,
      inSession: false,
      countdownLabel: "Sin ventanas",
      countdownText: "--:--:--",
    };
  }

  const dayActive = activeDays.includes(p.weekday);
  if (dayActive) {
    for (const w of parsed) {
      if (w.s === w.e || (w.s === 0 && w.e === 86400)) {
        return {
          clockText,
          tzShort,
          inSession: true,
          countdownLabel: "Activa",
          countdownText: "24h",
        };
      }
      if (w.s < w.e && p.secOfDay >= w.s && p.secOfDay < w.e) {
        return {
          clockText,
          tzShort,
          inSession: true,
          countdownLabel: "Cierra en",
          countdownText: formatCountdown(w.e - p.secOfDay),
        };
      }
      if (w.s > w.e && (p.secOfDay >= w.s || p.secOfDay < w.e)) {
        const rem = p.secOfDay >= w.s ? 86400 - p.secOfDay + w.e : w.e - p.secOfDay;
        return {
          clockText,
          tzShort,
          inSession: true,
          countdownLabel: "Cierra en",
          countdownText: formatCountdown(rem),
        };
      }
    }
  }

  // Calcular cuánto falta para la próxima apertura (buscando en los próximos 7 días)
  let minWaitSec = Number.POSITIVE_INFINITY;
  for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
    const checkDay = (p.weekday + dayOffset) % 7;
    if (!activeDays.includes(checkDay)) continue;
    for (const w of parsed) {
      const startSec = dayOffset * 86400 + w.s;
      const diff = startSec - p.secOfDay;
      if (diff > 0 && diff < minWaitSec) {
        minWaitSec = diff;
      }
    }
    if (Number.isFinite(minWaitSec)) break;
  }

  return {
    clockText,
    tzShort,
    inSession: false,
    countdownLabel: "Abre en",
    countdownText: Number.isFinite(minWaitSec) ? formatCountdown(minWaitSec) : "--:--:--",
  };
}

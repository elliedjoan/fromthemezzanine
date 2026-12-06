export type View = "Day" | "Week" | "Month";
export type Task = {
  id: string;
  title: string;
  date: string;
  completed: string | null;
  daily?: { until?: string; skipped?: string[] };
  dayTitle?: string;
  seriesId?: string;
};
export function tasksOnDate(tasks: Task[], date: string): Task[] {
  const scheduled = tasks.filter(
    (task) => task.date === date && !task.daily?.skipped?.includes(date),
  );
  const savedSeries = new Set(scheduled.map((task) => task.seriesId));
  for (const template of tasks) {
    if (
      !template.daily ||
      template.date >= date ||
      (template.daily.until && date > template.daily.until) ||
      template.daily.skipped?.includes(date) ||
      savedSeries.has(template.id)
    )
      continue;
    scheduled.push({
      id: template.id + "/" + date,
      title: template.title,
      date,
      completed: null,
      seriesId: template.id,
    });
  }
  return scheduled;
}
export type EventItem = {
  id: string;
  title: string;
  date: string;
  time: string;
  end: string;
  weekly: boolean;
  attendedDates?: string[];
};
export const flowLevels = [
  "No bleeding",
  "Spotting",
  "Light",
  "Medium",
  "Heavy",
] as const;
export type DailyEntry = {
  activity?: string;
  minutes?: number;
  period?: (typeof flowLevels)[number];
  weight?: number;
};
export type DailyEntries = Record<string, DailyEntry>;
export type CalendarData = {
  tasks: Task[];
  events: EventItem[];
  dailyEntries?: DailyEntries;
};
export type Todo = {
  id: string;
  title: string;
  done: boolean;
  archived: boolean;
};
export type Signal = {
  id: string;
  title: string;
  date: string;
  source: string;
  note: string;
};
export type MapNode = {
  id: string;
  parent: string | null;
  title: string;
  note: string;
  likelihood: string;
  x: number;
  y: number;
};
export type Decision = {
  id: string;
  kind: "Decision" | "Goal";
  nodes: MapNode[];
};
export type SectionName =
  "calendar" | "todos" | "signals" | "maps" | "projects";
export type Save = (name: SectionName, value: unknown) => Promise<boolean>;
export const zone = "Europe/Malta";
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const day = (date: string) => new Date(date + "T12:00:00Z");
export const iso = (value: Date) => value.toISOString().slice(0, 10);
export function offset(date: string, n: number) {
  const d = day(date);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
export const monday = (date: string) =>
  offset(date, -((day(date).getUTCDay() + 6) % 7));
export function monthOffset(date: string, n: number) {
  const d = day(date);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(last, d.getUTCDate()));
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d);
}
export const fmt = (date: string, options: Intl.DateTimeFormatOptions) =>
  day(date).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
export const occurs = (e: EventItem, date: string) =>
  e.date === date ||
  (e.weekly &&
    date > e.date &&
    day(date).getUTCDay() === day(e.date).getUTCDay());
export const uid = () => crypto.randomUUID();
export function safeLink(input: string) {
  try {
    const u = new URL(input);
    if (["http:", "https:"].includes(u.protocol)) return u.href;
  } catch {}
  return "";
}
export async function api(op: string, body?: unknown, path = "/api/dashboard") {
  const res = await fetch(path + "?op=" + encodeURIComponent(op), {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(payload.error || "Please try again."), {
      status: res.status,
    });
  return payload;
}

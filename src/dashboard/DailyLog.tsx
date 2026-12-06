import { useState } from "react";
import { ChartNoAxesCombined, Download, Flame } from "lucide-react";
import {
  flowLevels,
  fmt,
  offset,
  today,
  type DailyEntries,
  type DailyEntry,
} from "./model";
import { Modal } from "./ui";
import "./daily-log.css";

type Field = "activity" | "period" | "weight";
const emptyEntries: DailyEntries = {};
const shortDate = (date: string) =>
  fmt(date, { day: "numeric", month: "short" });
const quantity = (n: number) =>
  n.toLocaleString("en-GB", { maximumFractionDigits: 2 });
const activitySummary = ({ activity, minutes }: DailyEntry) =>
  [activity, minutes === undefined ? "" : quantity(minutes) + " min"]
    .filter(Boolean)
    .join(" · ");

function Uterus() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 8c0-2 1.4-3 3-3 2.4 0 2.9 2 6 2s3.6-2 6-2c1.6 0 3 1 3 3M7 5c0 3.8 1.1 5.2 2.9 7.4 1.4 1.8 1.5 3.4 1.5 6.6m5.6-14c0 3.8-1.1 5.2-2.9 7.4-1.4 1.8-1.5 3.4-1.5 6.6" />
      <ellipse cx="3" cy="10" rx="1.7" ry="2" />
      <ellipse cx="21" cy="10" rx="1.7" ry="2" />
    </svg>
  );
}
function BathroomScale() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M7.5 9.5a5 5 0 0 1 9 0M12 11l1.5-2" />
    </svg>
  );
}

export function dailyLogFields(entry: DailyEntry) {
  return [
    {
      field: "activity",
      label: "Activity",
      Icon: Flame,
      value: activitySummary(entry),
    },
    { field: "period", label: "Period", Icon: Uterus, value: entry.period },
    {
      field: "weight",
      label: "Weight",
      Icon: BathroomScale,
      value: entry.weight === undefined ? "" : quantity(entry.weight) + " kg",
    },
  ] as const;
}

function LogEditor({
  date,
  field,
  entry,
  save,
  close,
  busy,
}: {
  date: string;
  field: Field;
  entry: DailyEntry;
  save: (entry: DailyEntry) => Promise<boolean>;
  close: () => void;
  busy: boolean;
}) {
  const [error, setError] = useState("");
  return (
    <Modal title={"Daily log · " + shortDate(date)} close={close}>
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          const inputs = new FormData(e.currentTarget);
          const activity = String(inputs.get("activity")).trim();
          const minutes = inputs.get("minutes");
          const weight = inputs.get("weight");
          const period = flowLevels.find(
            (level) => level === inputs.get("period"),
          );
          setError("");
          const saved = await save({
            ...(activity && { activity }),
            ...(minutes !== "" && { minutes: Number(minutes) }),
            ...(period && { period }),
            ...(weight !== "" && { weight: Number(weight) }),
          });
          if (saved) close();
          else setError("Couldn’t save this log. Try again.");
        }}
      >
        <label>
          Activity
          <input
            autoFocus={field === "activity"}
            name="activity"
            defaultValue={entry.activity}
            maxLength={240}
            placeholder="e.g. Pilates, walk, or rest"
          />
        </label>
        <label>
          Activity minutes
          <input
            name="minutes"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            max={1440}
            defaultValue={entry.minutes}
          />
        </label>
        <label>
          Period
          <select
            autoFocus={field === "period"}
            name="period"
            defaultValue={entry.period ?? ""}
          >
            <option value="">Unlogged</option>
            {flowLevels.map((level) => (
              <option key={level}>{level}</option>
            ))}
          </select>
        </label>
        <label>
          Weight (kg)
          <input
            autoFocus={field === "weight"}
            name="weight"
            type="number"
            inputMode="decimal"
            min={0.01}
            step={0.01}
            defaultValue={entry.weight}
          />
        </label>
        <p className="log-help">Leave a field blank to clear it.</p>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button className="primary" disabled={busy}>
            Save daily log
          </button>
        </footer>
      </form>
    </Modal>
  );
}

function csvText(value: string) {
  // Keep free text inert when the CSV opens in a spreadsheet.
  const literal = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + literal.replaceAll('"', '""') + '"';
}

function exportEntries(rows: [string, DailyEntry][], from: string, to: string) {
  const csv = [
    "Date,Activity,Activity minutes,Period,Weight (kg)",
    ...rows.map(([date, entry]) =>
      [
        date,
        csvText(entry.activity ?? ""),
        entry.minutes ?? "",
        entry.period ?? "",
        entry.weight ?? "",
      ].join(","),
    ),
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv, "\r\n"], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "daily-log-" + from + "-to-" + to + ".csv";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function LogHistory({
  entries,
  close,
}: {
  entries: DailyEntries;
  close: () => void;
}) {
  const [to, setTo] = useState(today);
  const [from, setFrom] = useState(() => offset(today(), -29));
  const dates = Object.keys(entries).sort();
  const valid = !!from && !!to && from <= to;
  const rows = valid
    ? dates
        .filter((date) => date >= from && date <= to)
        .map((date) => [date, entries[date]] as [string, DailyEntry])
    : [];
  const activityDays = rows.filter(
    ([, entry]) => entry.activity !== undefined || entry.minutes !== undefined,
  ).length;
  const minutes = rows.reduce(
    (total, [, entry]) => total + (entry.minutes ?? 0),
    0,
  );
  const periodDays = rows.filter(
    ([, entry]) => entry.period && entry.period !== "No bleeding",
  ).length;
  const weights = rows.flatMap(([, entry]) =>
    entry.weight === undefined ? [] : [entry.weight],
  );
  const change =
    weights.length >= 2
      ? Math.round((weights.at(-1)! - weights[0]) * 100) / 100
      : undefined;
  return (
    <Modal title="Daily log history" close={close} className="log-history">
      <div className="log-range fields">
        <div className="pair">
          <label>
            From
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        <div className="log-history-actions">
          <button
            type="button"
            className="quiet"
            disabled={!dates.length}
            onClick={() => {
              setFrom(dates[0]);
              setTo(dates.at(-1)!);
            }}
          >
            All dates
          </button>
          <button
            type="button"
            className="primary"
            disabled={!rows.length}
            onClick={() => exportEntries(rows, from, to)}
          >
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>
      {rows.length ? (
        <>
          <dl className="log-stats">
            <div>
              <dt>Activity days logged</dt>
              <dd>{activityDays}</dd>
              <small>{quantity(minutes)} min logged</small>
            </div>
            <div>
              <dt>Period / spotting days</dt>
              <dd>{periodDays}</dd>
            </div>
            <div>
              <dt>Weight change</dt>
              <dd>
                {change === undefined
                  ? "—"
                  : (change > 0 ? "+" : "") + quantity(change) + " kg"}
              </dd>
              <small>
                {weights.length}{" "}
                {weights.length === 1 ? "weigh-in" : "weigh-ins"}
              </small>
            </div>
          </dl>
          <div
            className="log-table"
            tabIndex={0}
            role="region"
            aria-label="Daily log entries"
          >
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Activity</th>
                  <th>Period</th>
                  <th>Weight</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([date, entry]) => (
                  <tr key={date}>
                    <th scope="row">
                      <time dateTime={date}>
                        {fmt(date, { dateStyle: "medium" })}
                      </time>
                    </th>
                    <td>{activitySummary(entry) || "—"}</td>
                    <td>{entry.period ?? "—"}</td>
                    <td>
                      {entry.weight === undefined
                        ? "—"
                        : quantity(entry.weight) + " kg"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="empty small">
          {valid
            ? "No entries in this date range."
            : "Choose a valid date range."}
        </p>
      )}
    </Modal>
  );
}

export function DailyLog({
  date,
  entries = emptyEntries,
  save,
  busy,
}: {
  date: string;
  entries?: DailyEntries;
  save: (date: string, entry: DailyEntry) => Promise<boolean>;
  busy: boolean;
}) {
  const [editor, setEditor] = useState<{ date: string; field: Field } | null>(
    null,
  );
  const [history, setHistory] = useState(false);
  const entry = entries[date] ?? {};
  const rows = dailyLogFields(entry);
  return (
    <section className="daily-log" aria-label="Daily log">
      <header>
        <div>
          <h2>Daily log</h2>
          <p>
            {fmt(date, { weekday: "long", day: "numeric", month: "short" })}
          </p>
        </div>
        <button
          type="button"
          className="quiet"
          aria-label="Daily log history and export"
          onClick={() => setHistory(true)}
        >
          <ChartNoAxesCombined aria-hidden="true" /> History
        </button>
      </header>
      <div className="daily-log-values">
        {rows.map((row) => (
          <button
            key={row.field}
            type="button"
            onClick={() => setEditor({ date, field: row.field })}
          >
            <row.Icon aria-hidden="true" />
            <span>{row.label}</span>
            <small>{row.value || "Add"}</small>
          </button>
        ))}
      </div>
      {editor && (
        <LogEditor
          {...editor}
          entry={entries[editor.date] ?? {}}
          save={(entry) => save(editor.date, entry)}
          close={() => setEditor(null)}
          busy={busy}
        />
      )}
      {history && (
        <LogHistory entries={entries} close={() => setHistory(false)} />
      )}
    </section>
  );
}

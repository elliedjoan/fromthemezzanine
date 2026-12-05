import { useMemo, useState } from "react";
import {
  monday,
  monthOffset,
  offset,
  today,
  type CalendarData,
  type View,
} from "./model";

function activityTotals(
  data: CalendarData,
  start: string,
  end: string,
  asOf: string,
) {
  const activities = new Map<string, { title: string; dates: Set<string> }>();
  function record(title: string, date: string) {
    if (date > asOf) return;
    const label = title.trim().replace(/\s+/gu, " ");
    const key = label.normalize("NFKC").toLowerCase();
    if (!activities.has(key))
      activities.set(key, { title: label, dates: new Set() });
    activities.get(key)!.dates.add(date);
  }
  for (const task of data.tasks)
    if (task.completed) record(task.dayTitle ?? task.title, task.completed);
  for (const event of data.events) {
    for (const date of event.attendedDates ?? []) record(event.title, date);
  }

  const rows = [];
  for (const { title, dates } of activities.values()) {
    const ordered = [...dates].sort();
    let days = 0,
      best = 0;
    for (let first = 0; first < ordered.length;) {
      let next = first + 1;
      while (
        next < ordered.length &&
        ordered[next] === offset(ordered[next - 1], 1)
      )
        next++;
      // Qualify the entire run before clipping it at a week or month boundary.
      if (next - first >= 2) {
        const inPeriod = ordered
          .slice(first, next)
          .filter((d) => d >= start && d <= end).length;
        days += inPeriod;
        if (inPeriod) best = Math.max(best, next - first);
      }
      first = next;
    }
    if (days) rows.push({ title, days, best });
  }
  return rows.sort(
    (a, b) =>
      b.days - a.days || b.best - a.best || a.title.localeCompare(b.title),
  );
}

export function RunningTotals({
  data,
  date,
  view,
}: {
  data: CalendarData;
  date: string;
  view: View;
}) {
  const [allTime, setAllTime] = useState(false);
  const monthly = view === "Month";
  const start = monthly ? date.slice(0, 8) + "01" : monday(date);
  const end = monthly ? offset(monthOffset(start, 1), -1) : offset(start, 6);
  const asOf = today();
  const rows = useMemo(
    () =>
      activityTotals(data, allTime ? "" : start, allTime ? asOf : end, asOf),
    [data, allTime, start, end, asOf],
  );
  return (
    <section className="running-totals" aria-label="Running totals">
      <h2>Running totals</h2>
      <div className="seg totals-range" role="group" aria-label="Totals period">
        <button
          aria-label="Show calendar period totals"
          aria-pressed={!allTime}
          onClick={() => setAllTime(false)}
        >
          {monthly ? "Month" : "Week"}
        </button>
        <button aria-pressed={allTime} onClick={() => setAllTime(true)}>
          All time
        </button>
      </div>
      {rows.length ? (
        <table>
          <thead>
            <tr>
              <th>Activity</th>
              <th title="Days in qualifying streaks during this period">
                Days
              </th>
              <th title="Longest full streak touching this period">Best run</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.title}>
                <th scope="row">{row.title}</th>
                <td>{row.days}</td>
                <td>{row.best}d</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="empty small">
          Activities appear after two consecutive days.
        </p>
      )}
    </section>
  );
}

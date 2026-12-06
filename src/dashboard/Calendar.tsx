import { useEffect, useRef, useState } from "react";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Check,
  Repeat2,
  Pencil,
} from "lucide-react";
import {
  today,
  day,
  offset,
  monday,
  monthOffset,
  fmt,
  occurs,
  tasksOnDate,
  type Task,
  uid,
  type CalendarData,
  type DailyEntry,
  type EventItem,
  type Save,
  type View,
} from "./model";
import { IconButton, Modal, QuickAdd } from "./ui";
import { RunningTotals } from "./RunningTotals";
import { DailyLog, dailyLogFields } from "./DailyLog";
import { EditTask } from "./EditTask";
const views: View[] = ["Day", "Week", "Month"];
const hours = Array.from({ length: 24 }, (_, i) => i);
const hh = (n: number) => String(n).padStart(2, "0") + ":00";
const mins = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
export function Calendar({
  data,
  save,
  busy,
}: {
  data: CalendarData;
  save: Save;
  busy: boolean;
}) {
  const [date, setDate] = useState(today),
    [view, setView] = useState<View>("Week"),
    [edit, setEdit] = useState<EventItem | null>(null);
  const [error, setError] = useState(""),
    scroll = useRef<HTMLDivElement>(null);
  const [repeatDaily, setRepeatDaily] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const lastToday = useRef(today());
  useEffect(() => {
    const updateDay = () => {
      const current = today(),
        previous = lastToday.current;
      if (current !== previous) {
        lastToday.current = current;
        setDate((selected) => (selected === previous ? current : selected));
      }
    };
    const interval = window.setInterval(updateDay, 60000);
    window.addEventListener("focus", updateDay);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", updateDay);
    };
  }, []);
  const mobile = () => window.matchMedia("(max-width: 760px)").matches;
  const [small, setSmall] = useState(mobile);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 760px)");
    const resize = () => setSmall(q.matches);
    q.addEventListener("change", resize);
    return () => q.removeEventListener("change", resize);
  }, []);
  const week = Array.from({ length: 7 }, (_, i) => offset(monday(date), i)),
    days = view === "Day" || small ? [date] : week;
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 7 * 52;
  }, [view, small]);
  function navigate(n: number) {
    setDate(
      view === "Month"
        ? monthOffset(date, n)
        : offset(date, n * (view === "Week" ? 7 : 1)),
    );
  }
  function eventAt(d: string, h = 9) {
    setDate(d);
    setError("");
    setEdit({
      id: uid(),
      title: "",
      date: d,
      time: hh(h),
      end: h === 23 ? "23:59" : hh(h + 1),
      weekly: false,
    });
  }
  const write = (next: CalendarData) => save("calendar", next);
  function writeEntry(date: string, entry: DailyEntry) {
    const dailyEntries = { ...data.dailyEntries };
    if (Object.keys(entry).length) dailyEntries[date] = entry;
    else delete dailyEntries[date];
    return write({ ...data, dailyEntries });
  }
  const columns = {
    gridTemplateColumns: "54px repeat(" + days.length + ", minmax(0,1fr))",
  };
  const occurrenceDate = edit && occurs(edit, date) ? date : edit?.date;
  const chosen = tasksOnDate(data.tasks, date);
  function tick(task: Task) {
    const next = { ...task, completed: task.completed ? null : today() };
    const exists = data.tasks.some((x) => x.id === task.id);
    return write({
      ...data,
      tasks: exists
        ? data.tasks.map((x) => (x.id === task.id ? next : x))
        : [...data.tasks, next],
    });
  }
  async function addTask(title: string) {
    const match = chosen.find(
      (task) =>
        (task.dayTitle ?? task.title).trim().toLowerCase() ===
        title.toLowerCase(),
    );
    // Reuse the selected day's task or its series, keeping existing ticks.
    const repeatId = repeatDaily && match && (match.seriesId ?? match.id);
    const tasks = repeatId
      ? data.tasks.map((task) =>
          task.id === repeatId
            ? { ...task, daily: { ...task.daily, until: undefined } }
            : task,
        )
      : [
          ...data.tasks,
          {
            id: uid(),
            title,
            date,
            completed: null,
            ...(repeatDaily ? { daily: {} } : {}),
          },
        ];
    const saved = await write({ ...data, tasks });
    if (saved) setRepeatDaily(false);
    return saved;
  }
  const finished = data.tasks.filter(
    (t) => t.completed === date && t.date !== date,
  );
  const first = date.slice(0, 8) + "01",
    start = monday(first);
  const count =
    Math.ceil(
      (((day(first).getUTCDay() + 6) % 7) +
        day(offset(monthOffset(first, 1), -1)).getUTCDate()) /
        7,
    ) * 7;
  const heading =
    view === "Month"
      ? fmt(date, { month: "long" })
      : view === "Day"
        ? fmt(date, { weekday: "long", day: "numeric", month: "long" })
        : fmt(week[0], {
            day: "numeric",
            ...(week[0].slice(0, 7) !== week[6].slice(0, 7)
              ? { month: "short" }
              : {}),
          }) +
          " – " +
          fmt(week[6], { day: "numeric", month: "long" });
  return (
    <>
      <div className="page-title calendar-title">
        <div className="date-nav">
          <h1>
            {heading}{" "}
            <span className="heading-year">
              {(view === "Week" ? week[6] : date).slice(0, 4)}
            </span>
          </h1>
          <div className="arrows">
            <IconButton label="Previous period" onClick={() => navigate(-1)}>
              <ChevronLeft />
            </IconButton>
            <IconButton label="Next period" onClick={() => navigate(1)}>
              <ChevronRight />
            </IconButton>
          </div>
        </div>
        <div className="tools">
          <button onClick={() => setDate(today())}>Today</button>
          <div className="seg">
            {views.map((v) => (
              <button
                key={v}
                aria-pressed={v === view}
                onClick={() => setView(v)}
              >
                {v}
              </button>
            ))}
          </div>
          <button className="primary" onClick={() => eventAt(date)}>
            <Plus />
            Event
          </button>
        </div>
      </div>
      <div className="calendar-layout">
        {view === "Month" ? (
          <div className="month">
            <div className="month-days">
              {week.map((d) => (
                <span key={d}>{fmt(d, { weekday: "short" })}</span>
              ))}
            </div>
            <div className="month-grid">
              {Array.from({ length: count }, (_, i) => {
                const d = offset(start, i);
                const entry = data.dailyEntries?.[d];
                const logged = entry
                  ? dailyLogFields(entry).filter(({ value }) => value)
                  : [];
                return (
                  <button
                    key={d}
                    aria-label={fmt(d, { dateStyle: "full" })}
                    aria-description={
                      logged.length
                        ? logged
                            .map(({ label, value }) => label + ": " + value)
                            .join(". ")
                        : undefined
                    }
                    className={
                      (d.slice(0, 7) !== date.slice(0, 7) ? "outside " : "") +
                      (d === date ? "selected" : "")
                    }
                    onClick={() => {
                      setDate(d);
                      setView("Day");
                    }}
                  >
                    <span className={d === today() ? "today-number" : ""}>
                      {day(d).getUTCDate()}
                    </span>
                    {!!logged.length && (
                      <div className="month-log" aria-hidden="true">
                        {logged.map(({ field, label, Icon, value }) => (
                          <span key={field} title={label + ": " + value}>
                            <Icon />
                          </span>
                        ))}
                      </div>
                    )}
                    {data.events
                      .filter((e) => occurs(e, d))
                      .slice(0, 2)
                      .map((e) => (
                        <small key={e.id}>
                          {e.time} {e.title}
                        </small>
                      ))}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <section className="schedule" aria-label="Calendar schedule">
            {small && view === "Week" && (
              <div className="week-strip">
                {week.map((d) => (
                  <button
                    key={d}
                    aria-pressed={d === date}
                    onClick={() => setDate(d)}
                  >
                    {fmt(d, { weekday: "short" })}
                    <b>{day(d).getUTCDate()}</b>
                  </button>
                ))}
              </div>
            )}
            <div className="time-scroll" ref={scroll}>
              <div className="grid-head" style={columns}>
                <span className="tz" title="Europe/Malta">
                  MT
                </span>
                {days.map((d) => (
                  <button
                    key={d}
                    className={d === date ? "chosen" : ""}
                    aria-label={"Select " + d}
                    onClick={() => setDate(d)}
                  >
                    <small>{fmt(d, { weekday: "short" })}</small>
                    <b className={d === today() ? "today-number" : ""}>
                      {day(d).getUTCDate()}
                    </b>
                  </button>
                ))}
              </div>
              <div className="time-grid" style={columns}>
                <div className="hour-labels">
                  {hours.map((h) => (
                    <span key={h}>{hh(h)}</span>
                  ))}
                </div>
                {days.map((d) => (
                  <div
                    key={d}
                    className={"day-col " + (d === date ? "current" : "")}
                  >
                    {hours.map((h) => (
                      <button
                        className="slot"
                        key={h}
                        aria-label={"Add event " + d + " " + hh(h)}
                        onClick={() => eventAt(d, h)}
                      />
                    ))}
                    {data.events
                      .filter((e) => occurs(e, d))
                      .map((e, _, events) => {
                        const overlaps = events
                          .filter((o) => o.time < e.end && o.end > e.time)
                          .sort(
                            (a, b) =>
                              a.time.localeCompare(b.time) ||
                              a.id.localeCompare(b.id),
                          );
                        const index = overlaps.findIndex((o) => o.id === e.id);
                        return (
                          <button
                            key={e.id}
                            className="cal-event"
                            style={{
                              top: (mins(e.time) * 52) / 60,
                              height: Math.max(
                                18,
                                ((mins(e.end) - mins(e.time)) * 52) / 60 - 2,
                              ),
                              left:
                                "calc(" +
                                (100 * index) / overlaps.length +
                                "% + 2px)",
                              width:
                                "calc(" + 100 / overlaps.length + "% - 4px)",
                            }}
                            onClick={() => {
                              setDate(d);
                              setError("");
                              setEdit({ ...e });
                            }}
                          >
                            <span>
                              {e.time} {e.weekly && <Repeat2 size={12} />}
                              {e.attendedDates?.includes(d) && (
                                <Check size={12} aria-label="Attended" />
                              )}
                            </span>
                            {e.title}
                          </button>
                        );
                      })}
                  </div>
                ))}
              </div>
            </div>
            <div className="schedule-foot">
              <CalendarDays size={14} />
              Europe/Malta
            </div>
          </section>
        )}
        <aside className="calendar-side">
          {view !== "Month" && (
            <section className="checklist" aria-label="Daily checklist">
              <p className="subdate">
                {fmt(date, { weekday: "long", day: "numeric", month: "long" })}
              </p>
              <QuickAdd label="Add a task" add={addTask} />
              <label className="daily-option">
                <input
                  type="checkbox"
                  checked={repeatDaily}
                  onChange={(e) => setRepeatDaily(e.target.checked)}
                />{" "}
                Repeat daily
              </label>
              {chosen.map((t) => {
                const title = t.dayTitle ?? t.title;
                const template = t.seriesId
                  ? data.tasks.find((task) => task.id === t.seriesId)
                  : t;
                const repeating = template?.daily && !template.daily.until;
                const stopDate = date < today() ? today() : date;
                const repeatLabel = repeating
                  ? "Stop repeating after " +
                    fmt(stopDate, { dateStyle: "medium" })
                  : "Repeat daily";
                return (
                  <div className="task-row" key={t.id}>
                    <button
                      className={"tick " + (t.completed ? "checked" : "")}
                      aria-label={
                        (t.completed ? "Uncheck " : "Complete ") + title
                      }
                      aria-pressed={!!t.completed}
                      disabled={
                        !!(t.daily || t.seriesId) &&
                        t.date > today() &&
                        !t.completed
                      }
                      onClick={() => tick(t)}
                    >
                      {t.completed && <Check size={14} />}
                    </button>
                    <span className={t.completed ? "done" : ""}>
                      {title}
                      {t.completed && t.completed !== date && (
                        <small>
                          Completed {fmt(t.completed, { dateStyle: "medium" })}
                        </small>
                      )}
                    </span>
                    {template && !template.daily?.until && (
                      <button
                        className="icon repeat-task"
                        type="button"
                        aria-label={repeatLabel + " · " + title}
                        title={repeatLabel}
                        aria-pressed={!!repeating}
                        onClick={() =>
                          write({
                            ...data,
                            tasks: data.tasks.map((task) =>
                              task.id === template.id
                                ? {
                                    ...task,
                                    daily: {
                                      ...task.daily,
                                      until: repeating ? stopDate : undefined,
                                    },
                                  }
                                : task,
                            ),
                          })
                        }
                      >
                        <Repeat2 size={15} />
                      </button>
                    )}
                    <IconButton
                      label={"Edit task · " + title}
                      onClick={() => setEditingTask(t)}
                    >
                      <Pencil size={15} />
                    </IconButton>
                  </div>
                );
              })}
              {!chosen.length && (
                <p className="empty small">No tasks scheduled.</p>
              )}
              {!!finished.length && (
                <>
                  <h3>Completed this day</h3>
                  {finished.map((t) => (
                    <div className="task-row" key={t.id}>
                      <button
                        className="tick checked"
                        aria-label={
                          "Undo completion of " + (t.dayTitle ?? t.title)
                        }
                        onClick={() =>
                          write({
                            ...data,
                            tasks: data.tasks.map((x) =>
                              x.id === t.id ? { ...x, completed: null } : x,
                            ),
                          })
                        }
                      >
                        <Check size={14} />
                      </button>
                      <span>
                        {t.dayTitle ?? t.title}
                        <small>
                          Scheduled {fmt(t.date, { dateStyle: "medium" })}
                        </small>
                      </span>
                      <IconButton
                        label={
                          "Edit completed task · " + (t.dayTitle ?? t.title)
                        }
                        onClick={() => setEditingTask(t)}
                      >
                        <Pencil size={15} />
                      </IconButton>
                    </div>
                  ))}
                </>
              )}
            </section>
          )}
          <DailyLog
            date={date}
            entries={data.dailyEntries}
            save={writeEntry}
            busy={busy}
          />
          <RunningTotals key={view} data={data} date={date} view={view} />
        </aside>
      </div>
      {editingTask && (
        <EditTask
          task={editingTask}
          tasks={data.tasks}
          close={() => setEditingTask(null)}
          save={(tasks) => write({ ...data, tasks })}
        />
      )}
      {edit && (
        <Modal
          title={
            data.events.some((e) => e.id === edit.id)
              ? "Edit event"
              : "New event"
          }
          close={() => setEdit(null)}
        >
          <form
            className="fields"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!edit.title.trim() || edit.end <= edit.time) {
                setError("Enter a title and an end time after the start.");
                return;
              }
              const next = { ...edit, title: edit.title.trim() };
              if (
                await write({
                  ...data,
                  events: [
                    ...data.events.filter((x) => x.id !== edit.id),
                    next,
                  ],
                })
              ) {
                setDate(occurrenceDate || edit.date);
                setEdit(null);
              }
            }}
          >
            <label>
              Title
              <input
                autoFocus
                required
                maxLength={240}
                value={edit.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
            </label>
            <label>
              {edit.weekly ? "Series start" : "Date"}
              <input
                type="date"
                required
                value={edit.date}
                onChange={(e) => setEdit({ ...edit, date: e.target.value })}
              />
            </label>
            <div className="pair">
              {(["time", "end"] as const).map((k) => (
                <label key={k}>
                  {k === "time" ? "Start" : "End"}
                  <input
                    type="time"
                    required
                    value={edit[k]}
                    onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <label className="inline">
              <input
                type="checkbox"
                checked={edit.weekly}
                onChange={(e) => setEdit({ ...edit, weekly: e.target.checked })}
              />
              Repeat weekly
            </label>
            {occurrenceDate && occurrenceDate <= today() && (
              <label className="inline">
                <input
                  type="checkbox"
                  checked={
                    edit.attendedDates?.includes(occurrenceDate) ?? false
                  }
                  onChange={(e) =>
                    setEdit({
                      ...edit,
                      attendedDates: e.target.checked
                        ? [...(edit.attendedDates ?? []), occurrenceDate]
                        : edit.attendedDates?.filter(
                            (d) => d !== occurrenceDate,
                          ),
                    })
                  }
                />
                Attended ·{" "}
                {fmt(occurrenceDate, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <footer>
              {data.events.some((e) => e.id === edit.id) && (
                <button
                  type="button"
                  onClick={async () => {
                    if (
                      await write({
                        ...data,
                        events: data.events.filter((x) => x.id !== edit.id),
                      })
                    )
                      setEdit(null);
                  }}
                >
                  Delete {edit.weekly ? "series" : "event"}
                </button>
              )}
              <button className="primary">Save event</button>
            </footer>
          </form>
        </Modal>
      )}
    </>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarDays,
  Radio,
  GitBranch,
  Bookmark,
  ListTodo,
  LockKeyhole,
  KeyRound,
} from "lucide-react";
import { Calendar } from "./Calendar";
import { useDashboardInstallControl } from "./InstallDashboard";
import { Signals, Todos } from "./Lists";
import { Decisions } from "./Decisions";
import { Wishlist, type WishData } from "./Wishlist";
import {
  api,
  today,
  fmt,
  day,
  monday,
  monthOffset,
  offset,
  type CalendarData,
  type Todo,
  type Signal,
  type Decision,
  type Save,
} from "./model";
import { IconButton, Modal } from "./ui";
import "./style.css";
const tabs = ["Calendar", "Signals", "Decisions", "Wishlist", "To-do"] as const,
  icons = [CalendarDays, Radio, GitBranch, Bookmark, ListTodo];
type Section<T> = { revision: number; body: T };
type State = {
  sections: {
    calendar: Section<CalendarData>;
    todos: Section<Todo[]>;
    signals: Section<Signal[]>;
    maps: Section<Decision[]>;
    wishlist: Section<WishData>;
  };
  emailConfigured: boolean;
};
function Brand() {
  return <div className="brand">My Dashboard</div>;
}
function LockCalendar() {
  const date = today();
  const first = date.slice(0, 8) + "01";
  const last = offset(monthOffset(first, 1), -1);
  const start = monday(first);
  const length = day(last).getUTCDate() + ((day(first).getUTCDay() + 6) % 7);
  return (
    <div className="lock-art" aria-hidden="true">
      <div className="almanac">
        <div className="almanac-heading">
          <strong>{fmt(date, { month: "long" })}</strong>
          <span>{date.slice(0, 4)}</span>
        </div>
        <div className="almanac-grid">
          {Array.from({ length: 7 }, (_, i) => (
            <small key={i}>
              {fmt(offset(start, i), { weekday: "narrow" })}
            </small>
          ))}
          {Array.from({ length }, (_, i) => {
            const d = offset(start, i);
            return (
              <span
                key={d}
                className={d === date ? "almanac-today" : undefined}
              >
                {d >= first && day(d).getUTCDate()}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
function App() {
  const installControl = useDashboardInstallControl();
  const [state, setState] = useState<State | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [tab, setTab] = useState<(typeof tabs)[number]>("Calendar");
  const [busy, setBusy] = useState(false),
    [settings, setSettings] = useState(false),
    writing = useRef(false);
  function failure(e: unknown) {
    const err = e as Error & { status?: number };
    if (err.status === 401) {
      setState(null);
      setSettings(false);
      setTab("Calendar");
    }
    setError(err.message || "Please try again.");
  }
  const refresh = useCallback(async () => {
    try {
      setState(await api("state"));
    } catch (e) {
      if ((e as { status: number }).status === 401) {
        setState(null);
        setSettings(false);
        setTab("Calendar");
      } else throw e;
    }
  }, []);
  useEffect(() => {
    refresh()
      .catch(failure)
      .finally(() => setLoading(false));
  }, [refresh]);
  useEffect(() => {
    if (!state) return;
    const sync = () => {
      if (!document.hidden && !writing.current) refresh().catch(failure);
    };
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [!!state, refresh]);
  const save: Save = async (section, data) => {
    if (!state || writing.current) return false;
    writing.current = true;
    setBusy(true);
    setError("");
    try {
      const r = await api("save", {
        section,
        data,
        revision: state.sections[section].revision,
      });
      setState((s) =>
        s
          ? {
              ...s,
              sections: {
                ...s.sections,
                [section]: { revision: r.revision, body: data },
              },
            }
          : s,
      );
      return true;
    } catch (e) {
      failure(e);
      if ((e as { status: number }).status === 409) await refresh();
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  async function lock() {
    try {
      await api("logout", {});
      setState(null);
      setTab("Calendar");
      setSettings(false);
      setError("");
    } catch (e) {
      failure(e);
    }
  }
  if (!state)
    return (
      <div className="locked">
        <div className="lock-header">
          <Brand />
          {installControl}
        </div>
        <main className="lock-box">
          <LockCalendar />
          <div className="lock-form">
            <div className="lock-symbol">
              <LockKeyhole />
            </div>
            <h1>Unlock dashboard</h1>
            <form
              className="fields"
              onSubmit={async (e) => {
                e.preventDefault();
                const password = String(
                  new FormData(e.currentTarget).get("password"),
                );
                setBusy(true);
                setError("");
                try {
                  await api("login", { password });
                  await refresh();
                } catch (e) {
                  failure(e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  autoFocus
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="primary" disabled={busy || loading}>
                {busy ? "Unlocking…" : "Unlock"}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  const s = state.sections;
  return (
    <>
      <header className="shell-header">
        <div className="bar">
          <Brand />
          <nav aria-label="Dashboard tabs">
            <div>
              {tabs.map((t, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={t}
                    aria-current={tab === t ? "page" : undefined}
                    onClick={() => {
                      setTab(t);
                      setError("");
                    }}
                  >
                    <Icon />
                    {t}
                  </button>
                );
              })}
            </div>
          </nav>
          <div className="account-tools">
            {installControl}
            {busy && <small role="status">Saving…</small>}
            <IconButton
              label="Change password"
              onClick={() => setSettings(true)}
            >
              <KeyRound />
            </IconButton>
            <button className="quiet" onClick={lock}>
              <LockKeyhole size={15} /> Lock
            </button>
          </div>
        </div>
      </header>
      <main className="workspace">
        {error && (
          <div role="alert" className="message">
            {error}
            <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}
        {tab === "Calendar" ? (
          <Calendar data={s.calendar.body} save={save} />
        ) : tab === "Signals" ? (
          <Signals items={s.signals.body} save={save} />
        ) : tab === "Decisions" ? (
          <Decisions maps={s.maps.body} save={save} />
        ) : tab === "To-do" ? (
          <Todos items={s.todos.body} save={save} />
        ) : (
          <Wishlist
            data={s.wishlist.body}
            emailConfigured={state.emailConfigured}
            refresh={refresh}
            onError={failure}
          />
        )}
      </main>
      {settings && (
        <Modal title="Change password" close={() => setSettings(false)}>
          <form
            className="fields"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (f.get("password") !== f.get("confirm")) {
                setError("The passwords do not match.");
                return;
              }
              try {
                await api("password", { password: f.get("password") });
                setError("");
                setSettings(false);
              } catch (e) {
                failure(e);
              }
            }}
          >
            <label>
              New password
              <input
                type="password"
                name="password"
                required
                minLength={14}
                maxLength={256}
                autoComplete="new-password"
              />
            </label>
            <label>
              Confirm password
              <input
                type="password"
                name="confirm"
                required
                minLength={14}
                autoComplete="new-password"
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="primary">Save password</button>
          </form>
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("/dashboard/sw.js", { scope: "/dashboard" })
    .catch(() => {
      // The regular browser login also works when installation is unavailable.
    });
}

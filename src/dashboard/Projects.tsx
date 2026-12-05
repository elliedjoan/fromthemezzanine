import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Flag, Pencil, Plus, X } from "lucide-react";
import { day, fmt, offset, today, uid, type Save } from "./model";
import { IconButton, Modal } from "./ui";

type Item = { id: string; title: string };
type Plan = { from: string; items: Item[] };
export type Project = {
  id: string;
  title: string;
  start: string;
  end: string;
  plans: Plan[];
  ticks: Record<string, string[]>;
};
const itemsOn = (project: Project, date: string) =>
  project.plans.filter((plan) => plan.from <= date).at(-1)?.items ?? [];
function complete(project: Project, date: string) {
  const items = itemsOn(project, date);
  return (
    items.length > 0 &&
    items.every((item) => project.ticks[date]?.includes(item.id))
  );
}
const newItem = (): Item => ({ id: uid(), title: "" });
const dateLabel = (date: string) =>
  fmt(date, { day: "numeric", month: "short", year: "numeric" });

function ProjectCard({
  project: storedProject,
  current,
  busy,
  edit,
  update,
}: {
  project: Project;
  current: string;
  busy: boolean;
  edit: () => void;
  update: (p: Project) => Promise<boolean>;
}) {
  const [pending, setPending] = useState<Project | null>(null);
  const project = pending ?? storedProject;
  const [picked, setPicked] = useState<string | null>(null);
  const latest = current > project.end ? project.end : current;
  const date =
    picked && picked >= project.start && picked <= latest ? picked : latest;
  const items = itemsOn(project, date);
  const ticks = project.ticks[date] ?? [];
  const checked = items.filter((item) => ticks.includes(item.id)).length;
  const completed = Object.keys(project.ticks).filter(
    (d) => d >= project.start && d <= latest && complete(project, d),
  ).length;
  const remaining = Math.max(
    0,
    Math.round(
      (day(project.end).getTime() - day(current).getTime()) / 86400000,
    ) + (complete(project, current) ? 0 : 1),
  );
  async function toggle(id: string) {
    const updated = { ...project.ticks };
    const next = ticks.includes(id)
      ? ticks.filter((t) => t !== id)
      : [...ticks, id];
    if (next.length) updated[date] = next;
    else delete updated[date];
    const changed = { ...project, ticks: updated };
    setPending(changed);
    try {
      await update(changed);
    } finally {
      setPending(null);
    }
  }
  return (
    <article className="project-card" aria-label={project.title}>
      <header>
        <div>
          <h2>{project.title}</h2>
          <p>
            {current > project.end ? "Ended" : "Through"}{" "}
            {dateLabel(project.end)}
          </p>
        </div>
        <IconButton label={"Edit project · " + project.title} onClick={edit}>
          <Pencil size={16} />
        </IconButton>
      </header>
      <dl className="project-stats">
        <div>
          <dt>Days complete</dt>
          <dd>{completed}</dd>
        </div>
        <div title="Includes today while its checklist is unfinished">
          <dt>Days left</dt>
          <dd>{remaining}</dd>
        </div>
      </dl>
      <div className="project-day">
        <div>
          <strong>
            {date === current ? "Today" : fmt(date, { weekday: "long" })}
          </strong>
          <small>{dateLabel(date)}</small>
        </div>
        <span className="project-count">
          {checked} / {items.length}
        </span>
        <IconButton
          label="Previous project day"
          disabled={date <= project.start}
          onClick={() => setPicked(offset(date, -1))}
        >
          <ChevronLeft />
        </IconButton>
        <IconButton
          label="Next project day"
          disabled={date >= latest}
          onClick={() =>
            setPicked(offset(date, 1) === latest ? null : offset(date, 1))
          }
        >
          <ChevronRight />
        </IconButton>
      </div>
      <ul className="project-checks">
        {items.map((item) => (
          <li key={item.id}>
            <label>
              <input
                type="checkbox"
                checked={ticks.includes(item.id)}
                disabled={busy}
                onChange={() => void toggle(item.id)}
              />
              <span>{item.title}</span>
            </label>
          </li>
        ))}
      </ul>
    </article>
  );
}

function ProjectEditor({
  project,
  current,
  close,
  save,
  remove,
  busy,
}: {
  project: Project | null;
  current: string;
  close: () => void;
  save: (title: string, end: string, items: Item[]) => Promise<boolean>;
  remove: () => Promise<boolean>;
  busy: boolean;
}) {
  const [title, setTitle] = useState(project?.title ?? "");
  const [end, setEnd] = useState(project?.end ?? "");
  const [items, setItems] = useState<Item[]>(() =>
    project ? itemsOn(project, current) : [newItem()],
  );
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const minEnd = project
    ? project.end < current
      ? project.end
      : current
    : offset(current, 1);
  return (
    <Modal title={project ? "Edit project" : "New project"} close={close}>
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          const list = items
            .map((item) => ({ ...item, title: item.title.trim() }))
            .filter((item) => item.title);
          if (!title.trim() || !list.length || end < minEnd) {
            setError(
              "Enter a name, a target date and at least one daily item.",
            );
            return;
          }
          if (await save(title.trim(), end, list)) close();
          else
            setError(
              "Couldn’t save. Reopen the project to see the latest version.",
            );
        }}
      >
        <label>
          Project name
          <input
            autoFocus
            required
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Target date
          <input
            type="date"
            required
            min={minEnd}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <fieldset className="project-items">
          <legend>Daily checklist</legend>
          {project && <p>Changes apply from today onward.</p>}
          {items.map((item, i) => (
            <div key={item.id}>
              <input
                aria-label={"Daily item " + (i + 1)}
                value={item.title}
                maxLength={240}
                placeholder="Task name"
                onChange={(e) =>
                  setItems(
                    items.map((t) =>
                      t.id === item.id ? { ...t, title: e.target.value } : t,
                    ),
                  )
                }
              />
              <IconButton
                label={"Remove daily item " + (i + 1)}
                onClick={() => setItems(items.filter((t) => t.id !== item.id))}
              >
                <X size={15} />
              </IconButton>
            </div>
          ))}
          <button
            type="button"
            className="quiet"
            onClick={() => setItems([...items, newItem()])}
          >
            <Plus size={14} /> Add item
          </button>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        {confirm && <p>Delete this project and its recorded days?</p>}
        <footer>
          {project && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!confirm) setConfirm(true);
                else if (await remove()) close();
                else
                  setError(
                    "Couldn’t delete this project. Reopen it and try again.",
                  );
              }}
            >
              {confirm ? "Confirm deletion" : "Delete project"}
            </button>
          )}
          {confirm ? (
            <button type="button" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          ) : (
            <button disabled={busy} className="primary">
              Save project
            </button>
          )}
        </footer>
      </form>
    </Modal>
  );
}

export function Projects({
  projects,
  save,
  busy,
}: {
  projects: Project[];
  save: Save;
  busy: boolean;
}) {
  const [editor, setEditor] = useState<{ original: Project | null } | null>(
    null,
  );
  const [current, setCurrent] = useState(today);
  useEffect(() => {
    const update = () => setCurrent(today());
    const id = window.setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", update);
    };
  }, []);
  const write = (list: Project[]) => save("projects", list);
  function replace(next: Project) {
    return write(projects.map((p) => (p.id === next.id ? next : p)));
  }
  return (
    <section className="narrow projects">
      <div className="page-title">
        <h1>Projects</h1>
        <button
          className="primary"
          onClick={() => setEditor({ original: null })}
        >
          <Plus /> New project
        </button>
      </div>
      {projects.length ? (
        <div className="project-grid">
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              current={current}
              busy={busy}
              edit={() => setEditor({ original: p })}
              update={replace}
            />
          ))}
        </div>
      ) : (
        <div className="projects-empty">
          <Flag aria-hidden="true" />
          <h2>No projects yet</h2>
          <p>
            Choose a finish date and the tasks you want to tick off each day.
          </p>
        </div>
      )}
      {editor && (
        <ProjectEditor
          project={editor.original}
          current={current}
          busy={busy}
          close={() => setEditor(null)}
          save={async (title, end, items) => {
            const from = today();
            const original = editor.original;
            if (!original)
              return write([
                ...projects,
                {
                  id: uid(),
                  title,
                  start: from,
                  end,
                  plans: [{ from, items }],
                  ticks: {},
                },
              ]);
            const latest = projects.find((p) => p.id === original.id);
            if (
              !latest ||
              latest.title !== original.title ||
              latest.end !== original.end ||
              JSON.stringify(latest.plans) !== JSON.stringify(original.plans)
            )
              return false;
            const plans =
              JSON.stringify(items) === JSON.stringify(itemsOn(latest, from))
                ? latest.plans
                : [
                    ...latest.plans.filter((p) => p.from < from),
                    { from, items },
                  ];
            return replace({ ...latest, title, end, plans });
          }}
          remove={() =>
            write(projects.filter((p) => p.id !== editor.original?.id))
          }
        />
      )}
    </section>
  );
}

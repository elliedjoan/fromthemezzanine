import { useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Trash2,
  Check,
  GripVertical,
  Plus,
  Pencil,
  ExternalLink,
} from "lucide-react";
import {
  today,
  fmt,
  uid,
  safeLink,
  type Todo,
  type Signal,
  type Save,
} from "./model";
import { QuickAdd, Modal, IconButton } from "./ui";
export function Todos({ items, save }: { items: Todo[]; save: Save }) {
  const [archived, archiveView] = useState(false),
    [drag, setDrag] = useState(""),
    [over, setOver] = useState("");
  const visible = items.filter((i) => i.archived === archived),
    write = (next: Todo[]) => save("todos", next);
  const update = (id: string, v: Partial<Todo>) =>
    write(items.map((i) => (i.id === id ? { ...i, ...v } : i)));
  function reorder(from: string, to: string) {
    if (!to || from === to) return;
    const next = [...items];
    const a = next.findIndex((i) => i.id === from),
      b = next.findIndex((i) => i.id === to);
    if (a < 0 || b < 0) return;
    next.splice(b, 0, next.splice(a, 1)[0]);
    void write(next);
  }
  return (
    <section className="narrow">
      <div className="page-title">
        <h1>To-do</h1>
        <div className="seg">
          {["List", "Archive"].map((s, i) => (
            <button
              key={s}
              aria-pressed={archived === !!i}
              onClick={() => archiveView(!!i)}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {!archived && (
        <QuickAdd
          label="Add a to-do"
          add={(title) =>
            write([
              ...items,
              { id: uid(), title, done: false, archived: false },
            ])
          }
        />
      )}
      <div className="rows">
        {visible.map((t, index) => (
          <div
            key={t.id}
            data-todo={t.id}
            className={
              "todo-row " +
              (over === t.id ? "drop-target" : "") +
              (drag === t.id ? " dragging" : "")
            }
          >
            <button
              className="grip icon"
              aria-label={"Move " + t.title + " (up or down)"}
              title="Drag to reorder, or use the arrow keys"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag(t.id);
              }}
              onPointerMove={(e) => {
                if (!drag) return;
                const row = document
                  .elementFromPoint(e.clientX, e.clientY)
                  ?.closest<HTMLElement>("[data-todo]");
                if (row) setOver(row.dataset.todo!);
              }}
              onPointerUp={() => {
                if (drag) reorder(drag, over);
                setDrag("");
                setOver("");
              }}
              onPointerCancel={() => {
                setDrag("");
                setOver("");
              }}
              onKeyDown={(e) => {
                if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                  e.preventDefault();
                  reorder(
                    t.id,
                    visible[index + (e.key === "ArrowUp" ? -1 : 1)]?.id,
                  );
                }
              }}
            >
              <GripVertical />
            </button>
            <button
              className={"tick " + (t.done ? "checked" : "")}
              aria-pressed={t.done}
              aria-label={(t.done ? "Uncheck " : "Complete ") + t.title}
              onClick={() => update(t.id, { done: !t.done })}
            >
              {t.done && <Check size={14} />}
            </button>
            <span className={"grow " + (t.done ? "done" : "")}>{t.title}</span>
            <IconButton
              label={(archived ? "Restore " : "Archive ") + t.title}
              onClick={() => update(t.id, { archived: !archived })}
            >
              {archived ? <ArchiveRestore /> : <Archive />}
            </IconButton>
            <IconButton
              label={"Delete " + t.title}
              onClick={() => write(items.filter((i) => i.id !== t.id))}
            >
              <Trash2 />
            </IconButton>
          </div>
        ))}
      </div>
      {!visible.length && (
        <p className="empty">
          {archived ? "No archived to-dos." : "Your list is empty."}
        </p>
      )}
    </section>
  );
}
export function Signals({ items, save }: { items: Signal[]; save: Save }) {
  const [edit, setEdit] = useState<Signal | null>(null);
  return (
    <section className="narrow">
      <div className="page-title">
        <h1>Signals</h1>
        <button
          className="primary"
          onClick={() =>
            setEdit({
              id: uid(),
              date: today(),
              title: "",
              note: "",
              source: "",
            })
          }
        >
          <Plus />
          Signal
        </button>
      </div>
      {items.length === 0 && <p className="empty">No signals saved.</p>}
      {[...items]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((s) => (
          <article className="record" key={s.id}>
            <div className="row">
              <div className="grow">
                <small>{fmt(s.date, { dateStyle: "medium" })}</small>
                <h2>{s.title}</h2>
              </div>
              <IconButton label={"Edit " + s.title} onClick={() => setEdit(s)}>
                <Pencil />
              </IconButton>
            </div>
            {s.note && <p>{s.note}</p>}
            {safeLink(s.source) && (
              <a rel="noreferrer" target="_blank" href={safeLink(s.source)}>
                Source <ExternalLink size={14} />
              </a>
            )}
          </article>
        ))}
      {edit && (
        <Modal
          title={
            items.some((i) => i.id === edit.id) ? "Edit signal" : "New signal"
          }
          close={() => setEdit(null)}
        >
          <form
            className="fields"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!edit.title.trim()) return;
              if (
                await save("signals", [
                  ...items.filter((i) => i.id !== edit.id),
                  { ...edit, title: edit.title.trim() },
                ])
              )
                setEdit(null);
            }}
          >
            <label>
              Title
              <input
                autoFocus
                required
                value={edit.title}
                maxLength={240}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
            </label>
            <label>
              Date
              <input
                type="date"
                required
                value={edit.date}
                onChange={(e) => setEdit({ ...edit, date: e.target.value })}
              />
            </label>
            <label>
              Source link
              <input
                type="url"
                pattern="https?://.+"
                value={edit.source}
                placeholder="https://"
                onChange={(e) => setEdit({ ...edit, source: e.target.value })}
              />
            </label>
            <label>
              Note
              <textarea
                value={edit.note}
                maxLength={3000}
                onChange={(e) => setEdit({ ...edit, note: e.target.value })}
              />
            </label>
            <footer>
              {items.some((i) => i.id === edit.id) && (
                <button
                  type="button"
                  onClick={async () => {
                    if (
                      await save(
                        "signals",
                        items.filter((i) => i.id !== edit.id),
                      )
                    )
                      setEdit(null);
                  }}
                >
                  Delete
                </button>
              )}
              <button className="primary">Save signal</button>
            </footer>
          </form>
        </Modal>
      )}
    </section>
  );
}

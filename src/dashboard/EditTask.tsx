import { useState } from "react";
import { Modal } from "./ui";
import { fmt, type Task } from "./model";

export function EditTask({
  task,
  tasks,
  save,
  close,
}: {
  task: Task;
  tasks: Task[];
  save: (tasks: Task[]) => Promise<boolean>;
  close: () => void;
}) {
  const rootId = task.seriesId ?? task.id;
  const root = tasks.find((t) => t.id === rootId);
  const recurring = !!root?.daily;
  const [whole, setWhole] = useState(false);
  const [title, setTitle] = useState(task.dayTitle ?? task.title);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const belongs = (t: Task) => t.id === rootId || t.seriesId === rootId;
  async function commit(remove: boolean) {
    if (!root) {
      setError("This task was removed on another device.");
      return;
    }
    let updated: Task[];
    if (remove && (!recurring || whole))
      updated = tasks.filter((t) => !belongs(t));
    else if (remove) {
      updated = tasks
        .filter((t) => t.id !== task.id || t.id === rootId)
        .map((t) =>
          t.id === rootId
            ? {
                ...t,
                completed: t.date === task.date ? null : t.completed,
                daily: {
                  ...t.daily,
                  skipped: [
                    ...new Set([...(t.daily?.skipped ?? []), task.date]),
                  ],
                },
              }
            : t,
        );
    } else if (whole || !recurring) {
      updated = tasks.map((t) =>
        belongs(t) ? { ...t, title: title.trim() } : t,
      );
    } else {
      const current = tasks.find((t) => t.id === task.id);
      const changed = {
        ...(current ?? task),
        title: root.title,
        dayTitle: title.trim(),
      };
      updated = current
        ? tasks.map((t) => (t.id === current.id ? changed : t))
        : [...tasks, changed];
    }
    if (await save(updated)) close();
    else setError("Couldn’t save the change. Check the task and try again.");
  }
  return (
    <Modal title="Edit task" close={close}>
      <form
        className="fields"
        onSubmit={(e) => {
          e.preventDefault();
          if (!confirm && title.trim()) void commit(false);
        }}
      >
        {recurring && (
          <label>
            Apply to
            <select
              value={whole ? "series" : "day"}
              onChange={(e) => {
                const all = e.target.value === "series";
                setWhole(all);
                setConfirm(false);
                setTitle(all ? root!.title : (task.dayTitle ?? task.title));
              }}
            >
              <option value="day">
                Only {fmt(task.date, { day: "numeric", month: "short" })}
              </option>
              <option value="series">Entire daily series</option>
            </select>
          </label>
        )}
        <label>
          Task name
          <input
            autoFocus
            required
            maxLength={240}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {confirm ? (
          <>
            <p>
              {whole
                ? "Delete this series and its recorded ticks?"
                : "Delete this task for this date?"}
            </p>
            <footer>
              <button type="button" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button type="button" onClick={() => void commit(true)}>
                Confirm deletion
              </button>
            </footer>
          </>
        ) : (
          <footer>
            <button type="button" onClick={() => setConfirm(true)}>
              Delete {whole ? "series" : "task"}
            </button>
            <button className="primary" disabled={!title.trim()}>
              Save task
            </button>
          </footer>
        )}
      </form>
    </Modal>
  );
}

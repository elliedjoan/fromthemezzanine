import { useRef, useState } from "react";
import {
  Plus,
  GitBranch,
  ChevronLeft,
  GripVertical,
  Undo2,
} from "lucide-react";
import { uid, type Decision, type MapNode, type Save } from "./model";
import { Modal } from "./ui";
const node = (
  title: string,
  parent: string | null,
  x: number,
  y: number,
): MapNode => ({ id: uid(), title, parent, x, y, note: "", likelihood: "" });
export function Decisions({ maps, save }: { maps: Decision[]; save: Save }) {
  const [active, open] = useState(""),
    [selected, select] = useState(""),
    [create, setCreate] = useState(false);
  const [kind, setKind] = useState<Decision["kind"]>("Decision"),
    [title, setTitle] = useState(""),
    [undo, setUndo] = useState<MapNode[]>([]);
  const [position, setPosition] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const drag = useRef<{
    id: string;
    x: number;
    y: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const map = maps.find((m) => m.id === active),
    current = map?.nodes.find((n) => n.id === selected);
  const write = (m: Decision) =>
    save(
      "maps",
      maps.map((i) => (i.id === m.id ? m : i)),
    );
  const update = (nodes: MapNode[]) => write({ ...map!, nodes });
  async function add(parent: MapNode) {
    const siblings = map!.nodes.filter((n) => n.parent === parent.id);
    const x = parent.x + 238;
    let y = siblings.length
      ? Math.max(...siblings.map((n) => n.y)) + 116
      : parent.y;
    while (
      map!.nodes.some((n) => Math.abs(n.x - x) < 210 && Math.abs(n.y - y) < 100)
    )
      y += 116;
    const next = node(
      map!.kind === "Goal" ? "New prerequisite" : "New branch",
      parent.id,
      x,
      y,
    );
    if (await update([...map!.nodes, next])) select(next.id);
  }
  async function remove(n: MapNode) {
    const removed = new Set([n.id]);
    let previous = 0;
    while (previous !== removed.size) {
      previous = removed.size;
      for (const it of map!.nodes)
        if (it.parent && removed.has(it.parent)) removed.add(it.id);
    }
    if (await update(map!.nodes.filter((it) => !removed.has(it.id)))) {
      setUndo(map!.nodes.filter((it) => removed.has(it.id)));
      select("");
    }
  }
  if (!map)
    return (
      <section className="narrow">
        <div className="page-title">
          <h1>Decisions</h1>
          <button
            className="primary"
            onClick={() => {
              setTitle("");
              setCreate(true);
            }}
          >
            <Plus />
            Map
          </button>
        </div>
        {!maps.length && <p className="empty">No saved maps.</p>}
        {maps.map((m) => (
          <button
            className="map-row"
            key={m.id}
            onClick={() => {
              open(m.id);
              setUndo([]);
              select("");
            }}
          >
            <GitBranch />
            <span>
              <small>{m.kind}</small>
              <strong>{m.nodes[0].title}</strong>
            </span>
          </button>
        ))}
        {create && (
          <Modal title="New map" close={() => setCreate(false)}>
            <form
              className="fields"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!title.trim()) return;
                const m: Decision = {
                  id: uid(),
                  kind,
                  nodes: [node(title.trim(), null, 32, 55)],
                };
                if (await save("maps", [...maps, m])) {
                  setCreate(false);
                  open(m.id);
                  select(m.nodes[0].id);
                  setUndo([]);
                }
              }}
            >
              <label>
                Map type
                <select
                  aria-label="Map type"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as Decision["kind"])}
                >
                  <option>Decision</option>
                  <option>Goal</option>
                </select>
              </label>
              <label>
                {kind === "Decision" ? "Starting question" : "Desired outcome"}
                <input
                  autoFocus
                  required
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <button className="primary">Create map</button>
            </form>
          </Modal>
        )}
      </section>
    );
  const nodes = map.nodes.map((n) =>
    n.id === position?.id ? { ...n, ...position } : n,
  );
  const bounds = {
    width: Math.max(800, ...nodes.map((n) => n.x + 250)),
    height: Math.max(450, ...nodes.map((n) => n.y + 160)),
  };
  return (
    <>
      <button className="quiet" onClick={() => open("")}>
        <ChevronLeft />
        Saved maps
      </button>
      <div className="page-title">
        <div>
          <h1>{map.nodes[0].title}</h1>
          <small>
            {map.kind === "Goal"
              ? "Prerequisites lead toward the goal"
              : "Choices lead to consequences"}
          </small>
        </div>
        {!!undo.length && (
          <button
            onClick={async () => {
              if (await update([...map.nodes, ...undo])) setUndo([]);
            }}
          >
            <Undo2 />
            Undo removal
          </button>
        )}
      </div>
      <div className="map-layout">
        <div className="map-scroll">
          <div className="canvas" style={bounds}>
            <svg width={bounds.width} height={bounds.height} aria-hidden="true">
              <defs>
                <marker
                  id="arrow"
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L6,3 L0,6" fill="none" stroke="#a3a39b" />
                </marker>
              </defs>
              {nodes
                .filter((n) => n.parent)
                .map((n) => {
                  const p = nodes.find((i) => i.id === n.parent)!;
                  const right = n.x >= p.x;
                  const start = p.x + (right ? 184 : 0),
                    end = n.x + (right ? 0 : 184),
                    mid = (start + end) / 2;
                  return (
                    <path
                      key={n.id}
                      d={`M${start} ${p.y + 38} C${mid} ${p.y + 38},${mid} ${n.y + 38},${end} ${n.y + 38}`}
                      fill="none"
                      stroke="#686866"
                      markerStart={
                        map.kind === "Goal" ? "url(#arrow)" : undefined
                      }
                      markerEnd={
                        map.kind === "Decision" ? "url(#arrow)" : undefined
                      }
                    />
                  );
                })}
            </svg>
            {nodes.map((n) => (
              <div
                key={n.id}
                className={"node " + (n.id === selected ? "selected" : "")}
                style={{ left: n.x, top: n.y }}
              >
                <button className="node-title" onClick={() => select(n.id)}>
                  {n.title}
                  {n.likelihood && <small>{n.likelihood}</small>}
                </button>
                <button
                  className="icon grip"
                  aria-label={"Move " + n.title}
                  onPointerDown={(e) => {
                    drag.current = {
                      ...n,
                      clientX: e.clientX,
                      clientY: e.clientY,
                    };
                    e.currentTarget.setPointerCapture(e.pointerId);
                    select(n.id);
                  }}
                  onPointerMove={(e) => {
                    const d = drag.current;
                    if (d)
                      setPosition({
                        id: n.id,
                        x: Math.max(4, d.x + e.clientX - d.clientX),
                        y: Math.max(4, d.y + e.clientY - d.clientY),
                      });
                  }}
                  onPointerUp={async () => {
                    drag.current = null;
                    if (position) await update(nodes);
                    setPosition(null);
                  }}
                  onPointerCancel={() => {
                    drag.current = null;
                    setPosition(null);
                  }}
                >
                  <GripVertical />
                </button>
              </div>
            ))}
          </div>
        </div>
        {current && (
          <form
            key={current.id + current.title + current.note + current.likelihood}
            className="editor fields"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const text = String(f.get("title")).trim();
              if (text)
                await update(
                  map.nodes.map((n) =>
                    n.id === current.id
                      ? {
                          ...n,
                          title: text,
                          note: String(f.get("note")),
                          likelihood: String(f.get("likelihood")),
                        }
                      : n,
                  ),
                );
            }}
          >
            <label>
              Node
              <input
                name="title"
                defaultValue={current.title}
                required
                maxLength={160}
              />
            </label>
            <label>
              Note
              <textarea
                name="note"
                defaultValue={current.note}
                maxLength={1200}
              />
            </label>
            <label>
              Likelihood
              <select
                aria-label="Likelihood"
                name="likelihood"
                defaultValue={current.likelihood}
              >
                <option value="">Unspecified</option>
                {["Likely", "Possible", "Unlikely"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <button className="primary">Save node</button>
            <button type="button" onClick={() => add(current)}>
              <Plus />
              {map.kind === "Goal" ? "Add prerequisite" : "Add branch"}
            </button>
            {current.parent && (
              <button type="button" onClick={() => remove(current)}>
                Remove branch
              </button>
            )}
          </form>
        )}
      </div>
    </>
  );
}

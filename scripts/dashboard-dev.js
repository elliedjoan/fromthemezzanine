import { readFile, mkdir, writeFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { dashboardApi } from "../server/dashboard/api.js";
import { passcodeHash, generatePasscode } from "../server/dashboard/access.js";

// Vite development only. Production functions always use the private PostgreSQL connection.
export async function localDashboard({
  memory = false,
  inspect,
  passcode,
} = {}) {
  const path = ".dashboard-local";
  if (!memory) await mkdir(path, { recursive: true });
  const db = new PGlite(memory ? undefined : path + "/db");
  await db.exec(
    await readFile(new URL("../dashboard/schema.sql", import.meta.url), "utf8"),
  );
  if (
    !(
      await db.query(
        "select 1 from dashboard_private.access where password_hash like 'pin1.%'",
      )
    ).rows.length
  ) {
    passcode ??= generatePasscode();
    if (!memory)
      await writeFile(path + "/first-passcode.txt", passcode + "\n", {
        mode: 0o600,
      });
    await db.query(
      "insert into dashboard_private.access(password_hash) values ($1) on conflict(singleton) do update set password_hash=excluded.password_hash,attempts=0,since=now()",
      [passcodeHash(passcode)],
    );
    await db.query("delete from dashboard_private.sessions");
  }
  // PGlite has one connection. Serialize complete requests including transactions.
  let queue = Promise.resolve();
  const run = dashboardApi({
    secure: false,
    inspect,
    open: async () => ({ query: db.query.bind(db), release: () => {} }),
  });
  async function handle(req, res) {
    if (
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress,
      )
    ) {
      res.writeHead(403);
      res.end();
      return;
    }
    let size = 0;
    const chunks = [];
    for await (const part of req) {
      size += part.length;
      if (size > 2_000_000) {
        res.writeHead(413);
        res.end();
        return;
      }
      chunks.push(part);
    }
    try {
      req.body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }
    res.status = (n) => {
      res.statusCode = n;
      return res;
    };
    res.json = (body) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(body));
    };
    await run(req, res);
  }
  return {
    db,
    middleware(req, res, next) {
      if (!req.url?.startsWith("/api/dashboard")) return next();
      queue = queue
        .then(() => handle(req, res))
        .catch(() => {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
    },
  };
}

import pg from "pg";
import { readFileSync } from "node:fs";
let pool;
export async function connect() {
  if (!process.env.DASHBOARD_DATABASE_URL)
    throw new Error("Dashboard storage is unconfigured");
  pool ??= new pg.Pool({
    connectionString: process.env.DASHBOARD_DATABASE_URL,
    max: 2,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 10000,
    ssl: {
      rejectUnauthorized: true,
      ca: readFileSync(new URL("./supabase-ca.crt", import.meta.url), "utf8"),
    },
  });
  return pool.connect();
}
export async function transaction(db, work) {
  await db.query("begin");
  try {
    const result = await work();
    await db.query("commit");
    return result;
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
}
export function problem(status, message) {
  return Object.assign(new Error(message), { status });
}
export async function editSection(db, name, change) {
  return transaction(db, async () => {
    const {
      rows: [row],
    } = await db.query(
      "select body, revision from dashboard_private.sections where name=$1 for update",
      [name],
    );
    const result = await change(row.body, row.revision);
    await db.query(
      "update dashboard_private.sections set body=$2, revision=revision+1 where name=$1",
      [name, JSON.stringify(row.body)],
    );
    return result;
  });
}

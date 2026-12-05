import { randomUUID, timingSafeEqual } from "node:crypto";
import { connect, editSection, problem, transaction } from "./db.js";
import {
  digest,
  login,
  passcodeHash,
  sessionCookie,
  sessionHash,
  token,
} from "./access.js";
import { productUrl, inspectProduct, observe } from "./products.js";

const editable = new Set(["calendar", "signals", "maps", "todos", "projects"]);
const eq = (a, b) =>
  Boolean(
    a && b && timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b))),
  );
const trim = (v, size = 240) =>
  typeof v === "string" ? v.trim().slice(0, size) : "";
const now = () => new Date().toISOString();
async function checkItem(db, item, inspect) {
  if (!item.url || item.linkKind) return;
  const at = now();
  let result = null;
  try {
    result = await inspect(item.url);
  } catch {
    /* The saved link remains available. */
  }
  await editSection(db, "wishlist", (list) => {
    const current = list.items.find((i) => i.id === item.id);
    if (
      current &&
      current.url === item.url &&
      current.size === item.size &&
      current.variant === item.variant &&
      (!current.checkedAt || current.checkedAt < at)
    )
      observe(list, current, result, at);
  });
}
async function deliver(db) {
  if (!process.env.RESEND_API_KEY || !process.env.DASHBOARD_MAIL_FROM) return;
  const {
    rows: [{ body }],
  } = await db.query(
    "select body from dashboard_private.sections where name='wishlist'",
  );
  if (!body.emailEnabled) return;
  for (const a of body.alerts.filter(
    (a) =>
      a.emailTo === body.email &&
      !a.sent &&
      Date.now() - Date.parse(a.at) < 23 * 3600000,
  )) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(6000),
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": "dashboard-" + a.id,
      },
      body: JSON.stringify({
        from: process.env.DASHBOARD_MAIL_FROM,
        to: [a.emailTo],
        subject: "Price drop · " + a.title,
        text:
          a.title +
          "\n" +
          a.previous +
          " " +
          a.currency +
          " → " +
          a.price +
          " " +
          a.currency +
          "\n" +
          a.url,
      }),
    });
    if (response.ok)
      await editSection(db, "wishlist", (list) => {
        const alert = list.alerts.find((x) => x.id === a.id);
        if (alert) alert.sent = true;
        list.emailAt = now();
      });
  }
}
export function dashboardApi({
  open = connect,
  inspect = inspectProduct,
  secure = true,
} = {}) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Vary", "Cookie, Authorization");
    res.setHeader("X-Content-Type-Options", "nosniff");
    let db;
    try {
      const url = new URL(req.url, "http://localhost");
      const op =
        url.pathname === "/api/dashboard-cron"
          ? "cron"
          : url.pathname === "/api/dashboard-wishlist"
            ? "add"
            : url.searchParams.get("op") || "state";
      if (req.method !== (op === "state" || op === "cron" ? "GET" : "POST"))
        throw problem(405, "Unsupported method.");
      const bearer = (req.headers.authorization || "").replace(/^Bearer /, "");
      const external = op === "add" && !!bearer;
      if (op === "cron" && !eq(bearer, process.env.CRON_SECRET))
        throw problem(401, "Authentication required.");
      if (op !== "cron" && !external && req.method === "POST") {
        if (
          !req.headers.origin ||
          new URL(req.headers.origin).host !== req.headers.host
        )
          throw problem(403, "Open your dashboard to make changes.");
        if (!/^application\/json\b/i.test(req.headers["content-type"] || ""))
          throw problem(415, "JSON is required.");
      }
      if (
        !["login", "cron"].includes(op) &&
        !external &&
        !req.headers.cookie?.includes("dashboard_session=")
      )
        throw problem(401, "Dashboard locked.");
      db = await open();
      const body =
        typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      if (op === "login") {
        const key = await login(db, body.passcode);
        res.setHeader("Set-Cookie", sessionCookie(key, secure));
        return res.status(200).json({ ok: true });
      }
      if (external) {
        const r = await db.query(
          "select 1 from dashboard_private.integration where token_hash=$1",
          [digest(bearer)],
        );
        if (!r.rows.length) throw problem(401, "Invalid integration key.");
      } else if (op !== "cron") {
        const r = await db.query(
          "select 1 from dashboard_private.sessions where token_hash=$1 and expires>now()",
          [sessionHash(req)],
        );
        if (!r.rows.length) throw problem(401, "Dashboard locked.");
      }
      let output = { ok: true };
      if (op === "state") {
        const { rows } = await db.query(
          "select name,revision,body from dashboard_private.sections",
        );
        output = {
          sections: Object.fromEntries(
            rows.map((r) => [r.name, { revision: r.revision, body: r.body }]),
          ),
          emailConfigured: !!(
            process.env.RESEND_API_KEY && process.env.DASHBOARD_MAIL_FROM
          ),
        };
      } else if (op === "logout") {
        await db.query(
          "delete from dashboard_private.sessions where token_hash=$1",
          [sessionHash(req)],
        );
        res.setHeader("Set-Cookie", sessionCookie("", secure));
      } else if (op === "passcode") {
        await transaction(db, async () => {
          await db.query(
            "select singleton from dashboard_private.access for update",
          );
          const current = await db.query(
            "select 1 from dashboard_private.sessions where token_hash=$1 and expires>now()",
            [sessionHash(req)],
          );
          if (!current.rows.length) throw problem(401, "Dashboard locked.");
          await db.query(
            "update dashboard_private.access set password_hash=$1,attempts=0,since=now()",
            [passcodeHash(body.passcode)],
          );
          await db.query(
            "delete from dashboard_private.sessions where token_hash<>$1",
            [sessionHash(req)],
          );
        });
      } else if (op === "save") {
        if (
          !editable.has(body.section) ||
          !Number.isInteger(body.revision) ||
          !body.data ||
          JSON.stringify(body.data).length > 1500000
        )
          throw problem(400, "Invalid section.");
        const { rows } = await db.query(
          "update dashboard_private.sections set body=$1,revision=revision+1 where name=$2 and revision=$3 returning revision",
          [JSON.stringify(body.data), body.section, body.revision],
        );
        if (!rows.length)
          throw problem(
            409,
            "This section changed on another device. Reopen it and try again.",
          );
        output = rows[0];
      } else if (op === "add") {
        const link = productUrl(body.url),
          variant = trim(body.variant);
        output = await editSection(db, "wishlist", (list) => {
          let item = list.items.find(
            (i) => i.url === link && (!variant || i.variant === variant),
          );
          const created = !item;
          if (!item) {
            item = {
              id: randomUUID(),
              url: link,
              title: "",
              retailer: new URL(link).hostname,
              variant,
              image: "",
              history: [],
              status: "Saved",
              checkedAt: null,
            };
            list.items.unshift(item);
          }
          if (external) list.actionAt = now();
          return { id: item.id, created };
        });
        if (output.created)
          await checkItem(db, { id: output.id, url: link, variant }, inspect);
      } else if (op === "details") {
        await editSection(db, "wishlist", (list) => {
          const item = list.items.find((i) => i.id === body.id);
          if (!item) throw problem(404, "Item no longer exists.");
          const variant = trim(body.variant);
          const link =
            body.url === undefined || body.url === item.url
              ? item.url
              : productUrl(body.url);
          if (
            list.items.some(
              (i) =>
                i.id !== item.id &&
                link &&
                i.url === link &&
                i.variant === variant &&
                (i.size || "") === (item.size || ""),
            )
          )
            throw problem(409, "That product variant is already saved.");
          if (variant !== item.variant || link !== item.url) {
            item.history = [];
            delete item.baseline;
            item.status = "Saved";
            item.checkedAt = null;
          }
          const amount =
            // Empty manual fields are distinct from a supplied import baseline.
            body.manualPrice === "" ? null : Number(body.manualPrice);
          if (
            amount !== null &&
            (!Number.isFinite(amount) ||
              amount <= 0 ||
              !/^[A-Z]{3}$/.test(body.currency))
          )
            throw problem(
              400,
              "Enter a positive price and three-letter currency.",
            );
          let image = trim(body.image, 2500);
          if (image) image = productUrl(image);
          if (link !== item.url) {
            item.url = link;
            delete item.linkKind;
          }
          Object.assign(item, {
            title: trim(body.title),
            retailer: trim(body.retailer),
            variant,
            image,
            manualPrice: amount,
            currency: trim(body.currency, 3),
          });
        });
      } else if (op === "check") {
        const {
          rows: [{ body: list }],
        } = await db.query(
          "select body from dashboard_private.sections where name='wishlist'",
        );
        const item = list.items.find((i) => i.id === body.id);
        if (!item) throw problem(404, "Item no longer exists.");
        await checkItem(db, item, inspect);
      } else if (op === "email") {
        const email = trim(body.email, 254);
        if (body.enabled && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          throw problem(400, "Enter a valid email address.");
        await editSection(db, "wishlist", (list) => {
          list.email = email;
          list.emailEnabled = !!body.enabled;
        });
      } else if (op === "integration") {
        const key = token();
        await db.query(
          "insert into dashboard_private.integration(token_hash) values ($1) on conflict(singleton) do update set token_hash=excluded.token_hash",
          [digest(key)],
        );
        await editSection(db, "wishlist", (list) => {
          list.actionAt = null;
        });
        output = { key };
      } else if (op === "cron") {
        const {
          rows: [{ body: list }],
        } = await db.query(
          "select body from dashboard_private.sections where name='wishlist'",
        );
        for (const item of list.items) await checkItem(db, item, inspect);
        await deliver(db);
        await editSection(db, "wishlist", (list) => {
          list.cronAt = now();
        });
      } else throw problem(404, "Unknown dashboard action.");
      return res.status(200).json(output);
    } catch (error) {
      const status = error.status || 503;
      return res.status(status).json({
        error: error.status
          ? error.message
          : "Dashboard unavailable. Please try again.",
      });
    } finally {
      db?.release();
    }
  };
}

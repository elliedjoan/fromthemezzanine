import {
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { problem, transaction } from "./db.js";
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(32).toString("base64url");
export const generatePasscode = () => String(randomInt(10000)).padStart(4, "0");
export const validPasscode = (value) =>
  typeof value === "string" && value.length === 4 && /^[0-9]{4}$/.test(value);
export function passcodeHash(passcode) {
  if (!validPasscode(passcode)) throw problem(400, "Enter four digits.");
  const salt = randomBytes(16).toString("hex");
  return "pin1." + salt + "." + scryptSync(passcode, salt, 64).toString("hex");
}
export const sessionHash = (req) =>
  digest(
    (req.headers.cookie || "")
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith("dashboard_session="))
      ?.slice(18) || "",
  );
export async function login(db, passcode) {
  if (!validPasscode(passcode)) throw problem(400, "Enter four digits.");
  const secret = await transaction(db, async () => {
    const {
      rows: [account],
    } = await db.query(`select password_hash, attempts,
      extract(epoch from clock_timestamp()-since) as elapsed
      from dashboard_private.access where singleton for update`);
    if (!account) throw problem(503, "Dashboard access is unavailable.");
    const { attempts, elapsed } = account;
    const delay =
      attempts >= 15 ? 86400 : attempts >= 10 ? 3600 : attempts >= 5 ? 900 : 0;
    if (delay > elapsed) {
      const minutes = Math.ceil((delay - elapsed) / 60);
      throw problem(
        429,
        "Try again in " + minutes + (minutes === 1 ? " minute." : " minutes."),
      );
    }
    const [version, salt, hash] = account.password_hash.split(".");
    if (version !== "pin1")
      throw problem(503, "Dashboard access is being updated.");
    if (
      !timingSafeEqual(scryptSync(passcode, salt, 64), Buffer.from(hash, "hex"))
    ) {
      // Commit the failed attempt before returning an authentication error.
      await db.query(
        "update dashboard_private.access set attempts=attempts+1,since=clock_timestamp()",
      );
      return null;
    }
    const key = token();
    await db.query(
      "delete from dashboard_private.sessions where expires <= now()",
    );
    await db.query(
      "insert into dashboard_private.sessions values ($1,now()+interval '12 hours')",
      [digest(key)],
    );
    await db.query(
      "update dashboard_private.access set attempts=0,since=now()",
    );
    return key;
  });
  if (!secret)
    throw problem(401, "That passcode didn’t unlock your dashboard.");
  return secret;
}
export function sessionCookie(secret, secure = true) {
  return (
    "dashboard_session=" +
    secret +
    "; Path=/api; HttpOnly; SameSite=Strict; Max-Age=" +
    (secret ? 43200 : 0) +
    (secure ? "; Secure" : "")
  );
}

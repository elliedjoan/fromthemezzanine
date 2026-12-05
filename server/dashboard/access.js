import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { problem } from "./db.js";
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(32).toString("base64url");
export function passwordHash(password) {
  const salt = randomBytes(16).toString("hex");
  return salt + "." + scryptSync(password, salt, 64).toString("hex");
}
export const sessionHash = (req) =>
  digest(
    (req.headers.cookie || "")
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith("dashboard_session="))
      ?.slice(18) || "",
  );
export async function login(db, password) {
  if (typeof password !== "string" || password.length > 512)
    throw problem(400, "Enter your password.");
  const {
    rows: [account],
  } = await db.query(`update dashboard_private.access set
    attempts=case when since < now()-interval '10 minutes' then 1 else attempts+1 end,
    since=case when since < now()-interval '10 minutes' then now() else since end
    where attempts < 12 or since < now()-interval '10 minutes' returning password_hash`);
  if (!account) throw problem(429, "Try again in ten minutes.");
  const [salt, hash] = account.password_hash.split(".");
  if (
    !timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, "hex"))
  )
    throw problem(401, "That password didn’t unlock your dashboard.");
  const secret = token();
  await db.query(
    "delete from dashboard_private.sessions where expires <= now()",
  );
  await db.query(
    "insert into dashboard_private.sessions values ($1,now()+interval '12 hours')",
    [digest(secret)],
  );
  await db.query("update dashboard_private.access set attempts=0");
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

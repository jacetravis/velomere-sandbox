import { createHash, randomBytes } from "node:crypto";
import { getRequest, setCookie } from "@tanstack/react-start/server";
import { getSql } from "@/lib/db";
import { isGuestToken, isSandboxGuestId, selectGuestCredential, GUEST_COOKIE_MAX_AGE_SECONDS } from "@/lib/auth/sandbox-guest";

export const SANDBOX_GUEST_COOKIE = "solace_sandbox_guest";

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function requestIsSecure(): boolean {
  const request = getRequest();
  if (!request) return false;
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]?.trim() === "https";
  return new URL(request.url).protocol === "https:";
}

function writeGuestCookie(token: string) {
  setCookie(SANDBOX_GUEST_COOKIE, token, {
    path: "/",
    httpOnly: true,
    secure: requestIsSecure(),
    sameSite: "lax",
    maxAge: GUEST_COOKIE_MAX_AGE_SECONDS,
  });
}

async function guestSql() {
  const sql = await getSql();
  // The preview database is already open, so a new migration file is not enough
  // until the next process start. Creating the table here is the same statement
  // as migrations/0020_sandbox_guests.sql and does not touch other tables.
  await sql.query(
    `create table if not exists sandbox_guests (
      token_hash text primary key,
      user_id text not null unique,
      created_at timestamptz not null default now()
    )`,
  );
  return sql;
}

async function userForToken(token: string): Promise<string | null> {
  const sql = await guestSql();
  const rows = await sql.query<{ user_id: string }>(
    "select user_id from sandbox_guests where token_hash = $1",
    [tokenHash(token)],
  );
  const userId = rows[0]?.user_id;
  return isSandboxGuestId(userId) ? userId : null;
}

/**
 * The browser's existing guest, or null. Never mints and never reads another
 * account. Cookie wins over the header.
 */
export async function resolveSandboxGuest(headerToken?: string | null): Promise<string | null> {
  const request = getRequest();
  const cookie = readCookie(request?.headers.get("cookie") ?? null, SANDBOX_GUEST_COOKIE);
  const token = selectGuestCredential(cookie, headerToken ?? null);
  if (!token) return null;
  return userForToken(token);
}

/**
 * Open or resume this browser's guest. A missing or unknown credential gets a
 * new id. It is never attached to decks, journals, or accounts that already exist.
 */
export async function establishSandboxGuest(headerToken?: string | null): Promise<{ userId: string; token: string | null }> {
  const request = getRequest();
  const cookie = readCookie(request?.headers.get("cookie") ?? null, SANDBOX_GUEST_COOKIE);
  const presented = selectGuestCredential(cookie, headerToken ?? null);
  if (presented) {
    const existing = await userForToken(presented);
    if (existing) {
      if (!isGuestToken(cookie)) writeGuestCookie(presented);
      return { userId: existing, token: null };
    }
  }
  const token = randomBytes(32).toString("base64url");
  const userId = `guest_${randomBytes(16).toString("hex")}`;
  const sql = await guestSql();
  await sql.query(
    "insert into sandbox_guests (token_hash, user_id) values ($1, $2)",
    [tokenHash(token), userId],
  );
  writeGuestCookie(token);
  return { userId, token };
}

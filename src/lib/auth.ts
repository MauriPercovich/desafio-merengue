import "server-only";
import { createHash, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const AUTH_COOKIE = "dm_auth";

function expected(): string {
  const pw = process.env.ADMIN_PASSWORD || "";
  return createHash("sha256").update(`desafio-merengue:${pw}`).digest("hex");
}

export function passwordOk(pw: string): boolean {
  const real = process.env.ADMIN_PASSWORD || "";
  if (!real) return false;
  const a = Buffer.from(pw);
  const b = Buffer.from(real);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function authCookieValue(): string {
  return expected();
}

export async function isAuthed(): Promise<boolean> {
  const c = (await cookies()).get(AUTH_COOKIE)?.value;
  if (!c || !process.env.ADMIN_PASSWORD) return false;
  const e = expected();
  return c.length === e.length && timingSafeEqual(Buffer.from(c), Buffer.from(e));
}

/** Devuelve una respuesta 401 si no hay sesión; si no, null. */
export async function requireAuth(): Promise<NextResponse | null> {
  if (await isAuthed()) return null;
  return NextResponse.json({ error: "No autorizado" }, { status: 401 });
}

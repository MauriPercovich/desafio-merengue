import { NextResponse } from "next/server";
import { db } from "@/lib/supabase-server";
import { teamByToken } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { token, questionId } = await req.json().catch(() => ({}));
  const team = await teamByToken(String(token || ""));
  if (!team) return NextResponse.json({ error: "QR inválido" }, { status: 404 });
  const { data, error } = await db().rpc("submit_buzz", { p_question: questionId, p_team: team.id });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (data !== "ok")
    return NextResponse.json({ error: data === "duplicate" ? "Ya apretaron" : "El pulsador no está habilitado" }, { status: 409 });
  return NextResponse.json({ ok: true });
}

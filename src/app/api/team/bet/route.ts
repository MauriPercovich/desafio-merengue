import { NextResponse } from "next/server";
import { db } from "@/lib/supabase-server";
import { maxBet, teamByToken } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { token, questionId, amount } = await req.json().catch(() => ({}));
  const team = await teamByToken(String(token || ""));
  if (!team) return NextResponse.json({ error: "QR inválido" }, { status: 404 });
  const n = Math.round(Number(amount));
  const max = maxBet(team.score);
  if (!Number.isFinite(n) || n < 0 || n > max)
    return NextResponse.json({ error: `La apuesta tiene que estar entre 0 y ${max}` }, { status: 400 });
  const { data, error } = await db().rpc("submit_bet", { p_question: questionId, p_team: team.id, p_amount: n });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (data !== "ok")
    return NextResponse.json({ error: data === "duplicate" ? "Ya apostaron" : "Las apuestas están cerradas" }, { status: 409 });
  return NextResponse.json({ ok: true });
}

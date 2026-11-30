import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/supabase-server";
import { getState, getTeams, promptFor } from "@/lib/game";

export const dynamic = "force-dynamic";

/** Datos privados para el conductor y la TV: pregunta completa, respuestas, tokens. */
export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const state = await getState();
  const [teams, { data: tokens }, { data: questions }, { data: rounds }, { data: log }] = await Promise.all([
    getTeams(),
    db().from("team_tokens").select("*"),
    db().from("questions").select("id,round_id,position,type,prompt,is_bet,is_double,host_notes").order("round_id").order("position"),
    db().from("rounds").select("*").order("id"),
    db().from("score_log").select("*").eq("undone", false).order("id", { ascending: false }).limit(8),
  ]);
  let question = null;
  let answers: unknown[] = [];
  let bets: unknown[] = [];
  let secrets: Record<string, string> = {};
  if (state.question_id) {
    const [{ data: q }, { data: a }, { data: b }] = await Promise.all([
      db().from("questions").select("*").eq("id", state.question_id).single(),
      db().from("answers").select("*").eq("question_id", state.question_id),
      db().from("bets").select("*").eq("question_id", state.question_id),
    ]);
    question = q;
    answers = a || [];
    bets = b || [];
    if (q && (q.type === "acting" || q.type === "team_prompts")) {
      const ids = teams.map((t) => t.id);
      secrets = Object.fromEntries(ids.map((id) => [String(id), promptFor(q, id, ids) ?? ""]));
    }
  }
  return NextResponse.json(
    { state, teams, tokens: tokens || [], questions: questions || [], rounds: rounds || [], question, answers, bets, secrets, log: log || [] },
    { headers: { "Cache-Control": "no-store" } }
  );
}

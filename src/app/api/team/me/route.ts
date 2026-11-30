import { NextResponse } from "next/server";
import { db } from "@/lib/supabase-server";
import { getQuestion, getState, getTeams, maxBet, promptFor, teamByToken } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") || "";
  const team = await teamByToken(token);
  if (!team) return NextResponse.json({ error: "QR inválido" }, { status: 404 });
  const state = await getState();
  const teams = await getTeams();
  const { data: members } = await db()
    .from("players")
    .select("name,is_captain,category")
    .eq("team_id", team.id)
    .order("name");

  let myAnswer = null;
  let myBet = null;
  let myBuzz = false;
  let secret: string | null = null;
  if (state.question_id) {
    const [{ data: a }, { data: b }, { data: z }] = await Promise.all([
      db().from("answers").select("choice,is_correct,points").eq("question_id", state.question_id).eq("team_id", team.id).maybeSingle(),
      db().from("bets").select("amount,result").eq("question_id", state.question_id).eq("team_id", team.id).maybeSingle(),
      db().from("buzzes").select("team_id").eq("question_id", state.question_id).eq("team_id", team.id).maybeSingle(),
    ]);
    myAnswer = a;
    myBet = b;
    myBuzz = !!z;
    if (state.q?.type === "acting" && state.acting_team === team.id && state.phase !== "revealed") {
      const q = await getQuestion(state.question_id);
      secret = promptFor(
        q,
        team.id,
        teams.map((t) => t.id)
      );
    }
  }
  const sorted = teams.slice().sort((a, b) => b.score - a.score || a.id - b.id);
  return NextResponse.json(
    {
      team,
      position: sorted.findIndex((t) => t.id === team.id) + 1,
      leaderGap: sorted[0].id === team.id ? team.score - (sorted[1]?.score ?? 0) : team.score - sorted[0].score,
      members: members || [],
      maxBet: maxBet(team.score),
      myAnswer,
      myBet,
      myBuzz,
      secret,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

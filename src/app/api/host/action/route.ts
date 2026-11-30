import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import * as G from "@/lib/game";
import type { Screen } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  try {
    switch (body.action as string) {
      case "screen":
        await G.setScreen(body.screen as Screen);
        break;
      case "goto":
        await G.gotoQuestion(String(body.id), !!body.intro);
        break;
      case "show_question":
        await G.setScreen("question");
        break;
      case "next":
        await G.step(1);
        break;
      case "prev":
        await G.step(-1);
        break;
      case "close_bets":
        await G.closeBets();
        break;
      case "start":
        await G.startTimer();
        break;
      case "pause":
        await G.pause();
        break;
      case "resume":
        await G.resume();
        break;
      case "add_time":
        await G.addTime(Number(body.seconds) || 10);
        break;
      case "close":
        await G.closeQuestion();
        break;
      case "reveal":
        await G.reveal();
        break;
      case "acting_team":
        await G.setActingTeam(body.team == null ? null : Number(body.team));
        break;
      case "double":
        await G.toggleDouble();
        break;
      case "mark":
        await G.mark(Number(body.team), body.correct === null ? null : !!body.correct);
        break;
      case "adjust":
        await G.adjust(Number(body.team), Number(body.delta) || 0, String(body.reason || ""));
        break;
      case "set_score":
        await G.setScore(Number(body.team), Number(body.score));
        break;
      case "undo":
        await G.undo();
        break;
      case "reset":
        await G.resetGame();
        break;
      default:
        return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

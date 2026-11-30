import { NextResponse } from "next/server";
import { db } from "@/lib/supabase-server";
import { getState, teamByToken } from "@/lib/game";

export const dynamic = "force-dynamic";

const MSG: Record<string, string> = {
  closed: "La pregunta no está abierta",
  paused: "El juego está en pausa",
  late: "Se terminó el tiempo",
  duplicate: "Ya respondieron",
};

export async function POST(req: Request) {
  const { token, questionId, choice } = await req.json().catch(() => ({}));
  const team = await teamByToken(String(token || ""));
  if (!team) return NextResponse.json({ error: "QR inválido" }, { status: 404 });
  const state = await getState();
  if (state.question_id !== questionId || !state.q) return NextResponse.json({ error: MSG.closed }, { status: 409 });
  // Validación básica del formato
  let clean: Record<string, unknown>;
  if (state.q.type === "written") {
    const text = String(choice?.text ?? "").trim().slice(0, 300);
    if (!text) return NextResponse.json({ error: "Escribí una respuesta" }, { status: 400 });
    clean = { text };
  } else if (state.q.type === "order") {
    const order = Array.isArray(choice?.order) ? choice.order.map(Number) : [];
    if (order.length !== state.q.items.length) return NextResponse.json({ error: "Orden incompleto" }, { status: 400 });
    clean = { order };
  } else {
    const index = Number(choice?.index);
    if (!Number.isInteger(index) || index < 0 || index >= state.q.options.length)
      return NextResponse.json({ error: "Opción inválida" }, { status: 400 });
    clean = { index };
  }
  const { data, error } = await db().rpc("submit_answer", { p_question: questionId, p_team: team.id, p_choice: clean });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (data !== "ok") return NextResponse.json({ error: MSG[data as string] || data }, { status: 409 });
  return NextResponse.json({ ok: true });
}

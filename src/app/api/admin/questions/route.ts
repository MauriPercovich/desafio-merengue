import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

const FIELDS = [
  "round_id", "position", "type", "prompt", "answer_text", "options", "correct", "media_url", "media_type",
  "video_cut_at", "time_limit", "points", "is_double", "is_bet", "host_notes",
] as const;

function pick(body: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const f of FIELDS) if (f in body) out[f] = body[f];
  return out;
}

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const [{ data: questions }, { data: rounds }] = await Promise.all([
    db().from("questions").select("*").order("round_id").order("position"),
    db().from("rounds").select("*").order("id"),
  ]);
  return NextResponse.json({ questions: questions || [], rounds: rounds || [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json();
  const data = pick(body);
  if (data.position == null) {
    const { data: last } = await db()
      .from("questions").select("position").eq("round_id", data.round_id).order("position", { ascending: false }).limit(1).maybeSingle();
    data.position = ((last?.position as number) ?? 0) + 1;
  }
  const { data: q, error } = await db().from("questions").insert(data).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(q);
}

export async function PUT(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json();
  // Reordenar: { reorder: [{id, round_id, position}] }
  if (Array.isArray(body.reorder)) {
    for (const r of body.reorder) {
      await db().from("questions").update({ position: r.position, round_id: r.round_id }).eq("id", r.id);
    }
    return NextResponse.json({ ok: true });
  }
  const { data: q, error } = await db().from("questions").update(pick(body)).eq("id", body.id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(q);
}

export async function DELETE(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get("id");
  const { error } = await db().from("questions").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

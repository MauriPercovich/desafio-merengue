import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/supabase-server";

export async function PUT(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { id, name, color, regenerateToken } = await req.json();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (name != null) patch.name = String(name).slice(0, 30);
  if (color != null) patch.color = String(color);
  const { error } = await db().from("teams").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (regenerateToken) {
    const token = Math.random().toString(36).slice(2, 12);
    await db().from("team_tokens").upsert({ team_id: id, token });
  }
  return NextResponse.json({ ok: true });
}

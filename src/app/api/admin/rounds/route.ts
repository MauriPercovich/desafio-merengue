import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/supabase-server";

export async function PUT(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { id, title, description } = await req.json();
  const { error } = await db().from("rounds").upsert({ id, title, description: description ?? "" });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const id = Number(new URL(req.url).searchParams.get("id"));
  const { error } = await db().from("rounds").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

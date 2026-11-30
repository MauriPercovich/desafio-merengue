import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/supabase-server";
import { CATEGORIES } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Interpreta líneas tipo "Lolo, FU" o "Lolo - fundador" o "Lolo". */
function parseLine(line: string) {
  const parts = line.split(/[,;\t]| - /).map((s) => s.trim()).filter(Boolean);
  const name = parts[0];
  if (!name) return null;
  let category = "HN";
  const raw = (parts[1] || "").toUpperCase();
  if (raw in CATEGORIES) category = raw;
  else {
    const low = (parts[1] || "").toLowerCase();
    if (low.startsWith("fund")) category = "FU";
    else if (low.includes("hist")) category = "HH";
    else if (low.includes("fem")) category = "FE";
    else if (low.includes("tray") || low.includes("viej")) category = "JT";
    else if (low.includes("jug")) category = "JN";
    else if (low.includes("hinch")) category = "HN";
  }
  return { name: name.slice(0, 40), category };
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { text, replace } = await req.json();
  const rows = String(text || "")
    .split(/\r?\n/)
    .map(parseLine)
    .filter(Boolean) as { name: string; category: string }[];
  if (replace) await db().from("players").delete().not("id", "is", null);
  if (rows.length) {
    const { error } = await db().from("players").insert(rows);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, added: rows.length });
}

export async function PUT(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { id, ...rest } = await req.json();
  const patch: Record<string, unknown> = {};
  for (const k of ["name", "category", "team_id", "is_captain"]) if (k in rest) patch[k] = rest[k];
  // Un solo capitán por equipo
  if (patch.is_captain === true) {
    const { data: p } = await db().from("players").select("team_id").eq("id", id).single();
    if (p?.team_id) await db().from("players").update({ is_captain: false }).eq("team_id", p.team_id);
  }
  if ("team_id" in patch) patch.is_captain = patch.is_captain ?? false;
  const { error } = await db().from("players").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get("id");
  const { error } = await db().from("players").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

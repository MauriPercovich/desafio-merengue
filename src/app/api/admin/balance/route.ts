import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/supabase-server";
import { Player } from "@/lib/types";

const ORDER = ["FU", "HH", "JT", "FE", "JN", "HN"];

/**
 * Reparte a todos en equipos equilibrados: va categoría por categoría y le da
 * cada persona al equipo con menos gente (y menos de esa categoría).
 */
export async function POST() {
  const denied = await requireAuth();
  if (denied) return denied;
  const [{ data: players }, { data: teams }] = await Promise.all([
    db().from("players").select("*"),
    db().from("teams").select("id").order("id"),
  ]);
  const ids = (teams || []).map((t) => t.id as number);
  if (!ids.length) return NextResponse.json({ error: "No hay equipos" }, { status: 400 });
  const size: Record<number, number> = Object.fromEntries(ids.map((i) => [i, 0]));
  const cat: Record<number, Record<string, number>> = Object.fromEntries(ids.map((i) => [i, {}]));
  const list = (players || []) as Player[];
  const byCat = ORDER.concat([...new Set(list.map((p) => p.category))].filter((c) => !ORDER.includes(c))).map((c) =>
    list.filter((p) => p.category === c).sort(() => Math.random() - 0.5)
  );
  const assign: { id: string; team_id: number }[] = [];
  for (const group of byCat) {
    for (const p of group) {
      const best = ids
        .slice()
        .sort(() => Math.random() - 0.5)
        .sort((a, b) => size[a] - size[b] || (cat[a][p.category] || 0) - (cat[b][p.category] || 0))[0];
      size[best]++;
      cat[best][p.category] = (cat[best][p.category] || 0) + 1;
      assign.push({ id: p.id, team_id: best });
    }
  }
  await db().from("players").update({ is_captain: false }).not("id", "is", null);
  for (const a of assign) await db().from("players").update({ team_id: a.team_id }).eq("id", a.id);
  return NextResponse.json({ ok: true, assigned: assign.length });
}

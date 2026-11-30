"use client";
/* eslint-disable @next/next/no-img-element */
import { useMemo, useState } from "react";
import { inkOn, useGame } from "@/lib/client";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

export default function MiEquipo() {
  const { teams, players } = useGame({ players: true });
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string | null>(null);

  const matches = useMemo(() => {
    const n = norm(q);
    if (n.length < 2) return [];
    return players.filter((p) => norm(p.name).includes(n)).slice(0, 8);
  }, [q, players]);

  const person = players.find((p) => p.id === picked);
  const team = person ? teams.find((t) => t.id === person.team_id) : null;
  const captain = team ? players.find((p) => p.team_id === team.id && p.is_captain) : null;
  const count = team ? players.filter((p) => p.team_id === team.id).length : 0;

  return (
    <main className="phone" style={{ padding: "36px 20px 28px", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <img src="/escudo.png" alt="" style={{ height: 48 }} />
        <span className="kicker">Desafío Merengue 2026</span>
      </div>
      <h1 className="display" style={{ margin: 0, fontSize: 44, lineHeight: 1 }}>¿En qué equipo estoy?</h1>
      <label className="field" htmlFor="q">Escribí tu nombre o apodo</label>
      <input
        id="q"
        className="input"
        style={{ minHeight: 56, fontSize: 20 }}
        value={q}
        autoComplete="off"
        onChange={(e) => {
          setQ(e.target.value);
          setPicked(null);
        }}
        placeholder="Ej: Lolo"
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {matches.map((p) => (
          <button
            key={p.id}
            className="btn"
            style={{ justifyContent: "space-between", minHeight: 56, fontSize: 18, borderColor: picked === p.id ? "var(--red)" : undefined, borderWidth: picked === p.id ? 2 : 1 }}
            onClick={() => setPicked(p.id)}
          >
            <span>{p.name}</span>
            <span className="muted" style={{ fontSize: 13 }}>tocá para ver</span>
          </button>
        ))}
        {q.length >= 2 && !matches.length && <p className="muted" style={{ margin: 0 }}>No encontramos ese nombre. Probá con tu apodo o avisale al conductor.</p>}
      </div>
      {person && (
        <div className="anim-pop" style={{ marginTop: "auto", background: team?.color ?? "var(--surface)", color: team ? inkOn(team.color) : "var(--text)", padding: "22px 20px", display: "flex", flexDirection: "column", gap: 6 }}>
          {team ? (
            <>
              <span style={{ fontSize: 14, fontWeight: 800, letterSpacing: ".16em", textTransform: "uppercase" }}>{person.name}, jugás para</span>
              <span className="display" style={{ fontSize: 60, lineHeight: 1 }}>Equipo {team.name}</span>
              <span style={{ fontSize: 15, fontWeight: 700 }}>
                {captain ? `Capitán: ${captain.name} · ` : ""}
                {count} integrantes
              </span>
            </>
          ) : (
            <span style={{ fontSize: 18, fontWeight: 700 }}>{person.name}, todavía no tenés equipo asignado. Preguntale al conductor.</span>
          )}
        </div>
      )}
    </main>
  );
}

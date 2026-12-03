"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState } from "react";
import QR from "@/components/QR";
import { api, fmt, inkOn, rankTeams, useConnectedTeams, useCountdown, useGame } from "@/lib/client";
import type { GameState, Player, PublicQ, Reveal, Round, Team } from "@/lib/types";

type Tok = { team_id: number; token: string };

/** Escala el escenario de 1920×1080 a cualquier pantalla. */
function useStageScale() {
  const [s, setS] = useState(1);
  useEffect(() => {
    const f = () => setS(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return s;
}

export default function TV() {
  const { state, teams, players, rounds, online } = useGame({ players: true, rounds: true });
  const connected = useConnectedTeams();
  const scale = useStageScale();
  const [tokens, setTokens] = useState<Tok[]>([]);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    api<{ tokens: Tok[] }>("/api/host/current").then((r) => setTokens(r.tokens)).catch(() => {});
  }, [state?.screen]);

  const arm = () => {
    setArmed(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  };

  return (
    <div className="tv-root">
      <div className="tv-stage" style={{ transform: `scale(${scale})` }}>
        {state ? (
          <Screen state={state} teams={teams} players={players} rounds={rounds} tokens={tokens} connected={connected} armed={armed} />
        ) : (
          <Cover />
        )}
        {!online && (
          <div style={{ position: "absolute", top: 20, right: 24, background: "#2A0C10", border: "1px solid var(--red)", padding: "8px 14px", fontWeight: 700, fontSize: 18 }}>
            Sin conexión — reintentando…
          </div>
        )}
      </div>
      {!armed && (
        <button
          onClick={arm}
          style={{ position: "fixed", inset: 0, background: "rgba(10,10,12,.82)", border: "none", color: "var(--text)", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}
        >
          <span className="display" style={{ fontSize: 48 }}>Tocá para iniciar la pantalla</span>
          <span className="muted" style={{ fontSize: 18 }}>Activa el sonido de audios y videos y pone pantalla completa</span>
        </button>
      )}
    </div>
  );
}

/* ================================================================== */

function Screen(p: {
  state: GameState;
  teams: Team[];
  players: Player[];
  rounds: Round[];
  tokens: Tok[];
  connected: number[];
  armed: boolean;
}) {
  const { state } = p;
  switch (state.screen) {
    case "join":
      return <Join teams={p.teams} players={p.players} tokens={p.tokens} connected={p.connected} />;
    case "teams":
      return <Teams teams={p.teams} players={p.players} />;
    case "round_intro":
      return <RoundIntro state={state} rounds={p.rounds} />;
    case "question":
      return <QuestionScreen state={state} teams={p.teams} armed={p.armed} />;
    case "ranking":
      return <Ranking state={state} teams={p.teams} />;
    case "podium":
      return <Podium teams={p.teams} />;
    default:
      return <Cover nTeams={p.teams.length} nRounds={p.rounds.length} />;
  }
}

const Crest = ({ h }: { h: number }) => <img src="/escudo.png" alt="" style={{ height: h, width: "auto" }} />;

function TriBar() {
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 14, display: "flex" }}>
      <div style={{ flex: 1, background: "#F5F3EE" }} />
      <div style={{ flex: 1, background: "var(--red)" }} />
      <div style={{ flex: 1, background: "#141418" }} />
    </div>
  );
}

/* ---------------- Portada ---------------- */
function Cover({ nTeams, nRounds }: { nTeams?: number; nRounds?: number }) {
  return (
    <div className="tv-frame" style={{ alignItems: "center", justifyContent: "center", gap: 26, background: "radial-gradient(ellipse 60% 70% at 50% 42%, #2A0C10 0%, #0A0A0C 70%)" }}>
      <TriBar />
      <div style={{ position: "absolute", inset: 42, border: "1px solid rgba(201,164,92,.35)" }} />
      <img src="/escudo.png" alt="Escudo del Real Merengual FC" className="anim-pop" style={{ width: 250, height: 325, flex: "none", marginBottom: 18, filter: "drop-shadow(0 0 60px rgba(201,164,92,.25))" }} />
      <div style={{ display: "flex", alignItems: "center", gap: 26, color: "var(--gold)", fontWeight: 700, letterSpacing: ".42em", fontSize: 24 }}>
        <span style={{ width: 96, height: 1, background: "var(--gold)" }} />
        REAL MERENGUAL FC PRESENTA
        <span style={{ width: 96, height: 1, background: "var(--gold)" }} />
      </div>
      <h1 className="display anim-up" style={{ margin: "34px 0 0", fontSize: 222, lineHeight: 0.9, textAlign: "center" }}>
        Desafío <span className="red">Merengue</span>
      </h1>
      <div className="display" style={{ fontSize: 96, lineHeight: 1, color: "var(--gold)", letterSpacing: ".3em", paddingLeft: ".3em" }}>2026</div>
      <div style={{ fontSize: 32, fontWeight: 500, color: "var(--muted)" }}>{nTeams || 4} equipos · {nRounds || 5} rondas · un solo campeón</div>
    </div>
  );
}

/* ---------------- Sumate ---------------- */
function Join({ teams, players, tokens, connected }: { teams: Team[]; players: Player[]; tokens: Tok[]; connected: number[] }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const ready = teams.filter((t) => connected.includes(t.id)).length;
  return (
    <div className="tv-frame" style={{ flexDirection: "row", gap: 84 }}>
      <div style={{ width: 600, display: "flex", flexDirection: "column", gap: 30 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <Crest h={84} />
          <span className="display" style={{ fontSize: 38, color: "var(--gold)" }}>Desafío Merengue 2026</span>
        </div>
        <h1 className="display" style={{ margin: 0, fontSize: 108, lineHeight: 0.95 }}>
          Sumate
          <br />
          <span className="red">al juego</span>
        </h1>
        <div style={{ boxShadow: "0 0 0 3px var(--gold), 0 0 0 15px var(--bg), 0 0 0 16px rgba(201,164,92,.4)", alignSelf: "flex-start" }}>
          <QR value={`${origin}/mi-equipo`} size={390} pad={18} />
        </div>
        <p style={{ margin: 0, fontSize: 32, lineHeight: 1.35, color: "var(--text-2)" }}>
          Escaneá, poné tu nombre
          <br />y te decimos <b style={{ color: "var(--text)" }}>en qué equipo estás.</b>
        </p>
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 26, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 className="display" style={{ margin: 0, fontSize: 50 }}>Capitanes: conecten su celular</h2>
          <span style={{ fontSize: 27, fontWeight: 700, color: "var(--gold)" }}>
            {ready} / {teams.length} listos
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${teams.length > 4 ? 3 : teams.length > 2 ? 2 : Math.max(teams.length, 1)}, minmax(0,1fr))`, gap: 20, alignItems: "start" }}>
          {teams.map((t) => {
            const tok = tokens.find((x) => x.team_id === t.id)?.token;
            const on = connected.includes(t.id);
            const n = players.filter((x) => x.team_id === t.id).length;
            return (
              <div key={t.id} className="card" style={{ borderTop: `9px solid ${t.color}`, padding: "18px 22px", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
                <div style={{ alignSelf: "stretch", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span className="display" style={{ fontSize: 42, lineHeight: 1, color: t.color }}>{t.name}</span>
                  <span style={{ fontSize: 19, color: "var(--muted)", fontWeight: 600 }}>{n} integrantes</span>
                </div>
                {tok ? <QR value={`${origin}/equipo/${tok}`} size={250} pad={10} /> : <div style={{ width: 250, height: 250, background: "var(--surface-2)" }} />}
                <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 22, fontWeight: 700, color: on ? "var(--ok)" : "var(--faint)" }}>
                  <span className={on ? "" : "anim-pulse"} style={{ width: 14, height: 14, borderRadius: "50%", background: on ? "var(--ok)" : "var(--faint)" }} />
                  {on ? "Conectado" : "Esperando…"}
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ fontSize: 24, color: "var(--muted)" }}>Un solo celular por equipo: el capitán responde lo que decide el grupo.</div>
      </div>
    </div>
  );
}

/* ---------------- Equipos ---------------- */
function Teams({ teams, players }: { teams: Team[]; players: Player[] }) {
  return (
    <div className="tv-frame" style={{ gap: 36 }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        <h1 className="display" style={{ margin: 0, fontSize: 96, lineHeight: 1 }}>
          Los <span className="red">equipos</span>
        </h1>
        <Crest h={110} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(teams.length, 1)}, minmax(0,1fr))`, gap: 24, flex: 1, minHeight: 0 }}>
        {teams.map((t, i) => {
          const ms = players.filter((p) => p.team_id === t.id);
          return (
            <div key={t.id} className="card anim-up" style={{ display: "flex", flexDirection: "column", animationDelay: `${i * 0.08}s`, minHeight: 0 }}>
              <div style={{ height: 12, background: t.color }} />
              <div style={{ padding: "26px 26px 14px", display: "flex", alignItems: "center", gap: 18 }}>
                <div className="display" style={{ width: 66, height: 66, borderRadius: "50%", background: t.color, color: inkOn(t.color), fontSize: 32, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {t.name.slice(0, 2)}
                </div>
                <div className="display" style={{ fontSize: 48, lineHeight: 1 }}>{t.name}</div>
              </div>
              <div style={{ padding: "8px 26px 26px", display: "flex", flexDirection: "column", gap: ms.length > 12 ? 8 : 14, overflow: "hidden" }}>
                {ms.map((m) => (
                  <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: ms.length > 12 ? 22 : 27, fontWeight: 600 }}>
                    <span>
                      {m.name}
                      {m.is_captain && <span style={{ color: "var(--gold)", fontSize: 18, marginLeft: 8 }}>★ CAPITÁN</span>}
                    </span>
                    <span style={{ fontSize: 15, fontWeight: 800, color: "var(--muted)", border: "1px solid var(--line-2)", padding: "3px 7px", letterSpacing: ".06em" }}>{m.category}</span>
                  </div>
                ))}
                {!ms.length && <span className="muted" style={{ fontSize: 22 }}>Sin integrantes todavía</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Intro de ronda ---------------- */
function RoundIntro({ state, rounds }: { state: GameState; rounds: Round[] }) {
  const idx = rounds.findIndex((r) => r.id === state.round_id);
  const r = rounds[idx];
  if (!r) return <Cover />;
  return (
    <div className="tv-frame" style={{ justifyContent: "center", padding: "0 144px", gap: 34 }}>
      <div aria-hidden className="display" style={{ position: "absolute", right: -60, top: "50%", transform: "translateY(-50%)", fontSize: 960, lineHeight: 1, color: "#141418" }}>
        {idx + 1}
      </div>
      <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 24, fontSize: 30, fontWeight: 800, letterSpacing: ".32em", color: "var(--gold)" }}>
        <span style={{ width: 84, height: 3, background: "var(--gold)" }} />
        RONDA {idx + 1} DE {rounds.length}
      </div>
      <h1 className="display anim-up" style={{ position: "relative", margin: 0, fontSize: 168, lineHeight: 0.92, maxWidth: 1320 }}>
        {r.title}
      </h1>
      {r.description && (
        <p style={{ position: "relative", margin: 0, fontSize: 39, lineHeight: 1.4, color: "var(--text-2)", maxWidth: 1150 }}>{r.description}</p>
      )}
      <div style={{ position: "absolute", left: 144, right: 144, bottom: 66, display: "grid", gridTemplateColumns: `repeat(${rounds.length}, minmax(0,1fr))`, gap: 15 }}>
        {rounds.map((x, i) => (
          <div key={x.id} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ height: 7, background: i < idx ? "var(--gold)" : i === idx ? "var(--red)" : "var(--line)" }} />
            <span style={{ fontSize: 21, fontWeight: 700, color: i === idx ? "var(--text)" : "var(--faint)" }}>
              {i + 1} · {x.title}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================================================================== */
/* Pregunta                                                            */
/* ================================================================== */

const OPT_COLORS = ["#F5F3EE", "#E0303F", "#C9A45C", "#8A8790", "#2FC0A0", "#4D7CF0"];
const LETTERS = "ABCDEF";

function Timer({ state, size = 270 }: { state: GameState; size?: number }) {
  const left = useCountdown(state);
  if (left == null) return null;
  const total = state.duration || 1;
  const frac = Math.max(0, Math.min(1, left / total));
  const c = 2 * Math.PI * 44;
  const secs = Math.ceil(left);
  const urgent = secs <= 5 && state.phase === "open";
  const label = secs >= 60 ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : String(secs).padStart(2, "0");
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }}>
      <svg viewBox="0 0 100 100" style={{ width: size, height: size, transform: "rotate(-90deg)" }} aria-hidden>
        <circle cx="50" cy="50" r="44" fill="none" stroke="#26262C" strokeWidth="8" />
        <circle cx="50" cy="50" r="44" fill="none" stroke={urgent ? "#FF5A66" : "var(--red)"} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke-dashoffset .2s linear" }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <span className={`display ${urgent ? "anim-pulse" : ""}`} style={{ fontSize: size * 0.44, lineHeight: 1 }}>{label}</span>
        <span style={{ fontSize: size * 0.07, fontWeight: 700, color: "var(--muted)", letterSpacing: ".2em" }}>
          {state.paused_left != null && state.phase === "open" ? "PAUSA" : "SEGUNDOS"}
        </span>
      </div>
    </div>
  );
}

function QHeader({ state, label }: { state: GameState; label?: string }) {
  const q = state.q!;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
      <Crest h={66} />
      <span style={{ fontSize: 27, fontWeight: 800, letterSpacing: ".2em", color: "var(--gold)", textTransform: "uppercase" }}>{label ?? q.roundTitle}</span>
      <span style={{ fontSize: 27, fontWeight: 600, color: "var(--muted)" }}>
        {q.index} de {q.total}
      </span>
      {q.isDouble && (
        <span className="badge-x2" style={{ marginLeft: "auto", fontSize: 39 }}>
          x2 PUNTOS DOBLES
        </span>
      )}
    </div>
  );
}

function AnsweredRow({ state, teams, list, label }: { state: GameState; teams: Team[]; list: number[]; label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: "auto" }}>
      <span style={{ fontSize: 24, fontWeight: 700, color: "var(--muted)", marginRight: 9 }}>{label}</span>
      {teams.map((t) => {
        const ok = list.includes(t.id);
        return (
          <span key={t.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 21px", border: `3px solid ${ok ? t.color : "#2E2E36"}`, background: ok ? "#1C1C22" : "transparent", fontSize: 27, fontWeight: 800, color: ok ? "var(--text)" : "var(--faint)" }}>
            <span className="dot" style={{ width: 18, height: 18, background: t.color }} />
            {t.name}
            <span>{ok ? "✓" : "…"}</span>
          </span>
        );
      })}
      {state.paused_left != null && state.phase === "open" && <span className="display anim-pulse" style={{ marginLeft: "auto", fontSize: 40, color: "var(--gold)" }}>EN PAUSA</span>}
    </div>
  );
}

function QuestionScreen({ state, teams, armed }: { state: GameState; teams: Team[]; armed: boolean }) {
  const q = state.q;
  if (!q) return <Cover />;
  if (state.phase === "betting") return <Betting state={state} teams={teams} />;
  if (q.isBet && state.phase === "revealed" && q.type === "verbal") return <ManualReveal state={state} teams={teams} />;
  switch (q.type) {
    case "mc":
      return <MC state={state} teams={teams} armed={armed} />;
    case "video_cut":
      return <VideoCut state={state} teams={teams} armed={armed} />;
    case "order":
      return <Order state={state} teams={teams} />;
    case "written":
      return <Written state={state} teams={teams} armed={armed} />;
    case "acting":
      return <Acting state={state} teams={teams} />;
    case "buzzer":
      return <Buzzer state={state} teams={teams} />;
    case "team_prompts":
      return <TeamPrompts state={state} teams={teams} />;
    default:
      return <Verbal state={state} teams={teams} armed={armed} />;
  }
}

/** Audio de la pregunta (suena al abrir). */
function AudioPlayer({ src, play }: { src: string; play: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    if (play) a.play().catch(() => {});
    else a.pause();
  }, [play, src]);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, background: "var(--surface)", border: "1px solid var(--line)", padding: "16px 22px", fontSize: 24, fontWeight: 700 }}>
      <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="var(--gold)" strokeWidth="2" aria-hidden>
        <path d="M11 5L6 9H2v6h4l5 4V5z" />
        <path d="M15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14" />
      </svg>
      <span className={play ? "anim-pulse" : ""}>{play ? "Escuchá con atención…" : "Audio listo"}</span>
      <audio ref={ref} src={src} preload="auto" />
    </div>
  );
}

function Media({ q, play, height }: { q: PublicQ; play: boolean; height: number }) {
  if (!q.mediaUrl) return null;
  if (q.mediaType === "image")
    return <img src={q.mediaUrl} alt="" style={{ maxHeight: height, maxWidth: "100%", objectFit: "contain", border: "1px solid var(--line)" }} />;
  if (q.mediaType === "audio") return <AudioPlayer src={q.mediaUrl} play={play} />;
  if (q.mediaType === "video")
    return <video src={q.mediaUrl} autoPlay={play} controls={false} playsInline style={{ maxHeight: height, maxWidth: "100%", background: "#000" }} />;
  return null;
}

function OptionCards({ state, teams, compact }: { state: GameState; teams: Team[]; compact?: boolean }) {
  const q = state.q!;
  const rev = state.phase === "revealed" ? state.reveal : null;
  const n = q.options.length;
  const cols = n === 4 ? 2 : n;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${compact ? 1 : cols}, minmax(0,1fr))`, gap: compact ? 16 : 27 }}>
      {q.options.map((o, i) => {
        const isOk = rev ? rev.correct === i : null;
        const pickers = rev ? rev.results.filter((r) => (r.choice as { index?: number } | null)?.index === i) : [];
        return (
          <div
            key={i}
            className={isOk ? "anim-pop" : ""}
            style={{ display: "flex", flexDirection: "column", gap: 14, background: isOk ? "var(--gold-bg)" : "var(--surface)", border: `3px solid ${isOk ? "var(--gold)" : "#2E2E36"}`, padding: compact ? "18px 22px" : "28px 32px", opacity: rev && !isOk ? 0.5 : 1, minHeight: compact ? 0 : n > 3 ? 150 : 210, justifyContent: "center" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
              <span className="display" style={{ width: compact ? 66 : 92, height: compact ? 66 : 92, flex: "none", background: rev ? (isOk ? "var(--gold)" : "var(--faint)") : OPT_COLORS[i % OPT_COLORS.length], color: "#0A0A0C", fontSize: compact ? 38 : 54, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {LETTERS[i]}
              </span>
              {o.image && <img src={o.image} alt="" style={{ height: compact ? 66 : 110, objectFit: "cover" }} />}
              <span style={{ fontSize: compact ? 33 : n > 3 ? 42 : 46, fontWeight: 700, lineHeight: 1.1 }}>{o.text}</span>
              {isOk && <span style={{ marginLeft: "auto", background: "var(--gold)", color: "#0A0A0C", fontSize: 21, fontWeight: 800, letterSpacing: ".12em", padding: "7px 14px", whiteSpace: "nowrap" }}>✓ CORRECTA</span>}
            </div>
            {rev && pickers.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                {pickers.map((r) => {
                  const t = teams.find((x) => x.id === r.team);
                  return t ? (
                    <span key={r.team} style={{ display: "flex", alignItems: "center", gap: 9, background: "var(--bg)", border: "1px solid var(--line-2)", padding: "7px 14px", fontSize: 22, fontWeight: 700 }}>
                      <span className="dot" style={{ background: t.color }} />
                      {t.name}
                    </span>
                  ) : null;
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PointsRow({ reveal, teams, q }: { reveal: Reveal; teams: Team[]; q: PublicQ }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${teams.length}, minmax(0,1fr))`, gap: 18, marginTop: "auto" }}>
      {teams.map((t) => {
        const r = reveal.results.find((x) => x.team === t.id);
        const pts = r?.points ?? 0;
        const label = q.isBet && r?.bet != null ? (pts >= 0 ? `+${fmt(pts)}` : `−${fmt(-pts)}`) : pts > 0 ? `+${fmt(pts)}` : "0";
        return (
          <div key={t.id} className="anim-up" style={{ borderTop: `7px solid ${t.color}`, background: "var(--surface)", padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontSize: 27, fontWeight: 800 }}>{t.name}</span>
            <span className="display" style={{ fontSize: 48, color: pts > 0 ? "var(--gold)" : pts < 0 ? "var(--bad)" : "var(--faint)" }}>{label}</span>
          </div>
        );
      })}
    </div>
  );
}

function MC({ state, teams, armed }: { state: GameState; teams: Team[]; armed: boolean }) {
  const q = state.q!;
  const showOpts = state.phase !== "ready";
  const hasMedia = !!q.mediaUrl && q.mediaType !== "audio";
  return (
    <div className="tv-frame" style={{ gap: 36 }}>
      <QHeader state={state} />
      <div style={{ display: "flex", alignItems: "center", gap: 60, flex: showOpts ? "none" : 1 }}>
        {hasMedia && <Media q={q} play={armed && state.phase === "open"} height={showOpts ? 330 : 600} />}
        <h1 className="display" style={{ flex: 1, margin: 0, fontSize: showOpts ? (q.prompt && q.prompt.length > 110 ? 64 : 96) : 120, lineHeight: 1.03, textTransform: "none" }}>{q.prompt}</h1>
        {state.phase !== "ready" && state.phase !== "revealed" && <Timer state={state} />}
      </div>
      {q.mediaType === "audio" && q.mediaUrl && <Media q={q} play={armed && state.phase === "open"} height={0} />}
      {showOpts ? <OptionCards state={state} teams={teams} /> : <div className="display anim-pulse" style={{ fontSize: 48, color: "var(--gold)" }}>Preparados…</div>}
      {state.phase === "revealed" && state.reveal ? (
        <PointsRow reveal={state.reveal} teams={teams} q={q} />
      ) : (
        showOpts && <AnsweredRow state={state} teams={teams} list={state.answered} label="YA RESPONDIERON" />
      )}
    </div>
  );
}

function VideoCut({ state, teams, armed }: { state: GameState; teams: Team[]; armed: boolean }) {
  const q = state.q!;
  const ref = useRef<HTMLVideoElement>(null);
  const [frozen, setFrozen] = useState(false);
  const cut = q.videoCutAt ?? null;

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (state.phase === "ready") {
      v.pause();
      v.currentTime = 0;
      setFrozen(false);
    } else if (state.phase === "open") {
      if (!frozen) {
        v.muted = !armed;
        v.play().catch(() => {});
      }
    } else if (state.phase === "revealed") {
      setFrozen(false);
      v.muted = !armed;
      v.play().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, armed]);

  const onTime = () => {
    const v = ref.current;
    if (!v || cut == null) return;
    if (state.phase !== "revealed" && v.currentTime >= cut) {
      v.pause();
      v.currentTime = cut;
      setFrozen(true);
    }
  };

  return (
    <div className="tv-frame" style={{ flexDirection: "row", gap: 54 }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 24, minWidth: 0 }}>
        <QHeader state={state} />
        <div style={{ position: "relative", flex: 1, background: "#000", border: "1px solid var(--line)", overflow: "hidden" }}>
          {q.mediaUrl ? (
            <video ref={ref} src={q.mediaUrl} playsInline preload="auto" onTimeUpdate={onTime} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          ) : (
            <div className="muted" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30 }}>Falta cargar el video</div>
          )}
          {frozen && state.phase !== "revealed" && (
            <div style={{ position: "absolute", inset: 0, background: "rgba(10,10,12,.55)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}>
              <svg viewBox="0 0 24 24" width="108" height="108" fill="none" stroke="#F5F3EE" strokeWidth="2" aria-hidden>
                <rect x="6" y="5" width="4" height="14" />
                <rect x="14" y="5" width="4" height="14" />
              </svg>
              <span className="display anim-pop" style={{ fontSize: 66 }}>¿Cómo terminó?</span>
            </div>
          )}
        </div>
        {q.prompt && <div style={{ fontSize: 30, fontWeight: 700, color: "var(--text-2)" }}>{q.prompt}</div>}
      </div>
      <div style={{ width: 600, display: "flex", flexDirection: "column", gap: 21 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 160 }}>
          <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: ".2em", color: "var(--muted)" }}>ELEGÍ EL FINAL</span>
          {state.phase === "open" || state.phase === "closed" ? <Timer state={state} size={150} /> : null}
        </div>
        {state.phase === "ready" ? <div className="display anim-pulse" style={{ fontSize: 40, color: "var(--gold)" }}>Mirá la jugada…</div> : <OptionCards state={state} teams={teams} compact />}
        {state.phase === "revealed" && state.reveal ? (
          <MiniPoints reveal={state.reveal} teams={teams} />
        ) : (
          <div style={{ marginTop: "auto", display: "flex", flexWrap: "wrap", gap: 10 }}>
            {teams.map((t) => {
              const ok = state.answered.includes(t.id);
              return (
                <span key={t.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", border: `2px solid ${ok ? t.color : "#2E2E36"}`, fontSize: 21, fontWeight: 800, color: ok ? "var(--text)" : "var(--faint)" }}>
                  <span className="dot" style={{ background: t.color }} />
                  {t.name} {ok ? "✓" : "…"}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function MiniPoints({ reveal, teams }: { reveal: Reveal; teams: Team[] }) {
  return (
    <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
      {teams.map((t) => {
        const r = reveal.results.find((x) => x.team === t.id);
        const pts = r?.points ?? 0;
        return (
          <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 12, background: "var(--surface)", borderLeft: `6px solid ${t.color}`, padding: "10px 16px", fontSize: 24, fontWeight: 800 }}>
            <span style={{ flex: 1 }}>{t.name}</span>
            <span className="display" style={{ fontSize: 34, color: pts > 0 ? "var(--gold)" : pts < 0 ? "var(--bad)" : "var(--faint)" }}>
              {pts > 0 ? `+${fmt(pts)}` : pts < 0 ? `−${fmt(-pts)}` : "0"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Order({ state, teams }: { state: GameState; teams: Team[] }) {
  const q = state.q!;
  const rev = state.phase === "revealed" ? state.reveal : null;
  const items = rev?.orderCorrect ?? q.items;
  const n = items.length || 1;
  const cols = n > 6 ? 4 : n;
  return (
    <div className="tv-frame" style={{ gap: 32 }}>
      <QHeader state={state} />
      <div style={{ display: "flex", alignItems: "center", gap: 48 }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
          <span className="kicker" style={{ fontSize: 24 }}>{rev ? "Orden correcto" : "Ordená desde el celular"}</span>
          <h1 className="display" style={{ margin: 0, fontSize: q.prompt && q.prompt.length > 80 ? 60 : 78, lineHeight: 1.02, textTransform: "none" }}>{q.prompt}</h1>
        </div>
        {(state.phase === "open" || state.phase === "closed") && <Timer state={state} size={210} />}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gap: 20 }}>
        {items.map((it, i) => (
          <div key={it.id} className={rev ? "anim-up" : ""} style={{ display: "flex", flexDirection: "column", gap: 14, animationDelay: `${i * 0.12}s` }}>
            {rev && (
              <span className="display" style={{ width: 66, height: 66, borderRadius: "50%", border: "3px solid var(--gold)", color: "var(--gold)", fontSize: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {i + 1}
              </span>
            )}
            <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12, minHeight: 120 }}>
              {it.image && <img src={it.image} alt="" style={{ height: n > 6 ? 120 : 180, objectFit: "cover", width: "100%" }} />}
              <span style={{ fontSize: n > 6 ? 26 : 30, fontWeight: 700, lineHeight: 1.2 }}>{it.text}</span>
            </div>
          </div>
        ))}
      </div>
      {rev ? (
        <div style={{ marginTop: "auto", display: "grid", gridTemplateColumns: `repeat(${teams.length}, minmax(0,1fr))`, gap: 18 }}>
          {teams.map((t) => {
            const r = rev.results.find((x) => x.team === t.id);
            const order = ((r?.choice as { order?: number[] } | null)?.order ?? []) as number[];
            const hits = order.filter((id, i) => id === i).length;
            const pts = r?.points ?? 0;
            return (
              <div key={t.id} style={{ background: "var(--surface)", borderLeft: `9px solid ${t.color}`, padding: "16px 22px", display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontSize: 27, fontWeight: 800 }}>{t.name}</span>
                  <span className="display" style={{ fontSize: 42, color: pts > 0 ? "var(--gold)" : pts < 0 ? "var(--bad)" : "var(--faint)" }}>
                    {r?.answered ? `${hits}/${n}` : "—"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 5 }}>
                  {Array.from({ length: n }).map((_, i) => (
                    <span key={i} style={{ flex: 1, height: 9, background: order[i] === i ? "var(--gold)" : "#2E2E36" }} />
                  ))}
                </div>
                <span style={{ fontSize: 22, fontWeight: 800, color: pts > 0 ? "var(--gold)" : pts < 0 ? "var(--bad)" : "var(--faint)" }}>
                  {pts > 0 ? `+${fmt(pts)}` : pts < 0 ? `−${fmt(-pts)}` : "0"} pts
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        state.phase !== "ready" && <AnsweredRow state={state} teams={teams} list={state.answered} label="YA ORDENARON" />
      )}
    </div>
  );
}

function Marks({ state, teams }: { state: GameState; teams: Team[] }) {
  const rev = state.reveal;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${teams.length}, minmax(0,1fr))`, gap: 18, marginTop: "auto" }}>
      {teams.map((t) => {
        const r = rev?.results.find((x) => x.team === t.id);
        const st = r?.correct;
        const pts = r?.points ?? 0;
        return (
          <div key={t.id} style={{ background: st ? "#12241F" : "var(--surface)", border: `2px solid ${st ? "var(--ok)" : st === false ? "#5a1d24" : "var(--line)"}`, borderTop: `7px solid ${t.color}`, padding: "16px 22px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 27, fontWeight: 800 }}>{t.name}</span>
            <span className="display" style={{ fontSize: 40, color: pts > 0 ? "var(--gold)" : pts < 0 ? "var(--bad)" : "var(--faint)" }}>
              {st == null ? "·" : pts > 0 ? `+${fmt(pts)}` : pts < 0 ? `−${fmt(-pts)}` : "✗"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Verbal({ state, teams, armed }: { state: GameState; teams: Team[]; armed: boolean }) {
  const q = state.q!;
  const rev = state.phase === "revealed";
  return (
    <div className="tv-frame" style={{ gap: 36 }}>
      <QHeader state={state} />
      <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 60 }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 30 }}>
          <span className="kicker" style={{ fontSize: 26 }}>Respuesta en voz alta</span>
          <h1 className="display" style={{ margin: 0, fontSize: q.prompt && q.prompt.length > 120 ? 72 : 100, lineHeight: 1.02, textTransform: "none" }}>{q.prompt}</h1>
          {q.mediaUrl && <Media q={q} play={armed && state.phase === "open"} height={380} />}
          {rev && state.reveal?.answerText && (
            <div className="anim-pop" style={{ alignSelf: "flex-start", background: "var(--gold-bg)", border: "3px solid var(--gold)", padding: "20px 28px", fontSize: 38, fontWeight: 800, maxWidth: 1400 }}>
              <span className="kicker" style={{ fontSize: 20, display: "block", marginBottom: 8 }}>Respuesta</span>
              {state.reveal.answerText}
            </div>
          )}
        </div>
        {(state.phase === "open" || state.phase === "closed") && <Timer state={state} size={300} />}
      </div>
      {(rev || (state.reveal?.results.length ?? 0) > 0) && <Marks state={state} teams={teams} />}
    </div>
  );
}

function Written({ state, teams, armed }: { state: GameState; teams: Team[]; armed: boolean }) {
  const q = state.q!;
  const rev = state.phase === "revealed" ? state.reveal : null;
  if (!rev) {
    return (
      <div className="tv-frame" style={{ gap: 36 }}>
        <QHeader state={state} />
        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 60 }}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 30 }}>
            <span className="kicker" style={{ fontSize: 26 }}>Al frente · cada uno escribe su respuesta</span>
            <h1 className="display" style={{ margin: 0, fontSize: q.prompt && q.prompt.length > 120 ? 72 : 100, lineHeight: 1.02, textTransform: "none" }}>{q.prompt}</h1>
            {q.mediaUrl && <Media q={q} play={armed && state.phase === "open"} height={380} />}
          </div>
          {(state.phase === "open" || state.phase === "closed") && <Timer state={state} size={300} />}
        </div>
        {state.phase === "ready" ? (
          <div className="display anim-pulse" style={{ fontSize: 48, color: "var(--gold)" }}>Agarren el celular del capitán…</div>
        ) : (
          <AnsweredRow state={state} teams={teams} list={state.answered} label="YA RESPONDIERON" />
        )}
      </div>
    );
  }
  return (
    <div className="tv-frame" style={{ gap: 28 }}>
      <QHeader state={state} />
      <h1 className="display" style={{ margin: 0, fontSize: 58, lineHeight: 1.05, textTransform: "none", color: "var(--text-2)" }}>{q.prompt}</h1>
      {rev.answerText && (
        <div className="anim-pop" style={{ alignSelf: "flex-start", background: "var(--gold-bg)", border: "3px solid var(--gold)", padding: "14px 24px", fontSize: 32, fontWeight: 800, maxWidth: 1600 }}>
          <span className="kicker" style={{ fontSize: 18, display: "block", marginBottom: 6 }}>Respuesta</span>
          {rev.answerText}
        </div>
      )}
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: `repeat(${teams.length}, minmax(0,1fr))`, gap: 20, minHeight: 0 }}>
        {teams.map((t, i) => {
          const r = rev.results.find((x) => x.team === t.id);
          const text = (r?.choice as { text?: string } | null)?.text;
          const st = r?.correct;
          const pts = r?.points ?? 0;
          return (
            <div key={t.id} className="anim-up" style={{ animationDelay: `${i * 0.25}s`, display: "flex", flexDirection: "column", background: st ? "#12241F" : st === false ? "#2A0C10" : "var(--surface)", border: `3px solid ${st ? "var(--ok)" : st === false ? "var(--red)" : "var(--line)"}`, borderTop: `10px solid ${t.color}`, padding: 22, gap: 14, minHeight: 0 }}>
              <span className="display" style={{ fontSize: 38, color: t.color }}>{t.name}</span>
              <span style={{ flex: 1, fontSize: text && text.length > 60 ? 28 : 38, fontWeight: 800, lineHeight: 1.2, overflow: "hidden", color: text ? "var(--text)" : "var(--faint)" }}>{text ? `“${text}”` : "Sin respuesta"}</span>
              {q.isBet && <span style={{ fontSize: 20, fontWeight: 700, color: "var(--gold)" }}>Apostó {fmt(r?.bet ?? 0)}</span>}
              <span className="display" style={{ fontSize: 52, lineHeight: 1, color: pts > 0 ? "var(--gold)" : pts < 0 ? "var(--bad)" : st === false ? "var(--bad)" : "var(--faint)" }}>
                {st == null ? "·" : pts > 0 ? `+${fmt(pts)}` : pts < 0 ? `−${fmt(-pts)}` : "✗"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Acting({ state, teams }: { state: GameState; teams: Team[] }) {
  const q = state.q!;
  const t = teams.find((x) => x.id === state.acting_team);
  return (
    <div className="tv-frame" style={{ alignItems: "center", justifyContent: "center", gap: 24, textAlign: "center", background: t ? `radial-gradient(ellipse 55% 60% at 50% 50%, ${t.color}38, transparent 70%)` : undefined }}>
      <div style={{ position: "absolute", top: 60, left: 84, right: 84, display: "flex", justifyContent: "space-between", fontSize: 27, fontWeight: 800, letterSpacing: ".2em" }}>
        <span className="gold" style={{ textTransform: "uppercase" }}>{q.roundTitle}</span>
        <span className="muted">
          {q.index} de {q.total}
        </span>
      </div>
      {t ? (
        <>
          <div className="display anim-pop" style={{ background: t.color, color: inkOn(t.color), padding: "14px 34px", fontSize: 52 }}>Equipo {t.name}</div>
          <h1 className="display" style={{ margin: 0, fontSize: 170, lineHeight: 0.95 }}>{state.phase === "revealed" ? "¡Tiempo!" : "Están actuando"}</h1>
          {state.phase !== "ready" ? <BigClock state={state} /> : <div className="display anim-pulse" style={{ fontSize: 60, color: "var(--gold)" }}>Prepárense…</div>}
        </>
      ) : (
        <h1 className="display" style={{ margin: 0, fontSize: 140, lineHeight: 0.95 }}>¿Quién actúa?</h1>
      )}
      <p style={{ margin: 0, fontSize: 36, lineHeight: 1.4, color: "var(--text-2)", maxWidth: 1300 }}>{q.prompt}</p>
      {(state.reveal?.results.length ?? 0) > 0 && (
        <div style={{ position: "absolute", left: 84, right: 84, bottom: 54 }}>
          <Marks state={state} teams={teams} />
        </div>
      )}
    </div>
  );
}

function BigClock({ state }: { state: GameState }) {
  const left = useCountdown(state);
  if (left == null) return null;
  const s = Math.ceil(left);
  return (
    <div className={`display ${s <= 5 && state.phase === "open" ? "anim-pulse" : ""}`} style={{ fontSize: 300, lineHeight: 0.9, color: s <= 5 ? "#FF5A66" : "var(--text)" }}>
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </div>
  );
}

function Buzzer({ state, teams }: { state: GameState; teams: Team[] }) {
  const q = state.q!;
  const first = teams.find((t) => t.id === state.buzz_order[0]?.team);
  return (
    <div className="tv-frame" style={{ flexDirection: "row", gap: 72 }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 33, minWidth: 0 }}>
        <QHeader state={state} />
        <p style={{ margin: 0, fontSize: 48, lineHeight: 1.25, fontWeight: 700, color: "var(--text-2)" }}>{q.prompt}</p>
        {state.phase === "revealed" && state.reveal?.answerText && (
          <div className="anim-pop" style={{ alignSelf: "flex-start", background: "var(--gold-bg)", border: "3px solid var(--gold)", padding: "16px 24px", fontSize: 32, fontWeight: 800 }}>{state.reveal.answerText}</div>
        )}
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 9 }}>
          {first ? (
            <>
              <span style={{ fontSize: 33, fontWeight: 800, letterSpacing: ".2em", color: "var(--muted)" }}>APRETÓ PRIMERO</span>
              <div className="display anim-pop" style={{ fontSize: 250, lineHeight: 0.88, color: first.color }}>{first.name}</div>
              <span style={{ fontSize: 39, fontWeight: 600 }}>Responde en voz alta. El conductor decide.</span>
            </>
          ) : state.phase === "open" ? (
            <div className="display anim-pulse" style={{ fontSize: 160, lineHeight: 0.9, color: "var(--red)" }}>¡A apretar!</div>
          ) : (
            <div className="display" style={{ fontSize: 90, color: "var(--gold)" }}>Preparen el dedo…</div>
          )}
        </div>
      </div>
      <div style={{ width: 600, display: "flex", flexDirection: "column", gap: 18, justifyContent: "center" }}>
        <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: ".2em", color: "var(--muted)" }}>ORDEN DE LLEGADA</span>
        {state.buzz_order.map((b, i) => {
          const t = teams.find((x) => x.id === b.team);
          if (!t) return null;
          const mark = state.reveal?.results.find((r) => r.team === t.id)?.correct;
          return (
            <div key={b.team} className="anim-up" style={{ display: "flex", alignItems: "center", gap: 24, background: i === 0 ? "#12241F" : "var(--surface)", border: `3px solid ${i === 0 ? t.color : "var(--line)"}`, padding: "20px 26px" }}>
              <span className="display" style={{ fontSize: 48, width: 42, color: i === 0 ? t.color : "var(--faint)" }}>{i + 1}</span>
              <span className="dot" style={{ width: 21, height: 21, background: t.color }} />
              <span style={{ flex: 1, fontSize: 36, fontWeight: 800 }}>{t.name}</span>
              <span style={{ fontSize: 27, fontWeight: 700, color: mark ? "var(--ok)" : mark === false ? "var(--bad)" : "var(--muted)" }}>
                {mark ? "✓" : mark === false ? "✗" : i === 0 ? "0,00 s" : `+${(b.ms / 1000).toFixed(2).replace(".", ",")} s`}
              </span>
            </div>
          );
        })}
        {!state.buzz_order.length && <span className="muted" style={{ fontSize: 27 }}>Nadie apretó todavía</span>}
      </div>
    </div>
  );
}

function TeamPrompts({ state, teams }: { state: GameState; teams: Team[] }) {
  const q = state.q!;
  const show = state.phase !== "ready";
  return (
    <div className="tv-frame" style={{ gap: 30 }}>
      <QHeader state={state} />
      <div style={{ display: "flex", alignItems: "center", gap: 48 }}>
        <h1 className="display" style={{ flex: 1, margin: 0, fontSize: 72, lineHeight: 1.02, textTransform: "none" }}>{q.prompt}</h1>
        {(state.phase === "open" || state.phase === "closed") && <Timer state={state} size={210} />}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${teams.length}, minmax(0,1fr))`, gap: 20, flex: 1 }}>
        {teams.map((t, i) => {
          const r = state.reveal?.results.find((x) => x.team === t.id);
          return (
            <div key={t.id} className="card anim-up" style={{ borderTop: `10px solid ${t.color}`, padding: 24, display: "flex", flexDirection: "column", gap: 18, animationDelay: `${i * 0.1}s`, background: r?.correct ? "#12241F" : undefined }}>
              <span className="display" style={{ fontSize: 42, color: t.color }}>{t.name}</span>
              <span style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.3 }}>{show ? state.team_prompts[String(t.id)] ?? "—" : <span className="muted">Consigna oculta</span>}</span>
              {r && r.correct != null && (
                <span className="display" style={{ marginTop: "auto", fontSize: 44, color: (r.points ?? 0) > 0 ? "var(--gold)" : "var(--bad)" }}>
                  {(r.points ?? 0) > 0 ? `+${fmt(r.points)}` : (r.points ?? 0) < 0 ? `−${fmt(-r.points)}` : "✗"}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Final: apuestas ---------------- */
function Betting({ state, teams }: { state: GameState; teams: Team[] }) {
  return (
    <div className="tv-frame" style={{ gap: 36, background: "radial-gradient(ellipse 70% 50% at 50% 0%, #2A2214, #0A0A0C 70%)" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
        <span style={{ fontSize: 27, fontWeight: 800, letterSpacing: ".3em", color: "var(--gold)", textTransform: "uppercase" }}>
          {state.q?.roundTitle} · Desafío {state.q?.index} de {state.q?.total}
        </span>
        <h1 className="display" style={{ margin: 0, fontSize: 114, lineHeight: 1 }}>El sobre de la final</h1>
        <span style={{ fontSize: 39, fontWeight: 600, color: "var(--text-2)" }}>¿Arriesgás o asegurás? Aciertan: suman lo apostado. Fallan: lo pierden.</span>
      </div>
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: `repeat(${teams.length}, minmax(0,1fr))`, gap: 24 }}>
        {teams.map((t) => {
          const sealed = state.bet_teams.includes(t.id);
          return (
            <div key={t.id} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <span className="dot" style={{ width: 21, height: 21, background: t.color }} />
                <span style={{ fontSize: 33, fontWeight: 800 }}>{t.name}</span>
                <span style={{ marginLeft: "auto", fontSize: 24, fontWeight: 700, color: "var(--muted)" }}>{fmt(t.score)} pts</span>
              </div>
              <div className={sealed ? "anim-pop" : ""} style={{ flex: 1, position: "relative", background: sealed ? "var(--gold-bg)" : "var(--surface)", border: "3px solid var(--gold)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, overflow: "hidden" }}>
                <div aria-hidden style={{ position: "absolute", left: 0, right: 0, top: 0, height: "46%", background: "linear-gradient(to bottom right, transparent 49.6%, rgba(201,164,92,.5) 50%, transparent 50.4%),linear-gradient(to bottom left, transparent 49.6%, rgba(201,164,92,.5) 50%, transparent 50.4%)" }} />
                <span style={{ position: "relative", fontSize: 21, fontWeight: 800, letterSpacing: ".2em", color: sealed ? "var(--gold)" : "var(--faint)" }}>{sealed ? "APUESTA SELLADA" : "ESPERANDO…"}</span>
                <span className="display" style={{ position: "relative", fontSize: 120, lineHeight: 1, color: sealed ? "var(--text)" : "#3A3A42" }}>{sealed ? "✓" : "?"}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 42, fontSize: 25, fontWeight: 600, color: "var(--muted)" }}>
        <span>Tope: la mitad de tus puntos (mínimo 500)</span>
        <span>·</span>
        <span>La apuesta no se cambia</span>
        <span>·</span>
        <span>Todavía nadie ve la consigna</span>
      </div>
    </div>
  );
}

/** Revelación de las preguntas de apuesta que corrige el conductor. */
function ManualReveal({ state, teams }: { state: GameState; teams: Team[] }) {
  const q = state.q!;
  const rev = state.reveal;
  return (
    <div className="tv-frame" style={{ gap: 30, background: "radial-gradient(ellipse 70% 50% at 50% 0%, #2A2214, #0A0A0C 70%)" }}>
      <QHeader state={state} />
      <h1 className="display" style={{ margin: 0, fontSize: 64, lineHeight: 1.05, textTransform: "none", color: "var(--text-2)" }}>{q.prompt}</h1>
      {rev?.answerText && (
        <div className="anim-pop" style={{ alignSelf: "flex-start", background: "var(--gold-bg)", border: "3px solid var(--gold)", padding: "16px 26px", fontSize: 34, fontWeight: 800 }}>{rev.answerText}</div>
      )}
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: `repeat(${teams.length}, minmax(0,1fr))`, gap: 24 }}>
        {teams.map((t) => {
          const r = rev?.results.find((x) => x.team === t.id);
          const done = r?.correct != null;
          const pts = r?.points ?? 0;
          return (
            <div key={t.id} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span className="dot" style={{ width: 20, height: 20, background: t.color }} />
                <span style={{ fontSize: 32, fontWeight: 800 }}>{t.name}</span>
              </div>
              <div className={done ? "anim-pop" : ""} style={{ flex: 1, background: done ? (pts >= 0 && r?.correct ? "#12241F" : "#2A0C10") : "var(--gold-bg)", border: `3px solid ${done ? (r?.correct ? "var(--ok)" : "var(--red)") : "var(--gold)"}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
                <span style={{ fontSize: 21, fontWeight: 800, letterSpacing: ".2em", color: "var(--gold)" }}>APOSTÓ</span>
                <span className="display" style={{ fontSize: 96, lineHeight: 1 }}>{r?.bet != null ? fmt(r.bet) : "0"}</span>
                {done && (
                  <span className="display" style={{ fontSize: 60, color: r?.correct ? "var(--ok)" : "var(--bad)" }}>
                    {r?.correct ? `+${fmt(pts)}` : pts < 0 ? `−${fmt(-pts)}` : "0"}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Ranking ---------------- */
function Ranking({ state, teams }: { state: GameState; teams: Team[] }) {
  const sorted = rankTeams(teams);
  const max = Math.max(1, ...sorted.map((t) => t.score));
  const roundIdx = state.q ? `${state.q.roundTitle}` : "";
  return (
    <div className="tv-frame" style={{ gap: 36, padding: "66px 96px 60px" }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
          {roundIdx && <span style={{ fontSize: 27, fontWeight: 800, letterSpacing: ".2em", color: "var(--gold)", textTransform: "uppercase" }}>{roundIdx}</span>}
          <h1 className="display" style={{ margin: 0, fontSize: 108, lineHeight: 1 }}>Tabla de posiciones</h1>
        </div>
        <Crest h={144} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18, flex: 1 }}>
        {sorted.map((t, i) => {
          const prev = state.rank_prev[String(t.id)];
          const d = prev ? prev - (i + 1) : 0;
          return (
            <div key={t.id} className="anim-up" style={{ flex: 1, display: "flex", alignItems: "center", gap: 33, background: i === 0 ? "var(--gold-bg)" : "var(--surface)", border: `1px solid ${i === 0 ? "var(--gold)" : "var(--line)"}`, padding: "0 39px", animationDelay: `${(sorted.length - i) * 0.12}s` }}>
              <span className="display" style={{ fontSize: 81, width: 66, color: i === 0 ? "var(--gold)" : "var(--faint)" }}>{i + 1}</span>
              <span style={{ width: 15, alignSelf: "stretch", margin: "21px 0", background: t.color }} />
              <span className="display" style={{ width: 330, fontSize: 63, lineHeight: 1 }}>{t.name}</span>
              <div style={{ flex: 1, height: 21, background: "var(--surface-2)" }}>
                <div style={{ height: "100%", width: `${(t.score / max) * 100}%`, background: t.color, transition: "width 1s ease" }} />
              </div>
              <span style={{ width: 150, textAlign: "right", fontSize: 33, fontWeight: 800, color: d > 0 ? "var(--ok)" : d < 0 ? "var(--bad)" : "var(--faint)" }}>
                {d > 0 ? `▲ ${d}` : d < 0 ? `▼ ${-d}` : "="}
              </span>
              <span className="display" style={{ width: 270, textAlign: "right", fontSize: 84, lineHeight: 1 }}>{fmt(t.score)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Podio ---------------- */
function Podium({ teams }: { teams: Team[] }) {
  const sorted = rankTeams(teams);
  const champ = sorted[0];
  const conf = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: `${(i * 137) % 100}%`,
        delay: `${(i % 14) * 0.35}s`,
        dur: `${4 + (i % 5)}s`,
        color: ["var(--gold)", "var(--red)", "#F5F3EE"][i % 3],
      })),
    []
  );
  if (!champ) return <Cover />;
  const pod = [sorted[1], sorted[0], sorted[2]].filter(Boolean) as Team[];
  const heights: Record<number, number> = { 0: 390, 1: 285, 2: 210 };
  return (
    <div className="tv-frame" style={{ alignItems: "center", paddingTop: 54, background: "radial-gradient(ellipse 60% 60% at 50% 30%, #3A2C12, #0A0A0C 72%)" }}>
      {conf.map((c, i) => (
        <span key={i} aria-hidden style={{ position: "absolute", top: -60, left: c.left, width: 15, height: 33, background: c.color, animation: `fall ${c.dur} linear ${c.delay} infinite` }} />
      ))}
      <span style={{ position: "relative", fontSize: 30, fontWeight: 800, letterSpacing: ".36em", color: "var(--gold)" }}>CAMPEÓN DEL DESAFÍO MERENGUE 2026</span>
      <h1 className="display anim-pop" style={{ position: "relative", margin: "9px 0 0", fontSize: 225, lineHeight: 1, color: champ.color, textShadow: "0 0 90px rgba(217,180,90,.45)" }}>
        Equipo {champ.name}
      </h1>
      <div style={{ position: "relative", marginTop: "auto", display: "flex", alignItems: "flex-end", gap: 21 }}>
        {pod.map((t) => {
          const pos = sorted.indexOf(t);
          return (
            <div key={t.id} className="anim-up" style={{ width: 390, display: "flex", flexDirection: "column", alignItems: "center", gap: 15, animationDelay: `${(2 - pos) * 0.4}s` }}>
              <span className="display" style={{ fontSize: 51 }}>{t.name}</span>
              <span style={{ fontSize: 30, fontWeight: 700, color: "var(--text-2)" }}>{fmt(t.score)} pts</span>
              <div style={{ width: "100%", height: heights[pos], background: pos === 0 ? "var(--gold)" : "var(--surface-2)", borderTop: `12px solid ${t.color}`, display: "flex", justifyContent: "center", paddingTop: 21 }}>
                <span className="display" style={{ fontSize: 126, lineHeight: 1, color: pos === 0 ? "#0A0A0C" : "var(--text)" }}>{pos + 1}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

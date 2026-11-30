"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, fmt, rankTeams, useConnectedTeams, useCountdown, useGame } from "@/lib/client";
import type { GameState, Question, Round, Screen, Team } from "@/lib/types";
import { AUTO_TYPES, PHONE_TYPES, QTYPE_LABEL } from "@/lib/types";

interface Current {
  state: GameState;
  teams: Team[];
  tokens: { team_id: number; token: string }[];
  questions: Pick<Question, "id" | "round_id" | "position" | "type" | "prompt" | "is_bet" | "is_double" | "host_notes">[];
  rounds: Round[];
  question: Question | null;
  answers: { team_id: number; choice: { index?: number; order?: number[]; text?: string; manual?: boolean }; elapsed_ms: number; is_correct: boolean | null; points: number | null }[];
  bets: { team_id: number; amount: number; result: number | null }[];
  secrets: Record<string, string>;
  log: { id: number; team_id: number; delta: number; reason: string }[];
}

const SCREENS: { id: Screen; label: string }[] = [
  { id: "cover", label: "Portada" },
  { id: "join", label: "Sumate (QR)" },
  { id: "teams", label: "Equipos" },
  { id: "ranking", label: "Ranking" },
  { id: "podium", label: "Podio" },
];
const LETTERS = "ABCDEF";

export default function Control() {
  const { state, teams } = useGame();
  const connected = useConnectedTeams();
  const [cur, setCur] = useState<Current | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<"juego" | "puntos" | "preguntas">("juego");

  const load = useCallback(async () => {
    try {
      setCur(await api<Current>("/api/host/current"));
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);
  const key = state ? `${state.updated_at}|${teams.map((t) => t.score).join(",")}` : "";
  useEffect(() => {
    load();
  }, [key, load]);

  // Las correcciones (✓/✗) se encolan: el botón responde al instante y se mandan una atrás de otra.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [pending, setPending] = useState<Record<number, boolean | null>>({});

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    if (action === "mark") {
      const team = Number(extra.team);
      setPending((p) => ({ ...p, [team]: extra.correct as boolean | null }));
      queue.current = queue.current
        .then(() => api("/api/host/action", { action, ...extra }))
        .catch((e) => setErr((e as Error).message))
        .then(() => load())
        .finally(() =>
          setPending((p) => {
            const n = { ...p };
            if (n[team] === extra.correct) delete n[team];
            return n;
          })
        );
      return;
    }
    setBusy(true);
    setErr("");
    try {
      await api("/api/host/action", { action, ...extra });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
    load();
  };

  if (!state || !cur) return <main style={{ padding: 24 }} className="muted anim-pulse">Cargando…</main>;

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <header className="phone-head" style={{ borderBottom: "1px solid var(--line)" }}>
        <span className="kicker">Conductor</span>
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700 }}>
          {teams.map((t) => (
            <span key={t.id} title={`${t.name}: ${connected.includes(t.id) ? "conectado" : "sin conectar"}`} className="dot" style={{ background: connected.includes(t.id) ? t.color : "transparent", border: `2px solid ${t.color}` }} />
          ))}
          <span className="muted" style={{ marginLeft: 4 }}>{connected.length}/{teams.length} capitanes</span>
        </span>
      </header>
      <nav style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", borderBottom: "1px solid var(--line)" }}>
        {(["juego", "puntos", "preguntas"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className="btn" style={{ border: "none", borderBottom: tab === t ? "3px solid var(--gold)" : "3px solid transparent", background: "transparent", textTransform: "capitalize" }}>
            {t}
          </button>
        ))}
      </nav>
      {err && <div className="error-box" style={{ margin: 12 }}>{err}</div>}
      <main style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
        {tab === "juego" && <GameTab cur={cur} state={state} teams={teams} act={act} busy={busy} pending={pending} />}
        {tab === "puntos" && <PointsTab cur={cur} teams={teams} act={act} busy={busy} />}
        {tab === "preguntas" && (
          <QuestionsTab
            cur={cur}
            state={state}
            onGo={async (id) => {
              await act("goto", { id, intro: false });
              setTab("juego");
            }}
          />
        )}
      </main>
    </div>
  );
}

/* ---------------- Juego ---------------- */
function GameTab({ cur, state, teams, act, busy, pending }: { cur: Current; state: GameState; teams: Team[]; act: (a: string, x?: Record<string, unknown>) => Promise<void>; busy: boolean; pending: Record<number, boolean | null> }) {
  const q = cur.question;
  const left = useCountdown(state);
  const auto = q ? AUTO_TYPES.includes(q.type) : false;
  const phone = q ? PHONE_TYPES.includes(q.type) : false;
  const written = q?.type === "written";

  return (
    <>
      {/* Qué se ve en la tele */}
      <section className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
        <span className="kicker" style={{ color: "var(--muted)" }}>En la tele ahora</span>
        {state.screen === "question" || state.screen === "round_intro" ? (
          q ? (
            <>
              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--gold)" }}>
                {state.q?.roundTitle} · {state.q?.index}/{state.q?.total} · {QTYPE_LABEL[q.type]}
                {q.is_bet ? " · APUESTA" : ""}
                {state.screen === "round_intro" ? " · (intro de ronda)" : ""}
              </span>
              <span style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.3 }}>{q.prompt}</span>
              {(q.type === "mc" || q.type === "video_cut") && q.correct != null && (
                <span style={{ fontSize: 14, color: "var(--text-2)" }}>
                  Correcta: <b>{LETTERS[q.correct]} · {q.options[q.correct]?.text}</b>
                </span>
              )}
              {q.answer_text && <span style={{ fontSize: 14, color: "var(--text-2)" }}>Respuesta: <b>{q.answer_text}</b></span>}
              {q.host_notes && <span style={{ fontSize: 13, background: "var(--gold-bg)", border: "1px solid var(--gold)", padding: "8px 10px" }}>{q.host_notes}</span>}
              <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".12em", color: "var(--muted)" }}>FASE: {phaseLabel(state.phase)}</span>
            </>
          ) : (
            <span>Sin pregunta</span>
          )
        ) : (
          <span style={{ fontSize: 17, fontWeight: 700 }}>{SCREENS.find((s) => s.id === state.screen)?.label ?? state.screen}</span>
        )}
      </section>

      {/* Cronómetro */}
      {state.screen === "question" && state.duration != null && (state.phase === "open" || state.phase === "closed") && (
        <section style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--surface)", padding: "10px 14px", gap: 8, flexWrap: "wrap" }}>
          <span className="display" style={{ fontSize: 40, lineHeight: 1, color: "var(--red)" }}>
            {left != null ? `${String(Math.floor(Math.ceil(left) / 60)).padStart(2, "0")}:${String(Math.ceil(left) % 60).padStart(2, "0")}` : "--:--"}
          </span>
          {state.phase === "open" && (
            <div className="row">
              {state.paused_left != null ? (
                <button className="btn" disabled={busy} onClick={() => act("resume")}>▶ Seguir</button>
              ) : (
                <button className="btn" disabled={busy} onClick={() => act("pause")}>❚❚ Pausa</button>
              )}
              <button className="btn" disabled={busy} onClick={() => act("add_time", { seconds: 10 })}>+10s</button>
              <button className="btn" disabled={busy} onClick={() => act("close")}>Cerrar</button>
            </div>
          )}
        </section>
      )}

      {/* Acciones principales según la fase */}
      <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {state.screen === "round_intro" && (
          <button className="btn btn-red btn-lg" disabled={busy} onClick={() => act("show_question")}>MOSTRAR PREGUNTA</button>
        )}
        {state.screen === "question" && state.phase === "betting" && (
          <>
            <TeamStatus teams={teams} label="Apuestas selladas" done={state.bet_teams} detail={(id) => { const b = cur.bets.find((x) => x.team_id === id); return b ? fmt(b.amount) : "esperando"; }} />
            <button className="btn btn-gold btn-lg" disabled={busy} onClick={() => act("close_bets")}>CERRAR APUESTAS Y MOSTRAR CONSIGNA</button>
          </>
        )}
        {state.screen === "question" && q?.type === "acting" && state.phase !== "betting" && (
          <div className="card" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="kicker" style={{ color: "var(--muted)" }}>¿Qué equipo actúa?</span>
            {teams.map((t) => (
              <button key={t.id} className="btn" disabled={busy} onClick={() => act("acting_team", { team: t.id })} style={{ justifyContent: "flex-start", borderColor: state.acting_team === t.id ? t.color : undefined, borderWidth: state.acting_team === t.id ? 3 : 1, textAlign: "left", height: "auto", padding: "10px 12px" }}>
                <span className="dot" style={{ background: t.color }} />
                <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span>{t.name}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>{cur.secrets[String(t.id)] || "—"}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {state.screen === "question" && state.phase === "ready" && (
          <button className="btn btn-red btn-lg" disabled={busy || (q?.type === "acting" && !state.acting_team)} onClick={() => act("start")}>
            {q?.type === "buzzer" ? "HABILITAR PULSADOR" : "INICIAR CRONÓMETRO"}
          </button>
        )}
        {state.screen === "question" && state.phase === "ready" && q && !phone && q.type !== "acting" && (
          <button className="btn btn-gold" disabled={busy} onClick={() => act("reveal")}>MOSTRAR RESPUESTA SIN CRONÓMETRO</button>
        )}
        {state.screen === "question" && state.phase === "ready" && q && !phone && (
          <span className="muted" style={{ fontSize: 13 }}>El cronómetro es opcional en esta pregunta: podés corregir con ✓/✗ directamente.</span>
        )}
        {state.screen === "question" && (state.phase === "open" || state.phase === "closed") && q?.type !== "acting" && (
          <>
            {phone && <TeamStatus teams={teams} label="Respondieron" done={state.answered} detail={(id) => answerLabel(cur, id)} />}
            {q?.type === "buzzer" && <TeamStatus teams={teams} label="Pulsador" done={state.buzz_order.map((b) => b.team)} detail={(id) => { const i = state.buzz_order.findIndex((b) => b.team === id); return i < 0 ? "—" : `${i + 1}°`; }} />}
            <button className="btn btn-gold btn-lg" disabled={busy} onClick={() => act("reveal")}>{auto ? "REVELAR RESPUESTA" : written ? "REVELAR RESPUESTAS" : "TERMINAR Y CORREGIR"}</button>
          </>
        )}
        {state.screen === "question" && q?.type === "acting" && (state.phase === "open" || state.phase === "closed") && (
          <button className="btn btn-gold btn-lg" disabled={busy} onClick={() => act("close")}>TERMINAR ACTUACIÓN</button>
        )}

        {/* Corrección manual (o corregir una automática) */}
        {state.screen === "question" && q && (state.phase === "revealed" || (!auto && !written && (state.phase === "closed" || state.phase === "open" || state.phase === "ready"))) && (
          <MarkPanel cur={cur} state={state} teams={teams} act={act} pending={pending} />
        )}

        {state.screen === "question" && q && state.phase !== "betting" && state.phase !== "revealed" && (
          <label className="row" style={{ justifyContent: "space-between", background: "var(--gold-bg)", border: "1px solid var(--gold)", padding: "10px 14px", fontWeight: 800 }}>
            <span>Puntos dobles x2</span>
            <input type="checkbox" checked={q.is_double} disabled={busy} onChange={() => act("double")} style={{ width: 24, height: 24, accentColor: "var(--gold)" }} />
          </label>
        )}

        <NextUp cur={cur} state={state} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 10 }}>
          <button className="btn btn-lg" disabled={busy} onClick={() => act("prev")}>‹ Anterior</button>
          <button className="btn btn-red btn-lg" disabled={busy} onClick={() => act("next")}>
            {state.question_id ? "SIGUIENTE PREGUNTA ›" : "EMPEZAR EL JUEGO ›"}
          </button>
        </div>
        {state.screen === "question" && state.phase === "revealed" && (
          <button className="btn btn-gold" disabled={busy} onClick={() => act("screen", { screen: "ranking" })}>Mostrar ranking</button>
        )}
      </section>

      {/* Pantallas */}
      <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span className="kicker" style={{ color: "var(--muted)" }}>Poner en la tele</span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8 }}>
          {SCREENS.map((s) => (
            <button key={s.id} className="btn" disabled={busy} onClick={() => act("screen", { screen: s.id })} style={{ borderColor: state.screen === s.id ? "var(--gold)" : undefined }}>
              {s.label}
            </button>
          ))}
          {state.question_id && state.screen !== "question" && (
            <button className="btn" disabled={busy} onClick={() => act("show_question")}>Volver a la pregunta</button>
          )}
        </div>
      </section>
    </>
  );
}

/** Adelanto de la próxima pregunta, para preparar a la gente ANTES de que salga en la tele. */
function NextUp({ cur, state }: { cur: Current; state: GameState }) {
  const qs = cur.questions;
  const idx = qs.findIndex((x) => x.id === state.question_id);
  const next = idx < 0 ? qs[0] : qs[idx + 1];
  if (!next) return <div className="muted" style={{ fontSize: 14, fontWeight: 700 }}>No hay más preguntas: la siguiente pantalla es el podio.</div>;
  const round = cur.rounds.find((r) => r.id === next.round_id);
  const inRound = qs.filter((x) => x.round_id === next.round_id);
  const pos = inRound.findIndex((x) => x.id === next.id) + 1;
  const newRound = !state.round_id || state.round_id !== next.round_id;
  return (
    <div style={{ border: "1px dashed var(--line-2)", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
      <span className="kicker" style={{ color: "var(--muted)" }}>Siguiente pregunta (todavía no está en la tele)</span>
      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--gold)" }}>
        {newRound ? "NUEVA RONDA · " : ""}
        {round?.title} · {pos}/{inRound.length} · {QTYPE_LABEL[next.type]}
        {next.is_bet ? " · APUESTA" : ""}
        {next.is_double ? " · x2" : ""}
      </span>
      <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>{next.prompt}</span>
      {next.host_notes ? (
        <span style={{ fontSize: 15, fontWeight: 700, background: "var(--gold-bg)", border: "1px solid var(--gold)", padding: "8px 10px" }}>
          Avisá antes: {next.host_notes}
        </span>
      ) : null}
    </div>
  );
}

function phaseLabel(p: string) {
  return ({ idle: "—", betting: "apostando", ready: "lista (sin cronómetro)", open: "abierta", closed: "cerrada", revealed: "revelada" } as Record<string, string>)[p] ?? p;
}

function answerLabel(cur: Current, id: number) {
  const a = cur.answers.find((x) => x.team_id === id);
  if (!a) return "esperando";
  const t = `${(a.elapsed_ms / 1000).toFixed(1).replace(".", ",")} s`;
  if (a.choice.text) return `"${a.choice.text.length > 28 ? a.choice.text.slice(0, 28) + "…" : a.choice.text}" · ${t}`;
  if (a.choice.order) return `ordenó · ${t}`;
  if (a.choice.index != null) return `${LETTERS[a.choice.index]} · ${t}`;
  return "—";
}

function TeamStatus({ teams, label, done, detail }: { teams: Team[]; label: string; done: number[]; detail: (id: number) => string }) {
  return (
    <div className="card" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
      <span className="kicker" style={{ color: "var(--muted)" }}>{label} ({done.length}/{teams.length})</span>
      {teams.map((t) => (
        <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, fontWeight: 700 }}>
          <span className="dot" style={{ background: t.color }} />
          <span style={{ flex: 1 }}>{t.name}</span>
          <span style={{ color: done.includes(t.id) ? "var(--text)" : "var(--faint)" }}>{detail(t.id)}</span>
        </div>
      ))}
    </div>
  );
}

function MarkPanel({ cur, state, teams, act, pending }: { cur: Current; state: GameState; teams: Team[]; act: (a: string, x?: Record<string, unknown>) => Promise<void>; pending: Record<number, boolean | null> }) {
  const q = cur.question!;
  const rows = q.type === "acting" && state.acting_team ? teams.filter((t) => t.id === state.acting_team) : teams;
  return (
    <div className="card" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
      <span className="kicker" style={{ color: "var(--muted)" }}>
        {q.is_bet ? "¿Acertaron? (suma o resta lo apostado)" : `¿Acertaron? (+${fmt(q.points * (q.is_double ? 2 : 1))})`}
      </span>
      {rows.map((t) => {
        const r0 = state.reveal?.results.find((x) => x.team === t.id);
        const r = t.id in pending ? { ...r0, correct: pending[t.id] } : r0;
        const bet = cur.bets.find((b) => b.team_id === t.id);
        return (
          <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="dot" style={{ background: t.color }} />
            <span style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>
              {t.name}
              {q.is_bet && <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}> · apostó {fmt(bet?.amount ?? 0)}</span>}
              {q.type === "written" && (
                <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "var(--text-2)", marginTop: 2 }}>
                  {cur.answers.find((a) => a.team_id === t.id)?.choice.text ?? <i className="muted">sin respuesta</i>}
                </span>
              )}
            </span>
            <button className="btn btn-sm" onClick={() => act("mark", { team: t.id, correct: true })} style={{ background: r?.correct === true ? "var(--ok)" : undefined, color: r?.correct === true ? "#0A0A0C" : undefined, minWidth: 52 }}>✓</button>
            <button className="btn btn-sm" onClick={() => act("mark", { team: t.id, correct: false })} style={{ background: r?.correct === false ? "var(--red)" : undefined, minWidth: 52 }}>✗</button>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Puntos ---------------- */
function PointsTab({ cur, teams, act, busy }: { cur: Current; teams: Team[]; act: (a: string, x?: Record<string, unknown>) => Promise<void>; busy: boolean }) {
  const [step, setStep] = useState(500);
  const [custom, setCustom] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const sorted = rankTeams(teams);
  const presets = [100, 250, 500, 1000];
  return (
    <>
      <div className="row">
        {presets.map((v) => (
          <button key={v} className={`btn btn-sm ${v === step && !custom ? "btn-gold" : ""}`} onClick={() => { setStep(v); setCustom(""); }}>±{v}</button>
        ))}
        <label className="row" style={{ gap: 6, fontSize: 13, fontWeight: 700, color: "var(--muted)" }}>
          Otro
          <input
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            placeholder="325"
            value={custom}
            onChange={(e) => { setCustom(e.target.value); const n = Math.abs(Math.round(Number(e.target.value))); if (n > 0) setStep(n); }}
            style={{ width: 90, minHeight: 36, borderColor: custom ? "var(--gold)" : undefined }}
          />
        </label>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        Los botones − / + mueven {fmt(step)} pts. Con ✎ sumás, restás o fijás un número exacto.
      </p>
      {sorted.map((t, i) => (
        <div key={t.id} style={{ background: "var(--surface)", borderLeft: `6px solid ${t.color}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 10px 10px 14px" }}>
            <span className="display muted" style={{ fontSize: 22, width: 22 }}>{i + 1}</span>
            <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 17, fontWeight: 800 }}>{t.name}</span>
              <span className="muted" style={{ fontSize: 14, fontWeight: 600 }}>{fmt(t.score)} pts</span>
            </div>
            <button className="btn" aria-label="Restar" disabled={busy} style={{ width: 52, color: "var(--bad)", fontSize: 22 }} onClick={() => act("adjust", { team: t.id, delta: -step, reason: "Ajuste del conductor" })}>−</button>
            <button className="btn" aria-label="Sumar" disabled={busy} style={{ width: 52, color: "var(--ok)", fontSize: 22 }} onClick={() => act("adjust", { team: t.id, delta: step, reason: "Ajuste del conductor" })}>+</button>
            <button className="btn" aria-label="Editar puntos" aria-expanded={open === t.id} style={{ width: 44, padding: 0, borderColor: open === t.id ? "var(--gold)" : undefined }} onClick={() => setOpen(open === t.id ? null : t.id)}>✎</button>
          </div>
          {open === t.id && <ExactEdit team={t} act={act} busy={busy} onDone={() => setOpen(null)} />}
        </div>
      ))}
      <button className="btn" disabled={busy || !cur.log.length} onClick={() => act("undo")}>Deshacer último cambio</button>
      <div className="card" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
        <span className="kicker" style={{ color: "var(--muted)" }}>Últimos cambios</span>
        {cur.log.map((l) => {
          const t = teams.find((x) => x.id === l.team_id);
          return (
            <div key={l.id} style={{ display: "flex", gap: 8, fontSize: 13 }}>
              <span className="dot" style={{ background: t?.color, width: 10, height: 10, marginTop: 4 }} />
              <span style={{ flex: 1 }}>{t?.name} · {l.reason}</span>
              <b style={{ color: l.delta >= 0 ? "var(--ok)" : "var(--bad)" }}>{l.delta >= 0 ? "+" : ""}{fmt(l.delta)}</b>
            </div>
          );
        })}
        {!cur.log.length && <span className="muted" style={{ fontSize: 13 }}>Nada todavía</span>}
      </div>
      <ResetBox act={act} busy={busy} />
    </>
  );
}

function ExactEdit({ team, act, busy, onDone }: { team: Team; act: (a: string, x?: Record<string, unknown>) => Promise<void>; busy: boolean; onDone: () => void }) {
  const [val, setVal] = useState("");
  const n = Math.round(Number(val));
  const ok = val.trim() !== "" && Number.isFinite(n);
  const run = async (kind: "add" | "sub" | "set") => {
    if (!ok) return;
    if (kind === "set") {
      if (n < 0) return;
      await act("set_score", { team: team.id, score: n });
    } else {
      const d = Math.abs(n) * (kind === "add" ? 1 : -1);
      await act("adjust", { team: team.id, delta: d, reason: "Ajuste del conductor" });
    }
    setVal("");
    onDone();
  };
  return (
    <div style={{ padding: "0 10px 12px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
      <input
        className="input"
        type="number"
        inputMode="numeric"
        autoFocus
        placeholder="Ej: 325"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        aria-label={`Puntos para ${team.name}`}
        style={{ fontSize: 20, minHeight: 50 }}
      />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8 }}>
        <button className="btn" disabled={busy || !ok} style={{ color: "var(--ok)" }} onClick={() => run("add")}>+ Sumar</button>
        <button className="btn" disabled={busy || !ok} style={{ color: "var(--bad)" }} onClick={() => run("sub")}>− Restar</button>
        <button className="btn btn-gold" disabled={busy || !ok || n < 0} onClick={() => run("set")}>= Fijar total</button>
      </div>
      {ok && (
        <span className="muted" style={{ fontSize: 13 }}>
          Sumar → {fmt(team.score + Math.abs(n))} · Restar → {fmt(Math.max(0, team.score - Math.abs(n)))} · Fijar → {fmt(Math.max(0, n))}
        </span>
      )}
    </div>
  );
}

function ResetBox({ act, busy }: { act: (a: string) => Promise<void>; busy: boolean }) {
  const [txt, setTxt] = useState("");
  return (
    <details className="card" style={{ padding: 12 }}>
      <summary style={{ cursor: "pointer", fontWeight: 800, color: "var(--bad)" }}>Reiniciar el juego</summary>
      <p style={{ fontSize: 14, color: "var(--text-2)" }}>Pone todos los puntajes en 0 y borra respuestas y apuestas. No borra preguntas ni equipos. Escribí REINICIAR para confirmar.</p>
      <div className="row">
        <input className="input" style={{ flex: 1 }} value={txt} onChange={(e) => setTxt(e.target.value)} />
        <button className="btn btn-red" disabled={busy || txt !== "REINICIAR"} onClick={() => act("reset").then(() => setTxt(""))}>Reiniciar</button>
      </div>
    </details>
  );
}

/* ---------------- Preguntas ---------------- */
function QuestionsTab({ cur, state, onGo }: { cur: Current; state: GameState; onGo: (id: string) => void }) {
  return (
    <>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>Tocá una pregunta para ponerla en la tele ahora (sin intro de ronda).</p>
      {cur.rounds.map((r) => (
        <div key={r.id} className="card">
          <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--line)", fontWeight: 800 }}>{r.title}</div>
          {cur.questions.filter((q) => q.round_id === r.id).map((q, i) => (
            <button
              key={q.id}
              className="list-item"
              onClick={() => {
                if (state.phase === "open" && !confirm("Hay una pregunta abierta. ¿Cambiar igual?")) return;
                onGo(q.id);
              }}
              style={{ width: "100%", background: q.id === state.question_id ? "var(--gold-bg)" : "transparent", border: "none", color: "var(--text)", textAlign: "left", cursor: "pointer" }}
            >
              <span className="muted" style={{ width: 22, fontSize: 13, fontWeight: 700 }}>{i + 1}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{q.prompt}</span>
              <span className="chip" style={{ fontSize: 11, padding: "2px 6px" }}>{QTYPE_LABEL[q.type]}</span>
              {q.is_double && <b className="gold" style={{ fontSize: 12 }}>x2</b>}
              {q.is_bet && <b className="gold" style={{ fontSize: 12 }}>$</b>}
            </button>
          ))}
        </div>
      ))}
    </>
  );
}

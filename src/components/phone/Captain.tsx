"use client";
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, fmt, inkOn, useAnnounce, useCountdown, useGame } from "@/lib/client";
import type { GameState, Team } from "@/lib/types";

interface Me {
  team: Team;
  position: number;
  leaderGap: number;
  members: { name: string; is_captain: boolean; category: string }[];
  maxBet: number;
  myAnswer: { choice: { index?: number; order?: number[]; text?: string }; is_correct: boolean | null; points: number | null } | null;
  myBet: { amount: number; result: number | null } | null;
  myBuzz: boolean;
  secret: string | null;
}

const OPT_COLORS = ["#F5F3EE", "#E0303F", "#C9A45C", "#8A8790", "#2FC0A0", "#4D7CF0"];
const LETTERS = "ABCDEF";

export default function Captain({ token }: { token: string }) {
  const { state, teams, online } = useGame();
  const [me, setMe] = useState<Me | null>(null);
  const [err, setErr] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [welcomed, setWelcomed] = useState(true);

  const loadMe = useCallback(async () => {
    try {
      setMe(await api<Me>(`/api/team/me?token=${encodeURIComponent(token)}`));
    } catch (e) {
      if ((e as Error).message.includes("QR")) setInvalid(true);
    }
  }, [token]);

  useEffect(() => {
    setWelcomed(localStorage.getItem("dm-welcome-" + token) === "1");
  }, [token]);

  // Refrescar mis datos cada vez que cambia el juego o los puntajes
  const key = state ? `${state.updated_at}|${teams.map((t) => t.score).join(",")}` : "";
  useEffect(() => {
    loadMe();
  }, [key, loadMe]);

  useAnnounce(me?.team.id ?? null);

  // Mantener la pantalla prendida si el navegador lo permite
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } };
    const req = () => nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    req();
    const onVis = () => document.visibilityState === "visible" && req();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      lock?.release().catch(() => {});
    };
  }, []);

  const send = async (path: string, body: Record<string, unknown>) => {
    setErr("");
    try {
      await api(path, { token, questionId: state?.question_id, ...body });
      if (navigator.vibrate) navigator.vibrate(40);
      await loadMe();
    } catch (e) {
      setErr((e as Error).message);
      await loadMe();
    }
  };

  if (invalid)
    return (
      <Center>
        <h1 className="display" style={{ fontSize: 44, margin: 0 }}>QR inválido</h1>
        <p className="muted">Volvé a escanear el código de tu equipo en la tele.</p>
      </Center>
    );
  if (!me || !state) return <Center><span className="muted anim-pulse">Conectando…</span></Center>;

  const t = me.team;
  if (!welcomed)
    return (
      <Welcome
        me={me}
        onReady={() => {
          localStorage.setItem("dm-welcome-" + token, "1");
          setWelcomed(true);
        }}
      />
    );

  return (
    <div className="phone">
      <div className="phone-head" style={{ borderBottom: `4px solid ${t.color}` }}>
        <span className="display" style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 24, lineHeight: 1 }}>
          <span className="dot" style={{ width: 14, height: 14, background: t.color }} />
          {t.name}
        </span>
        <span style={{ fontSize: 15, fontWeight: 700, color: "var(--text-2)" }}>
          {fmt(t.score)} pts · {me.position}°
        </span>
      </div>
      {!online && <div className="error-box" style={{ margin: 12 }}>Sin conexión. Reintentando…</div>}
      <Body state={state} me={me} send={send} />
      {err && <div className="error-box" style={{ margin: "0 18px 18px" }}>{err}</div>}
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <main style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 24, textAlign: "center" }}>{children}</main>;
}

function Welcome({ me, onReady }: { me: Me; onReady: () => void }) {
  const t = me.team;
  return (
    <main className="phone" style={{ padding: "44px 24px 28px", alignItems: "center", gap: 18, textAlign: "center" }}>
      <img src="/escudo.png" alt="Escudo del Real Merengual" style={{ width: 96 }} />
      <span className="kicker">Desafío Merengue 2026</span>
      <span style={{ marginTop: 6, fontSize: 18, fontWeight: 600, color: "var(--text-2)" }}>Sos el capitán de</span>
      <div className="display" style={{ width: "100%", background: t.color, color: inkOn(t.color), padding: "18px 0", fontSize: 56, lineHeight: 1 }}>{t.name}</div>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.45, color: "var(--text-2)" }}>Vos respondés lo que decide el grupo. Tené el celular a mano y con brillo alto.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
        {me.members.map((m) => (
          <span key={m.name} className="chip">
            {m.name}
            {m.is_captain ? " ★" : ""}
          </span>
        ))}
      </div>
      <button className="btn btn-red btn-lg btn-block" style={{ marginTop: "auto" }} onClick={onReady}>
        ESTAMOS LISTOS
      </button>
      <span style={{ fontSize: 13, color: "var(--faint)" }}>¿No sos el capitán? Avisale al conductor.</span>
    </main>
  );
}

function Watch({ title = "Mirá la tele", text, me, state }: { title?: string; text?: string; me: Me; state: GameState }) {
  return (
    <>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, padding: 24, textAlign: "center" }}>
        <svg viewBox="0 0 24 24" width="84" height="84" fill="none" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="2" y="4" width="20" height="13" rx="1" />
          <path d="M8 21h8M12 17v4" />
        </svg>
        <h1 className="display" style={{ margin: 0, fontSize: 60, lineHeight: 0.95 }}>{title}</h1>
        {text && <p style={{ margin: 0, fontSize: 17, lineHeight: 1.45, color: "var(--text-2)" }}>{text}</p>}
      </div>
      <div className="card" style={{ margin: "0 18px 24px", display: "flex", flexDirection: "column", gap: 10, padding: "16px 18px" }}>
        {state.q && (
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, fontWeight: 600, gap: 12 }}>
            <span className="muted">Ronda</span>
            <span style={{ textAlign: "right" }}>{state.q.roundTitle}</span>
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, fontWeight: 600 }}>
          <span className="muted">Posición</span>
          <span>{me.position}°</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, fontWeight: 600 }}>
          <span className="muted">{me.position === 1 ? "Ventaja sobre el 2°" : "Distancia al 1°"}</span>
          <span className="gold">{me.leaderGap >= 0 ? "+" : "−"}{fmt(Math.abs(me.leaderGap))} pts</span>
        </div>
      </div>
    </>
  );
}

function TimerBar({ state }: { state: GameState }) {
  const left = useCountdown(state);
  if (left == null || !state.duration) return null;
  const frac = Math.max(0, Math.min(1, left / state.duration));
  return (
    <div style={{ height: 8, background: "var(--line)" }}>
      <div style={{ width: `${frac * 100}%`, height: "100%", background: "var(--red)", transition: "width .2s linear" }} />
    </div>
  );
}

function Secs({ state }: { state: GameState }) {
  const left = useCountdown(state);
  if (left == null) return null;
  const s = Math.ceil(left);
  return (
    <span className="display" style={{ fontSize: 36, lineHeight: 1, color: "var(--red)" }}>
      {s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : String(s).padStart(2, "0")}
    </span>
  );
}

function Body({ state, me, send }: { state: GameState; me: Me; send: (p: string, b: Record<string, unknown>) => Promise<void> }) {
  const q = state.q;
  if (state.screen === "podium") return <Watch title={me.position === 1 ? "¡Campeones!" : `Terminaron ${me.position}°`} text="Gracias por jugar el Desafío Merengue 2026." me={me} state={state} />;
  if (state.screen !== "question" || !q) return <Watch text="Cuando arranque la pregunta, las opciones aparecen acá." me={me} state={state} />;

  // --- Apuestas ---
  if (state.phase === "betting") {
    if (me.myBet)
      return <Watch title="Apuesta sellada" text={`Apostaron ${fmt(me.myBet.amount)} pts. Ya no se cambia. Mirá la tele.`} me={me} state={state} />;
    return <Bet me={me} state={state} onSend={(amount) => send("/api/team/bet", { amount })} />;
  }

  // --- Resultado ---
  if (state.phase === "revealed") return <Result me={me} state={state} />;

  const head = (
    <>
      <TimerBar state={state} />
      <div style={{ padding: "18px 18px 0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <span className="kicker">
          {q.roundTitle} · {q.index}/{q.total}
          {q.isDouble ? " · x2" : ""}
        </span>
        {state.phase === "open" && <Secs state={state} />}
      </div>
    </>
  );

  // --- Actuación ---
  if (q.type === "acting") {
    if (state.acting_team !== me.team.id)
      return <Watch title={state.acting_team ? "Otro equipo actúa" : "Mirá la tele"} text="Esperá tu turno. ¡No soples!" me={me} state={state} />;
    return (
      <>
        {head}
        <Secret text={me.secret} prompt={q.prompt ?? ""} />
      </>
    );
  }

  if (state.phase === "ready") return <Watch title="Mirá la tele" text={q.isBet && me.myBet ? `Apostaron ${fmt(me.myBet.amount)} pts.` : "Ya viene la pregunta…"} me={me} state={state} />;
  if (state.phase === "closed" && !me.myAnswer && !me.myBuzz) return <Watch title="¡Tiempo!" text="Se cerró la pregunta. Mirá la tele." me={me} state={state} />;

  // --- Pulsador ---
  if (q.type === "buzzer") {
    const pos = state.buzz_order.findIndex((b) => b.team === me.team.id);
    return (
      <>
        {head}
        <p style={{ margin: "10px 18px 0", fontSize: 17, lineHeight: 1.4, color: "var(--text-2)" }}>{q.prompt}</p>
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          {pos >= 0 ? (
            <div style={{ textAlign: "center" }}>
              <div className="display" style={{ fontSize: 96, lineHeight: 1, color: pos === 0 ? "var(--gold)" : "var(--text)" }}>{pos + 1}°</div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{pos === 0 ? "¡Llegaron primeros! Respondan." : "Llegaron después. Atentos."}</div>
            </div>
          ) : (
            <button
              onClick={() => send("/api/team/buzz", {})}
              disabled={state.phase !== "open"}
              style={{ width: 260, height: 260, borderRadius: "50%", background: "radial-gradient(circle at 40% 35%, #FF5A66, #E0303F 55%, #9E1724)", border: "10px solid #2A0C10", boxShadow: "0 0 0 3px var(--gold), 0 18px 50px rgba(224,48,63,.45)", color: "var(--text)", fontFamily: "var(--display)", fontSize: 54, cursor: "pointer", opacity: state.phase === "open" ? 1 : 0.4 }}
            >
              ¡YO!
            </button>
          )}
        </div>
      </>
    );
  }

  // --- Respuesta escrita (pasa uno al frente con el celular) ---
  if (q.type === "written") {
    if (me.myAnswer) return <Sent text={`"${me.myAnswer.choice.text ?? ""}"`} me={me} state={state} />;
    return (
      <>
        {head}
        <WrittenUI state={state} onSend={(text) => send("/api/team/answer", { choice: { text } })} />
      </>
    );
  }

  // --- Consigna por equipo / verbal ---
  if (q.type === "team_prompts" || q.type === "verbal") {
    const own = state.team_prompts[String(me.team.id)];
    return (
      <>
        {head}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 18, padding: 22 }}>
          <span className="kicker">{q.type === "team_prompts" ? "Su consigna" : "Respuesta en voz alta"}</span>
          <h1 className="display" style={{ margin: 0, fontSize: 36, lineHeight: 1.1, textTransform: "none" }}>{own ?? q.prompt}</h1>
          <p className="muted" style={{ margin: 0, fontSize: 15 }}>Respondan en voz alta cuando el conductor les diga. Él corrige.</p>
        </div>
      </>
    );
  }

  // --- Ordenar ---
  if (q.type === "order") {
    if (me.myAnswer) return <Sent text="Orden enviado. Ya no se puede cambiar." me={me} state={state} />;
    return (
      <>
        {head}
        <OrderUI state={state} onSend={(order) => send("/api/team/answer", { choice: { order } })} />
      </>
    );
  }

  // --- Opción múltiple / video ---
  if (me.myAnswer) {
    const i = me.myAnswer.choice.index ?? -1;
    return <Sent text={`Eligieron ${LETTERS[i] ?? "?"} · ${q.options[i]?.text ?? ""}`} me={me} state={state} />;
  }
  return (
    <>
      {head}
      {q.prompt && <p style={{ margin: "10px 18px 0", fontSize: 20, fontWeight: 700, lineHeight: 1.3 }}>{q.prompt}</p>}
      <Options state={state} onPick={(index) => send("/api/team/answer", { choice: { index } })} />
    </>
  );
}

function WrittenUI({ state, onSend }: { state: GameState; onSend: (text: string) => Promise<void> }) {
  const q = state.q!;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const ok = text.trim().length > 0;
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 12, padding: 18 }}>
      <span className="kicker">Al frente · respuesta escrita</span>
      <h1 className="display" style={{ margin: 0, fontSize: 30, lineHeight: 1.1, textTransform: "none" }}>{q.prompt}</h1>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>Escribí tu respuesta. Nadie la ve hasta que el conductor revele.</p>
      <textarea
        className="textarea"
        rows={4}
        maxLength={300}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Tu respuesta…"
        aria-label="Tu respuesta"
        style={{ fontSize: 20, fontWeight: 600 }}
      />
      <button
        className="btn btn-red btn-lg btn-block"
        style={{ marginTop: "auto" }}
        disabled={busy || !ok || state.phase !== "open"}
        onClick={async () => {
          setBusy(true);
          await onSend(text.trim());
          setBusy(false);
        }}
      >
        ENVIAR RESPUESTA
      </button>
    </div>
  );
}

function Options({ state, onPick }: { state: GameState; onPick: (i: number) => void }) {
  const q = state.q!;
  const [busy, setBusy] = useState(false);
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 12, padding: 18 }}>
      {q.options.map((o, i) => (
        <button
          key={i}
          disabled={busy || state.phase !== "open"}
          onClick={async () => {
            setBusy(true);
            await onPick(i);
            setBusy(false);
          }}
          style={{ flex: 1, minHeight: 84, display: "flex", alignItems: "center", gap: 16, background: "var(--surface)", border: `2px solid ${OPT_COLORS[i % OPT_COLORS.length]}`, color: "var(--text)", padding: "10px 16px", fontSize: 21, fontWeight: 800, textAlign: "left", cursor: "pointer" }}
        >
          <span className="display" style={{ width: 52, height: 52, flex: "none", background: OPT_COLORS[i % OPT_COLORS.length], color: "#0A0A0C", fontSize: 30, display: "flex", alignItems: "center", justifyContent: "center" }}>{LETTERS[i]}</span>
          {o.image && <img src={o.image} alt="" style={{ height: 52, width: 52, objectFit: "cover" }} />}
          <span>{o.text}</span>
        </button>
      ))}
    </div>
  );
}

function Sent({ text, me, state }: { text: string; me: Me; state: GameState }) {
  return (
    <>
      <TimerBar state={state} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 24, textAlign: "center" }}>
        <div style={{ width: 96, height: 96, borderRadius: "50%", border: "3px solid var(--gold)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="var(--gold)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12l5 5L19 7" />
          </svg>
        </div>
        <h2 className="display" style={{ margin: 0, fontSize: 44, lineHeight: 1 }}>Respuesta enviada</h2>
        <div style={{ fontSize: 19, fontWeight: 700 }}>{text}</div>
        <p className="muted" style={{ margin: 0, fontSize: 15 }}>Ya no se puede cambiar. Mirá la tele.</p>
      </div>
      <div style={{ height: 1 }} data-team={me.team.id} />
    </>
  );
}

function OrderUI({ state, onSend }: { state: GameState; onSend: (order: number[]) => Promise<void> }) {
  const q = state.q!;
  const [list, setList] = useState(q.items);
  const [busy, setBusy] = useState(false);
  useEffect(() => setList(q.items), [q.id, q.items]);
  const mv = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const a = list.slice();
    [a[i], a[j]] = [a[j], a[i]];
    setList(a);
  };
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, padding: "12px 14px 20px" }}>
      <p style={{ margin: "0 4px 4px", fontSize: 14, color: "var(--muted)" }}>Arriba el más viejo, abajo el más nuevo. Usá las flechas.</p>
      {list.map((it, i) => (
        <div key={it.id} className="card" style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 8px 8px 12px", minHeight: 64 }}>
          <span className="display gold" style={{ fontSize: 24, width: 22 }}>{i + 1}</span>
          {it.image && <img src={it.image} alt="" style={{ width: 52, height: 52, objectFit: "cover" }} />}
          <span style={{ flex: 1, fontSize: 15, fontWeight: 700, lineHeight: 1.25 }}>{it.text}</span>
          <button className="btn" aria-label="Subir" style={{ width: 48, padding: 0 }} disabled={i === 0} onClick={() => mv(i, -1)}>↑</button>
          <button className="btn" aria-label="Bajar" style={{ width: 48, padding: 0 }} disabled={i === list.length - 1} onClick={() => mv(i, 1)}>↓</button>
        </div>
      ))}
      <button
        className="btn btn-red btn-lg btn-block"
        style={{ marginTop: 10 }}
        disabled={busy || state.phase !== "open"}
        onClick={async () => {
          setBusy(true);
          await onSend(list.map((x) => x.id));
          setBusy(false);
        }}
      >
        CONFIRMAR ORDEN
      </button>
    </div>
  );
}

function Bet({ me, state, onSend }: { me: Me; state: GameState; onSend: (amount: number) => Promise<void> }) {
  const max = me.maxBet;
  const [b, setB] = useState(Math.min(1000, max));
  const [busy, setBusy] = useState(false);
  const set = (v: number) => setB(Math.max(0, Math.min(max, Math.round(v))));
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "22px 18px 22px", gap: 14 }}>
      <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 6 }}>
        <span className="kicker">El sobre de la final · {state.q?.index}/{state.q?.total}</span>
        <h1 className="display" style={{ margin: 0, fontSize: 40, lineHeight: 1 }}>¿Cuánto arriesgás?</h1>
        <p className="muted" style={{ margin: "4px 0 0", fontSize: 14 }}>Todavía no ves la consigna. Después de sellar, no se cambia.</p>
      </div>
      <div style={{ background: "var(--gold-bg)", border: "2px solid var(--gold)", padding: "20px 16px", display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
        <span className="kicker">Apuesta</span>
        <span className="display" style={{ fontSize: 72, lineHeight: 1 }}>{fmt(b)}</span>
        <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text-2)" }}>
          Si aciertan: <b style={{ color: "var(--ok)" }}>+{fmt(b)}</b> · Si fallan: <b style={{ color: "var(--bad)" }}>−{fmt(b)}</b>
        </span>
      </div>
      <input type="range" min={0} max={max} step={50} value={b} onChange={(e) => set(Number(e.target.value))} aria-label="Monto de la apuesta" style={{ width: "100%", accentColor: "var(--gold)", height: 32 }} />
      <div className="grid-2" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <button className="btn" onClick={() => set(b - 250)}>− 250</button>
        <button className="btn" onClick={() => set(b + 250)}>+ 250</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 10 }}>
        <button className="btn btn-ghost" style={{ borderColor: "var(--gold)", color: "var(--gold)" }} onClick={() => set(0)}>Nada</button>
        <button className="btn btn-ghost" style={{ borderColor: "var(--gold)", color: "var(--gold)" }} onClick={() => set(max / 2)}>La mitad</button>
        <button className="btn btn-ghost" style={{ borderColor: "var(--gold)", color: "var(--gold)" }} onClick={() => set(max)}>Todo</button>
      </div>
      <p style={{ margin: 0, fontSize: 13, color: "var(--faint)", textAlign: "center" }}>
        Tienen {fmt(me.team.score)} pts · máximo {fmt(max)}
      </p>
      <button
        className="btn btn-gold btn-lg btn-block"
        style={{ marginTop: "auto" }}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await onSend(b);
          setBusy(false);
        }}
      >
        SELLAR APUESTA
      </button>
    </div>
  );
}

function Secret({ text, prompt }: { text: string | null; prompt: string }) {
  const [show, setShow] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "16px 18px 22px", gap: 14 }}>
      <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 8 }}>
        <h1 className="display" style={{ margin: 0, fontSize: 38, lineHeight: 1 }}>Consigna secreta</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.4, color: "var(--text-2)" }}>
          Solo para los que <b style={{ color: "var(--text)" }}>actúan</b>. Los demás, ¡no miren!
        </p>
      </div>
      <button
        ref={ref}
        onPointerDown={() => setShow(true)}
        onPointerUp={() => setShow(false)}
        onPointerLeave={() => setShow(false)}
        onPointerCancel={() => setShow(false)}
        onContextMenu={(e) => e.preventDefault()}
        style={{ flex: 1, minHeight: 320, background: "var(--surface)", border: "2px dashed var(--gold)", color: "var(--text)", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 24, userSelect: "none", WebkitUserSelect: "none", touchAction: "none" }}
      >
        {show ? (
          <>
            <span className="kicker">La consigna</span>
            <span className="display" style={{ fontSize: 38, lineHeight: 1.1 }}>{text ?? "Esperá que el conductor los habilite"}</span>
          </>
        ) : (
          <>
            <svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="var(--gold)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.8 9.8 0 0112 5c5 0 9 4.5 10 7a12 12 0 01-3.2 4.2M6.2 6.2A12.5 12.5 0 002 12c1 2.5 5 7 10 7a9.7 9.7 0 004.6-1.2" />
            </svg>
            <span className="display" style={{ fontSize: 30, lineHeight: 1.1 }}>Mantené apretado<br />para ver</span>
            <span className="muted" style={{ fontSize: 14 }}>Al soltar se vuelve a tapar</span>
          </>
        )}
      </button>
      <p className="muted" style={{ margin: 0, fontSize: 14, textAlign: "center" }}>{prompt}</p>
    </div>
  );
}

function Result({ me, state }: { me: Me; state: GameState }) {
  const r = state.reveal?.results.find((x) => x.team === me.team.id);
  const q = state.q!;
  if (!r || r.correct == null)
    return <Watch title="Mirá la tele" text="El conductor está corrigiendo." me={me} state={state} />;
  const ok = r.correct;
  const pts = r.points ?? 0;
  return (
    <>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 24, textAlign: "center", background: ok ? "radial-gradient(ellipse 80% 50% at 50% 35%, #12301F, transparent 70%)" : "radial-gradient(ellipse 80% 50% at 50% 35%, #2A0C10, transparent 70%)" }}>
        <div style={{ width: 112, height: 112, borderRadius: "50%", background: ok ? "var(--ok)" : "var(--red)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg viewBox="0 0 24 24" width="60" height="60" fill="none" stroke="#0A0A0C" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {ok ? <path d="M5 12l5 5L19 7" /> : <path d="M6 6l12 12M18 6L6 18" />}
          </svg>
        </div>
        <h1 className="display" style={{ margin: 0, fontSize: 64, lineHeight: 1 }}>{ok ? "¡Acertaron!" : r.answered === false && !q.isBet ? "No respondieron" : "¡Fallaron!"}</h1>
        {state.reveal?.answerText && <span style={{ fontSize: 17, fontWeight: 600, color: "var(--text-2)" }}>{state.reveal.answerText}</span>}
        <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 10 }}>
          <span className="display" style={{ fontSize: 60, lineHeight: 1, color: pts > 0 ? "var(--gold)" : pts < 0 ? "var(--bad)" : "var(--faint)" }}>
            {pts > 0 ? `+${fmt(pts)}` : pts < 0 ? `−${fmt(-pts)}` : "0"}
          </span>
          {q.isDouble && <span className="badge-x2" style={{ fontSize: 22 }}>x2</span>}
        </div>
      </div>
      <div className="card" style={{ margin: "0 18px 24px", padding: 16, display: "flex", justifyContent: "space-between", fontSize: 16, fontWeight: 700 }}>
        <span className="muted">Posición</span>
        <span>{me.position}°</span>
      </div>
    </>
  );
}

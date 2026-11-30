"use client";
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useState } from "react";
import QR from "@/components/QR";
import { api, useGame } from "@/lib/client";
import type { Option, Player, QType, Question, Round, Team } from "@/lib/types";
import { CATEGORIES, QTYPE_LABEL } from "@/lib/types";

type Tab = "preguntas" | "equipos" | "ajustes";

export default function Admin() {
  const [tab, setTab] = useState<Tab>("preguntas");
  return (
    <div className="admin">
      <nav className="admin-nav">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <img src="/escudo.png" alt="" style={{ height: 40 }} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span className="display" style={{ fontSize: 18 }}>Desafío Merengue</span>
            <span className="muted" style={{ fontSize: 12 }}>Panel de admin</span>
          </div>
        </div>
        <button className={`navlink ${tab === "preguntas" ? "active" : ""}`} onClick={() => setTab("preguntas")}>Rondas y preguntas</button>
        <button className={`navlink ${tab === "equipos" ? "active" : ""}`} onClick={() => setTab("equipos")}>Participantes y equipos</button>
        <button className={`navlink ${tab === "ajustes" ? "active" : ""}`} onClick={() => setTab("ajustes")}>Links y QR</button>
        <a href="/control" target="_blank" className="btn btn-gold" style={{ marginTop: "auto" }}>Abrir control en vivo</a>
        <a href="/tv" target="_blank" className="btn">Abrir TV</a>
      </nav>
      <main className="admin-main">
        {tab === "preguntas" && <QuestionsAdmin />}
        {tab === "equipos" && <TeamsAdmin />}
        {tab === "ajustes" && <LinksAdmin />}
      </main>
    </div>
  );
}

/* ================================================================== */
/* Preguntas                                                           */
/* ================================================================== */

const EMPTY = (round_id: number): Partial<Question> => ({
  round_id,
  type: "mc",
  prompt: "",
  answer_text: "",
  options: [{ text: "" }, { text: "" }, { text: "" }],
  correct: 0,
  media_url: null,
  media_type: null,
  video_cut_at: null,
  time_limit: 20,
  points: 1000,
  is_double: false,
  is_bet: false,
  host_notes: "",
});

function QuestionsAdmin() {
  const [qs, setQs] = useState<Question[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [sel, setSel] = useState<Partial<Question> | null>(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const r = await api<{ questions: Question[]; rounds: Round[] }>("/api/admin/questions");
    setQs(r.questions);
    setRounds(r.rounds);
  }, []);
  useEffect(() => {
    load().catch((e) => setMsg(e.message));
  }, [load]);

  const move = async (q: Question, dir: -1 | 1) => {
    const list = qs.filter((x) => x.round_id === q.round_id);
    const i = list.findIndex((x) => x.id === q.id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const a = list.slice();
    [a[i], a[j]] = [a[j], a[i]];
    await api("/api/admin/questions", { reorder: a.map((x, k) => ({ id: x.id, round_id: x.round_id, position: k + 1 })) }, "PUT");
    load();
  };

  const saveRound = async (r: Round) => {
    await api("/api/admin/rounds", r, "PUT");
    load();
  };
  const addRound = async () => {
    const id = Math.max(0, ...rounds.map((r) => r.id)) + 1;
    await api("/api/admin/rounds", { id, title: `Ronda ${id}`, description: "" }, "PUT");
    load();
  };

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
      <section style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h1 className="display" style={{ margin: 0, fontSize: 34 }}>Rondas y preguntas</h1>
          <button className="btn btn-sm" onClick={addRound}>+ Ronda</button>
        </div>
        {msg && <div className="error-box">{msg}</div>}
        {rounds.map((r) => (
          <RoundBlock
            key={r.id}
            round={r}
            qs={qs.filter((q) => q.round_id === r.id)}
            selId={sel?.id}
            onPick={(q) => setSel(q)}
            onNew={() => setSel(EMPTY(r.id))}
            onMove={move}
            onSaveRound={saveRound}
          />
        ))}
      </section>
      <section style={{ flex: "1 1 400px", minWidth: 0, position: "sticky", top: 16 }}>
        {sel ? (
          <Editor
            key={sel.id ?? "nueva-" + sel.round_id}
            initial={sel}
            rounds={rounds}
            onSaved={(q) => {
              setSel(q);
              load();
            }}
            onDeleted={() => {
              setSel(null);
              load();
            }}
          />
        ) : (
          <div className="card" style={{ padding: 24, color: "var(--muted)" }}>Elegí una pregunta para editarla o creá una nueva.</div>
        )}
      </section>
    </div>
  );
}

function RoundBlock({ round, qs, selId, onPick, onNew, onMove, onSaveRound }: { round: Round; qs: Question[]; selId?: string; onPick: (q: Question) => void; onNew: () => void; onMove: (q: Question, d: -1 | 1) => void; onSaveRound: (r: Round) => void }) {
  const [edit, setEdit] = useState(false);
  const [r, setR] = useState(round);
  useEffect(() => setR(round), [round]);
  const pending = qs.filter((q) => JSON.stringify(q).includes("[COMPLETAR]") || JSON.stringify(q).includes("[REVISAR]")).length;
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between", padding: "12px 14px", borderBottom: "1px solid var(--line)" }}>
        <span style={{ fontWeight: 800 }}>
          Ronda {round.id} · {round.title}
        </span>
        <span className="row" style={{ gap: 6 }}>
          {pending > 0 && <span className="chip" style={{ borderColor: "var(--gold)", color: "var(--gold)", fontSize: 11, padding: "2px 6px" }}>{pending} por completar</span>}
          <span className="muted" style={{ fontSize: 13 }}>{qs.length} preg.</span>
          <button className="btn btn-sm btn-ghost" onClick={() => setEdit(!edit)}>{edit ? "Cerrar" : "Editar ronda"}</button>
        </span>
      </div>
      {edit && (
        <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10, borderBottom: "1px solid var(--line)" }}>
          <label className="field">Título<input className="input" value={r.title} onChange={(e) => setR({ ...r, title: e.target.value })} /></label>
          <label className="field">Explicación (se ve en la intro de la ronda)<textarea className="textarea" rows={2} value={r.description} onChange={(e) => setR({ ...r, description: e.target.value })} /></label>
          <button className="btn btn-red btn-sm" onClick={() => { onSaveRound(r); setEdit(false); }}>Guardar ronda</button>
        </div>
      )}
      {qs.map((q, i) => (
        <div key={q.id} className="list-item" style={{ background: q.id === selId ? "var(--gold-bg)" : undefined }}>
          <span className="muted" style={{ width: 22, fontSize: 13, fontWeight: 700 }}>{i + 1}</span>
          <button onClick={() => onPick(q)} style={{ flex: 1, minWidth: 0, background: "none", border: "none", color: "var(--text)", textAlign: "left", cursor: "pointer", fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", padding: "4px 0" }}>
            {q.prompt || <i className="muted">(sin consigna)</i>}
          </button>
          <span className="chip" style={{ fontSize: 11, padding: "2px 6px" }}>{QTYPE_LABEL[q.type]}</span>
          {q.media_url && <span className="chip" style={{ fontSize: 11, padding: "2px 6px" }}>{q.media_type}</span>}
          {q.is_double && <b className="gold" style={{ fontSize: 12 }}>x2</b>}
          {q.is_bet && <b className="gold" style={{ fontSize: 12 }}>apuesta</b>}
          <button className="btn btn-sm btn-ghost" aria-label="Subir" onClick={() => onMove(q, -1)} style={{ minWidth: 36, padding: 0 }}>↑</button>
          <button className="btn btn-sm btn-ghost" aria-label="Bajar" onClick={() => onMove(q, 1)} style={{ minWidth: 36, padding: 0 }}>↓</button>
        </div>
      ))}
      <button className="btn btn-ghost btn-sm" style={{ margin: 10, color: "var(--gold)", border: "none" }} onClick={onNew}>+ Nueva pregunta en esta ronda</button>
    </div>
  );
}

async function uploadFile(file: File): Promise<string> {
  const { signedUrl, publicUrl } = await api<{ signedUrl: string; publicUrl: string }>("/api/admin/upload", { filename: file.name });
  const res = await fetch(signedUrl, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream", "x-upsert": "true" }, body: file });
  if (!res.ok) throw new Error("No se pudo subir el archivo (" + res.status + ")");
  return publicUrl;
}

function mediaTypeOf(file: File): "image" | "audio" | "video" | null {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("video/")) return "video";
  return null;
}

function Editor({ initial, rounds, onSaved, onDeleted }: { initial: Partial<Question>; rounds: Round[]; onSaved: (q: Question) => void; onDeleted: () => void }) {
  const [q, setQ] = useState<Partial<Question>>(initial);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const set = (patch: Partial<Question>) => {
    setQ((x) => ({ ...x, ...patch }));
    setStatus("Sin guardar");
  };
  const type = (q.type ?? "mc") as QType;
  const opts = (q.options ?? []) as Option[];
  const hasCorrect = type === "mc" || type === "video_cut";
  const listLabel =
    type === "order" ? "Ítems a ordenar — cargalos EN EL ORDEN CORRECTO (el juego los mezcla)" : type === "acting" ? "Consignas secretas (una por equipo, se reparten al azar)" : type === "team_prompts" ? "Consignas (una distinta para cada equipo, al azar)" : "Opciones (marcá la correcta)";
  const usesList = type !== "verbal" && type !== "buzzer" && type !== "written";

  const setOpt = (i: number, patch: Partial<Option>) => set({ options: opts.map((o, k) => (k === i ? { ...o, ...patch } : o)) });

  const save = async () => {
    setErr("");
    try {
      const body = { ...q, options: opts.filter((o) => o.text.trim() || o.image) };
      const saved = q.id ? await api<Question>("/api/admin/questions", body, "PUT") : await api<Question>("/api/admin/questions", body);
      setStatus("Guardado");
      onSaved(saved);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const del = async () => {
    if (!q.id || !confirm("¿Borrar esta pregunta?")) return;
    await api(`/api/admin/questions?id=${q.id}`, undefined, "DELETE");
    onDeleted();
  };
  const onFile = async (file: File | undefined, target: "media" | number) => {
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      setErr("El archivo pesa más de 50 MB. Comprimilo antes de subirlo.");
      return;
    }
    setUploading(true);
    setErr("");
    try {
      const url = await uploadFile(file);
      if (target === "media") set({ media_url: url, media_type: mediaTypeOf(file) });
      else setOpt(target, { image: url });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{q.id ? "Editar pregunta" : "Nueva pregunta"}</h2>
        <span style={{ fontSize: 13, fontWeight: 700, color: status === "Guardado" ? "var(--ok)" : "var(--gold)" }}>{status}</span>
      </div>
      <div className="grid-2">
        <label className="field">
          Ronda
          <select className="select" value={q.round_id} onChange={(e) => set({ round_id: Number(e.target.value) })}>
            {rounds.map((r) => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}
          </select>
        </label>
        <label className="field">
          Tipo
          <select className="select" value={type} onChange={(e) => set({ type: e.target.value as QType })}>
            {(Object.keys(QTYPE_LABEL) as QType[]).map((t) => <option key={t} value={t}>{QTYPE_LABEL[t]}</option>)}
          </select>
        </label>
      </div>
      <label className="field">
        Consigna (lo que se ve en la tele)
        <textarea className="textarea" rows={3} value={q.prompt ?? ""} onChange={(e) => set({ prompt: e.target.value })} />
      </label>

      {usesList && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="field">{listLabel}</span>
          {opts.map((o, i) => (
            <div key={i} className="row" style={{ flexWrap: "nowrap" }}>
              {hasCorrect && <input type="radio" name="correct" aria-label={`Marcar opción ${i + 1} como correcta`} checked={q.correct === i} onChange={() => set({ correct: i })} style={{ width: 20, height: 20, accentColor: "var(--gold)", flex: "none" }} />}
              {type === "order" && <span className="display gold" style={{ width: 20 }}>{i + 1}</span>}
              <input className="input" value={o.text} aria-label={`Texto ${i + 1}`} onChange={(e) => setOpt(i, { text: e.target.value })} style={{ borderColor: hasCorrect && q.correct === i ? "var(--gold)" : undefined }} />
              {(type === "order" || hasCorrect) && (
                o.image ? (
                  <button className="btn btn-sm" title="Quitar foto" onClick={() => setOpt(i, { image: null })} style={{ padding: 0, width: 44, overflow: "hidden" }}>
                    <img src={o.image} alt="" style={{ width: 44, height: 44, objectFit: "cover" }} />
                  </button>
                ) : (
                  <label className="btn btn-sm" title="Agregar foto" style={{ minWidth: 44, padding: 0 }}>
                    Foto
                    <input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0], i)} />
                  </label>
                )
              )}
              <button className="btn btn-sm btn-ghost" aria-label="Quitar" onClick={() => set({ options: opts.filter((_, k) => k !== i), correct: q.correct == null ? null : q.correct === i ? 0 : q.correct > i ? q.correct - 1 : q.correct })} style={{ minWidth: 36, padding: 0 }}>✕</button>
            </div>
          ))}
          <button className="btn btn-sm btn-ghost" style={{ alignSelf: "flex-start", color: "var(--gold)", border: "none", padding: 0 }} onClick={() => set({ options: [...opts, { text: "" }] })}>+ Agregar</button>
        </div>
      )}

      <label className="field">
        Respuesta (la ve el conductor y se muestra al revelar)
        <input className="input" value={q.answer_text ?? ""} onChange={(e) => set({ answer_text: e.target.value })} />
      </label>

      <div className="grid-2">
        <label className="field">Tiempo (segundos)<input className="input" type="number" min={5} value={q.time_limit ?? 20} onChange={(e) => set({ time_limit: Number(e.target.value) })} /></label>
        <label className="field">Puntos{q.is_bet ? " (no aplica: se apuesta)" : ""}<input className="input" type="number" min={0} step={50} value={q.points ?? 1000} onChange={(e) => set({ points: Number(e.target.value) })} /></label>
      </div>
      <div className="row" style={{ gap: 18 }}>
        <label className="row" style={{ gap: 8, fontWeight: 800, color: "var(--gold)" }}><input type="checkbox" checked={!!q.is_double} onChange={(e) => set({ is_double: e.target.checked })} style={{ width: 20, height: 20, accentColor: "var(--gold)" }} />Puntos dobles x2</label>
        <label className="row" style={{ gap: 8, fontWeight: 800, color: "var(--gold)" }}><input type="checkbox" checked={!!q.is_bet} onChange={(e) => set({ is_bet: e.target.checked })} style={{ width: 20, height: 20, accentColor: "var(--gold)" }} />Se apuesta antes (final)</label>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span className="field">Foto, audio o video de la pregunta {type === "video_cut" && <b className="gold"> (el video de la jugada)</b>}</span>
        {q.media_url ? (
          <div className="card" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8, background: "var(--bg)" }}>
            {q.media_type === "image" && <img src={q.media_url} alt="" style={{ maxHeight: 180, objectFit: "contain" }} />}
            {q.media_type === "audio" && <audio src={q.media_url} controls style={{ width: "100%" }} />}
            {q.media_type === "video" && (
              <VideoCutPicker url={q.media_url} cut={q.video_cut_at ?? null} showCut={type === "video_cut"} onCut={(s) => set({ video_cut_at: s })} />
            )}
            <button className="btn btn-sm" onClick={() => set({ media_url: null, media_type: null, video_cut_at: null })}>Quitar archivo</button>
          </div>
        ) : (
          <label style={{ border: "2px dashed var(--line-2)", padding: 18, textAlign: "center", display: "flex", flexDirection: "column", gap: 6, cursor: "pointer" }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>{uploading ? "Subiendo…" : "Tocá para elegir un archivo"}</span>
            <span className="muted" style={{ fontSize: 13 }}>JPG, PNG, MP3, MP4 · hasta 50 MB</span>
            <input type="file" accept="image/*,audio/*,video/*" hidden onChange={(e) => onFile(e.target.files?.[0], "media")} />
          </label>
        )}
      </div>

      <label className="field">
        Notas para el conductor (quién pasa al frente, pistas, etc.)
        <textarea className="textarea" rows={2} value={q.host_notes ?? ""} onChange={(e) => set({ host_notes: e.target.value })} />
      </label>

      {err && <div className="error-box">{err}</div>}
      <div className="row">
        <button className="btn btn-red" style={{ flex: 1 }} onClick={save} disabled={uploading}>Guardar pregunta</button>
        {q.id && <button className="btn btn-ghost" onClick={del} style={{ color: "var(--bad)" }}>Borrar</button>}
      </div>
    </div>
  );
}

function VideoCutPicker({ url, cut, showCut, onCut }: { url: string; cut: number | null; showCut: boolean; onCut: (s: number) => void }) {
  const [el, setEl] = useState<HTMLVideoElement | null>(null);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <video ref={setEl} src={url} controls playsInline style={{ width: "100%", maxHeight: 240, background: "#000" }} />
      {showCut && (
        <div className="row">
          <button className="btn btn-sm btn-gold" onClick={() => el && onCut(Math.round(el.currentTime * 10) / 10)}>Cortar en este segundo</button>
          <span style={{ fontSize: 14, fontWeight: 700 }}>{cut != null ? `Se corta en ${cut.toFixed(1)} s` : "Pausá el video donde querés cortar"}</span>
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* Equipos y participantes                                             */
/* ================================================================== */

function TeamsAdmin() {
  const { teams, players, reloadPlayers } = useGame({ players: true });
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    players.forEach((p) => (c[p.category] = (c[p.category] || 0) + 1));
    return c;
  }, [players]);

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    setMsg("");
    try {
      await fn();
      if (ok) setMsg(ok);
      await reloadPlayers();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const unassigned = players.filter((p) => !p.team_id);

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1 className="display" style={{ margin: 0, fontSize: 34 }}>Participantes y equipos</h1>
          <span className="muted" style={{ fontSize: 14 }}>{players.length} personas · {teams.length} equipos</span>
        </div>
        <button className="btn btn-gold" disabled={busy || !players.length} onClick={() => confirm("Esto rearma TODOS los equipos al azar, equilibrando categorías. ¿Seguir?") && run(() => api("/api/admin/balance", {}), "Equipos repartidos")}>
          Repartir equilibrado
        </button>
      </div>
      {msg && <div className="card" style={{ padding: "10px 14px", fontWeight: 700 }}>{msg}</div>}

      <div className="row">
        {Object.entries(CATEGORIES).map(([k, v]) => (
          <span key={k} className="chip"><b className="gold">{k}</b> {v} · {counts[k] || 0}</span>
        ))}
      </div>

      <details className="card" style={{ padding: 14 }} open={!players.length}>
        <summary style={{ cursor: "pointer", fontWeight: 800 }}>Cargar lista de personas</summary>
        <p className="muted" style={{ fontSize: 14 }}>
          Una persona por línea: <code>Nombre, CATEGORÍA</code>. Categorías: FU fundador, HH hincha histórico, HN hincha nuevo, FE femenino, JN jugador nuevo, JT jugador con trayectoria. También entiende “fundador”, “femenino”, etc.
        </p>
        <textarea className="textarea" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Feli, FU\nKiara, FE\nSebadutra, JT"} />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn btn-red" disabled={busy || !text.trim()} onClick={() => run(() => api("/api/admin/players", { text, replace: false }), "Agregados").then(() => setText(""))}>Agregar a la lista</button>
          <button className="btn" disabled={busy || !text.trim()} onClick={() => confirm("Borra a todos y carga esta lista. ¿Seguir?") && run(() => api("/api/admin/players", { text, replace: true }), "Lista reemplazada").then(() => setText(""))}>Reemplazar toda la lista</button>
        </div>
      </details>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
        {teams.map((t) => (
          <TeamCard key={t.id} team={t} players={players.filter((p) => p.team_id === t.id)} teams={teams} run={run} busy={busy} />
        ))}
        {unassigned.length > 0 && (
          <div className="card" style={{ borderTop: "6px solid var(--line-2)" }}>
            <div style={{ padding: "12px 14px", fontWeight: 800 }}>Sin equipo ({unassigned.length})</div>
            {unassigned.map((p) => <PlayerRow key={p.id} p={p} teams={teams} run={run} />)}
          </div>
        )}
      </div>
    </>
  );
}

function TeamCard({ team, players, teams, run, busy }: { team: Team; players: Player[]; teams: Team[]; run: (fn: () => Promise<unknown>, ok?: string) => Promise<void>; busy: boolean }) {
  const [name, setName] = useState(team.name);
  const [color, setColor] = useState(team.color);
  useEffect(() => {
    setName(team.name);
    setColor(team.color);
  }, [team.name, team.color]);
  const dirty = name !== team.name || color.toLowerCase() !== team.color.toLowerCase();
  const cats = players.reduce<Record<string, number>>((a, p) => ((a[p.category] = (a[p.category] || 0) + 1), a), {});
  const captain = players.find((p) => p.is_captain);
  return (
    <div className="card" style={{ borderTop: `6px solid ${team.color}`, display: "flex", flexDirection: "column" }}>
      <div className="row" style={{ padding: "12px 14px", flexWrap: "nowrap" }}>
        <input className="input" aria-label="Nombre del equipo" value={name} onChange={(e) => setName(e.target.value)} style={{ fontWeight: 800 }} />
        <input type="color" aria-label="Color del equipo" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: 44, height: 44, padding: 0, border: "1px solid var(--line-2)", background: "none", flex: "none" }} />
      </div>
      {dirty && <button className="btn btn-sm btn-red" style={{ margin: "0 14px 10px" }} disabled={busy} onClick={() => run(() => api("/api/admin/teams", { id: team.id, name, color }, "PUT"), "Equipo guardado")}>Guardar equipo</button>}
      <div style={{ padding: "0 14px 8px", fontSize: 12, fontWeight: 700, color: "var(--muted)" }}>
        Capitán: {captain?.name ?? "—"} · {Object.entries(cats).map(([k, v]) => `${k} ${v}`).join(" · ") || "vacío"}
      </div>
      {players.map((p) => <PlayerRow key={p.id} p={p} teams={teams} run={run} />)}
    </div>
  );
}

function PlayerRow({ p, teams, run }: { p: Player; teams: Team[]; run: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  return (
    <div className="row" style={{ padding: "6px 14px", borderTop: "1px solid var(--surface-2)", gap: 6, flexWrap: "nowrap" }}>
      <button title="Hacer capitán" aria-label="Hacer capitán" onClick={() => run(() => api("/api/admin/players", { id: p.id, is_captain: true }, "PUT"))} style={{ background: "none", border: "none", color: p.is_captain ? "var(--gold)" : "var(--line-2)", cursor: "pointer", fontSize: 18, padding: 0, width: 22 }}>★</button>
      <span style={{ flex: 1, fontSize: 14, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
      <select aria-label="Categoría" value={p.category} onChange={(e) => run(() => api("/api/admin/players", { id: p.id, category: e.target.value }, "PUT"))} style={{ background: "var(--bg)", color: "var(--text-2)", border: "1px solid var(--line-2)", fontSize: 11, fontWeight: 800, height: 28 }}>
        {Object.keys(CATEGORIES).map((k) => <option key={k} value={k}>{k}</option>)}
      </select>
      <select aria-label="Equipo" value={p.team_id ?? ""} onChange={(e) => run(() => api("/api/admin/players", { id: p.id, team_id: e.target.value ? Number(e.target.value) : null }, "PUT"))} style={{ background: "var(--bg)", color: "var(--text-2)", border: "1px solid var(--line-2)", fontSize: 12, height: 28, maxWidth: 90 }}>
        <option value="">—</option>
        {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <button aria-label="Borrar" onClick={() => confirm(`¿Borrar a ${p.name}?`) && run(() => api(`/api/admin/players?id=${p.id}`, undefined, "DELETE"))} style={{ background: "none", border: "none", color: "var(--faint)", cursor: "pointer", padding: 0, width: 18 }}>✕</button>
    </div>
  );
}

/* ================================================================== */
/* Links y QR                                                          */
/* ================================================================== */

function LinksAdmin() {
  const [data, setData] = useState<{ teams: Team[]; tokens: { team_id: number; token: string }[] } | null>(null);
  const [origin, setOrigin] = useState("");
  const load = useCallback(() => api<{ teams: Team[]; tokens: { team_id: number; token: string }[] }>("/api/host/current").then(setData), []);
  useEffect(() => {
    setOrigin(window.location.origin);
    load();
  }, [load]);
  if (!data) return <span className="muted">Cargando…</span>;
  return (
    <>
      <h1 className="display" style={{ margin: 0, fontSize: 34 }}>Links y QR</h1>
      <div className="card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8, fontSize: 15 }}>
        <span><b>TV:</b> <a href="/tv" target="_blank">{origin}/tv</a> (compu conectada a la tele; pide contraseña)</span>
        <span><b>Conductor:</b> <a href="/control" target="_blank">{origin}/control</a> (celular del conductor; pide contraseña)</span>
        <span><b>Público:</b> <a href="/mi-equipo" target="_blank">{origin}/mi-equipo</a> (cada uno busca su equipo)</span>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>Los QR de los capitanes también salen en la tele (pantalla “Sumate”). Si alguno se filtra, generá uno nuevo.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
        <div className="card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10, alignItems: "center" }}>
          <b>Público · ¿En qué equipo estoy?</b>
          <QR value={`${origin}/mi-equipo`} size={180} />
        </div>
        {data.teams.map((t) => {
          const tok = data.tokens.find((x) => x.team_id === t.id)?.token;
          const url = `${origin}/equipo/${tok}`;
          return (
            <div key={t.id} className="card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10, alignItems: "center", borderTop: `6px solid ${t.color}` }}>
              <b>Capitán · {t.name}</b>
              {tok && <QR value={url} size={180} />}
              <a href={url} target="_blank" style={{ fontSize: 12, wordBreak: "break-all" }}>{url}</a>
              <button className="btn btn-sm" onClick={() => confirm("El QR viejo deja de funcionar. ¿Seguir?") && api("/api/admin/teams", { id: t.id, regenerateToken: true }, "PUT").then(load)}>Generar QR nuevo</button>
            </div>
          );
        })}
      </div>
    </>
  );
}

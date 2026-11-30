import "server-only";
import { db } from "./supabase-server";
import type { GameState, PublicQ, Question, Reveal, Round, Screen, Team, TeamResult } from "./types";
import { AUTO_TYPES } from "./types";

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

/** Mezcla determinística a partir de un texto (misma semilla → mismo orden). */
export function seededShuffle<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const rnd = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const round10 = (n: number) => Math.round(n / 10) * 10;

export async function getState(): Promise<GameState> {
  const { data, error } = await db().from("game_state").select("*").eq("id", 1).single();
  if (error) throw new Error(error.message);
  return data as GameState;
}

async function patchState(patch: Partial<GameState> & Record<string, unknown>) {
  const { error } = await db()
    .from("game_state")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) throw new Error(error.message);
}

export async function getTeams(): Promise<Team[]> {
  const { data, error } = await db().from("teams").select("id,name,color,score").order("id");
  if (error) throw new Error(error.message);
  return data as Team[];
}

export async function getQuestion(id: string): Promise<Question> {
  const { data, error } = await db().from("questions").select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  return data as Question;
}

async function allQuestions(): Promise<Question[]> {
  const { data, error } = await db().from("questions").select("*").order("round_id").order("position");
  if (error) throw new Error(error.message);
  return data as Question[];
}

async function addScore(team: number, delta: number, reason: string, question: string | null) {
  if (!delta) return 0;
  const { data, error } = await db().rpc("add_score", {
    p_team: team,
    p_delta: Math.round(delta),
    p_reason: reason,
    p_question: question,
  });
  if (error) throw new Error(error.message);
  return data as number;
}

function positions(teams: Team[]): Record<string, number> {
  const sorted = teams.slice().sort((a, b) => b.score - a.score || a.id - b.id);
  const out: Record<string, number> = {};
  sorted.forEach((t, i) => (out[String(t.id)] = i + 1));
  return out;
}

/** Máximo que puede apostar un equipo: la mitad de sus puntos, mínimo 500. */
export function maxBet(score: number) {
  return Math.max(Math.floor(score / 2), 500);
}

/** Consigna secreta que le toca a cada equipo (acting / team_prompts). */
export function promptFor(q: Question, teamId: number, teamIds: number[]): string | null {
  const opts = (q.options || []).map((o) => o.text).filter(Boolean);
  if (!opts.length) return null;
  const order = seededShuffle(
    opts.map((_, i) => i),
    q.id
  );
  const idx = teamIds.indexOf(teamId);
  if (idx < 0) return null;
  return opts[order[idx % order.length]];
}

async function buildPublic(q: Question, hidePrompt: boolean): Promise<PublicQ> {
  const [{ data: round }, { count }] = await Promise.all([
    db().from("rounds").select("*").eq("id", q.round_id).single(),
    db().from("questions").select("id", { count: "exact", head: true }).eq("round_id", q.round_id),
  ]);
  const { count: before } = await db()
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("round_id", q.round_id)
    .lt("position", q.position);
  const items =
    q.type === "order"
      ? seededShuffle(
          q.options.map((o, i) => ({ id: i, text: o.text, image: o.image ?? null })),
          q.id + ":order"
        )
      : [];
  const showOptions = q.type === "mc" || q.type === "video_cut";
  return {
    id: q.id,
    roundId: q.round_id,
    roundTitle: (round as Round | null)?.title ?? "",
    index: (before ?? 0) + 1,
    total: count ?? 0,
    type: q.type,
    prompt: hidePrompt ? null : q.prompt,
    options: showOptions ? q.options.map((o) => ({ text: o.text, image: o.image ?? null })) : [],
    items: hidePrompt ? [] : items,
    mediaUrl: hidePrompt ? null : q.media_url,
    mediaType: hidePrompt ? null : q.media_type,
    videoCutAt: q.video_cut_at,
    timeLimit: q.time_limit,
    points: q.points,
    isDouble: q.is_double,
    isBet: q.is_bet,
    promptCount: q.type === "acting" || q.type === "team_prompts" ? q.options.length : 0,
  };
}

/* ------------------------------------------------------------------ */
/* Acciones del conductor                                              */
/* ------------------------------------------------------------------ */

/** Si salimos del ranking, guardamos las posiciones para mostrar ▲▼ la próxima vez. */
async function leavingRanking(state: GameState, next: Screen) {
  if (state.screen === "ranking" && next !== "ranking") {
    return { rank_prev: positions(await getTeams()) };
  }
  return {};
}

export async function setScreen(screen: Screen) {
  const state = await getState();
  await patchState({ screen, ...(await leavingRanking(state, screen)) });
}

export async function gotoQuestion(id: string, withIntro: boolean) {
  const state = await getState();
  const q = await getQuestion(id);
  // Si se vuelve a jugar una pregunta, se limpian sus respuestas (los puntos ya dados quedan).
  await Promise.all([
    db().from("answers").delete().eq("question_id", id),
    db().from("bets").delete().eq("question_id", id),
    db().from("buzzes").delete().eq("question_id", id),
  ]);
  const teams = await getTeams();
  const teamPrompts: Record<string, string> = {};
  if (q.type === "team_prompts") {
    for (const t of teams) {
      const p = promptFor(
        q,
        t.id,
        teams.map((x) => x.id)
      );
      if (p) teamPrompts[String(t.id)] = p;
    }
  }
  const screen: Screen = withIntro && state.round_id !== q.round_id ? "round_intro" : "question";
  await patchState({
    ...(await leavingRanking(state, screen)),
    screen,
    round_id: q.round_id,
    question_id: q.id,
    phase: q.is_bet ? "betting" : "ready",
    q: await buildPublic(q, q.is_bet),
    started_at: null,
    duration: null,
    paused_left: null,
    answered: [],
    bet_teams: [],
    buzz_order: [],
    acting_team: null,
    team_prompts: teamPrompts,
    reveal: null,
  });
}

/** Pasa a la pregunta siguiente (o la anterior) en el orden de rondas. */
export async function step(dir: 1 | -1) {
  const state = await getState();
  const qs = await allQuestions();
  if (!qs.length) return;
  const idx = qs.findIndex((x) => x.id === state.question_id);
  const next = idx < 0 ? (dir === 1 ? qs[0] : qs[qs.length - 1]) : qs[idx + dir];
  if (!next) {
    await setScreen("podium");
    return;
  }
  await gotoQuestion(next.id, dir === 1);
}

export async function closeBets() {
  const state = await getState();
  if (!state.question_id || state.phase !== "betting") return;
  const q = await getQuestion(state.question_id);
  await patchState({ phase: "ready", q: await buildPublic(q, false), screen: "question" });
}

export async function startTimer() {
  const state = await getState();
  if (!state.question_id || !state.q) return;
  if (state.phase === "betting") await closeBets();
  await patchState({
    screen: "question",
    phase: "open",
    started_at: new Date().toISOString(),
    duration: state.q.timeLimit,
    paused_left: null,
  });
}

export function remaining(state: GameState, now = Date.now()) {
  if (state.paused_left != null) return Number(state.paused_left);
  if (!state.started_at || !state.duration) return 0;
  return Math.max(0, state.duration - (now - new Date(state.started_at).getTime()) / 1000);
}

export async function pause() {
  const state = await getState();
  if (state.phase !== "open" || state.paused_left != null) return;
  await patchState({ paused_left: remaining(state) });
}

export async function resume() {
  const state = await getState();
  if (state.paused_left == null || !state.duration) return;
  const left = Number(state.paused_left);
  const started = Date.now() - (state.duration - left) * 1000;
  await patchState({ paused_left: null, started_at: new Date(started).toISOString() });
}

export async function addTime(seconds: number) {
  const state = await getState();
  if (!state.duration) return;
  if (state.paused_left != null) {
    await patchState({ paused_left: Number(state.paused_left) + seconds, duration: state.duration + seconds });
  } else {
    await patchState({ duration: state.duration + seconds });
  }
}

export async function closeQuestion() {
  const state = await getState();
  if (state.phase !== "open") return;
  await patchState({ phase: "closed", paused_left: 0 });
}

export async function setActingTeam(team: number | null) {
  await patchState({ acting_team: team, phase: "ready", started_at: null, duration: null, paused_left: null });
}

export async function toggleDouble() {
  const state = await getState();
  if (!state.question_id || !state.q) return;
  const q = await getQuestion(state.question_id);
  await db().from("questions").update({ is_double: !q.is_double }).eq("id", q.id);
  await patchState({ q: { ...state.q, isDouble: !q.is_double } });
}

/** Revela la respuesta. Las de corrección automática suman solas. */
export async function reveal() {
  const state = await getState();
  if (!state.question_id) return;
  if (state.phase === "revealed") return;
  const q = await getQuestion(state.question_id);
  const teams = await getTeams();
  const [{ data: answers }, { data: bets }] = await Promise.all([
    db().from("answers").select("*").eq("question_id", q.id),
    db().from("bets").select("*").eq("question_id", q.id),
  ]);
  const mult = q.is_double ? 2 : 1;
  const auto = AUTO_TYPES.includes(q.type);
  const results: TeamResult[] = [];

  for (const t of teams) {
    const a = (answers || []).find((x) => x.team_id === t.id);
    const b = (bets || []).find((x) => x.team_id === t.id);
    const betAmount = b ? (b.amount as number) : null;
    let correct: boolean | null = null;
    let pts = 0;
    if (auto) {
      if (!a) {
        correct = false;
      } else if (q.type === "order") {
        const choice = (a.choice?.order ?? []) as number[];
        const n = q.options.length || 1;
        const hits = choice.filter((id, i) => id === i).length;
        correct = hits === n;
        pts = round10(((q.points * hits) / n) * mult);
      } else {
        correct = a.choice?.index === q.correct;
        if (correct) {
          const limitMs = q.time_limit * 1000;
          const speed = 1 - 0.5 * Math.min(1, (a.elapsed_ms as number) / limitMs);
          pts = round10(q.points * speed * mult);
        }
      }
      if (q.is_bet) {
        pts = correct ? betAmount ?? 0 : -(betAmount ?? 0);
        if (b) await db().from("bets").update({ result: pts }).eq("question_id", q.id).eq("team_id", t.id);
        if (a) await db().from("answers").update({ is_correct: correct, points: 0 }).eq("id", a.id);
      } else if (a) {
        await db().from("answers").update({ is_correct: correct, points: pts }).eq("id", a.id);
      }
      const applied = await addScore(t.id, pts, `Pregunta ${q.position} (ronda ${q.round_id})`, q.id);
      pts = applied;
    }
    results.push({
      team: t.id,
      choice: a?.choice ?? null,
      correct,
      points: pts,
      bet: betAmount,
      answered: !!a,
    });
  }

  const rev: Reveal = {
    correct: q.type === "mc" || q.type === "video_cut" ? q.correct : null,
    answerText: q.answer_text,
    orderCorrect:
      q.type === "order" ? q.options.map((o, i) => ({ id: i, text: o.text, image: o.image ?? null })) : undefined,
    results,
  };
  await patchState({ phase: "revealed", paused_left: 0, reveal: rev, screen: "question" });
}

/**
 * El conductor marca si un equipo acertó (preguntas al frente, actuación, pulsador,
 * consignas por equipo) o corrige una automática. Si la pregunta es de apuesta,
 * suma o resta lo apostado; si no, suma los puntos de la pregunta.
 */
export async function mark(teamId: number, correct: boolean | null) {
  const state = await getState();
  if (!state.question_id) return;
  const q = await getQuestion(state.question_id);
  // En respuesta escrita se corrige recién después de revelar (si no, se bloquea la respuesta del equipo)
  if (q.type === "written" && state.phase !== "revealed") throw new Error("Primero revelá las respuestas");
  const mult = q.is_double ? 2 : 1;
  let delta = 0;
  let newPts = 0;

  if (q.is_bet) {
    const { data: b } = await db()
      .from("bets")
      .select("*")
      .eq("question_id", q.id)
      .eq("team_id", teamId)
      .maybeSingle();
    const amount = (b?.amount as number) ?? 0;
    const old = (b?.result as number | null) ?? 0;
    newPts = correct === null ? 0 : correct ? amount : -amount;
    delta = newPts - old;
    if (b) await db().from("bets").update({ result: newPts }).eq("question_id", q.id).eq("team_id", teamId);
  } else {
    const { data: a } = await db()
      .from("answers")
      .select("*")
      .eq("question_id", q.id)
      .eq("team_id", teamId)
      .maybeSingle();
    const old = (a?.points as number | null) ?? 0;
    newPts = correct ? q.points * mult : 0;
    delta = newPts - old;
    if (a) {
      await db().from("answers").update({ is_correct: correct, points: newPts }).eq("id", a.id);
    } else {
      await db()
        .from("answers")
        .insert({ question_id: q.id, team_id: teamId, choice: { manual: true }, is_correct: correct, points: newPts });
    }
  }
  if (delta) await addScore(teamId, delta, `Corrección pregunta ${q.position} (ronda ${q.round_id})`, q.id);

  // Reflejar en la TV
  const fresh = await getState();
  const base: Reveal = fresh.reveal ?? {
    correct: q.type === "mc" || q.type === "video_cut" ? q.correct : null,
    answerText: q.answer_text,
    results: [],
  };
  const results = base.results.filter((r) => r.team !== teamId);
  const prev = base.results.find((r) => r.team === teamId);
  const { data: bet } = await db()
    .from("bets")
    .select("amount")
    .eq("question_id", q.id)
    .eq("team_id", teamId)
    .maybeSingle();
  results.push({
    team: teamId,
    choice: prev?.choice ?? null,
    correct,
    points: newPts,
    bet: (bet?.amount as number) ?? null,
    answered: prev?.answered ?? true,
  });
  results.sort((a, b) => a.team - b.team);
  await patchState({ reveal: { ...base, results } });
}

export async function adjust(teamId: number, delta: number, reason: string) {
  const state = await getState();
  await addScore(teamId, delta, reason || "Ajuste manual", state.question_id);
}

/** Deja el puntaje de un equipo en un número exacto (queda en el historial y se puede deshacer). */
export async function setScore(teamId: number, score: number) {
  const target = Math.max(0, Math.round(score));
  const { data: t } = await db().from("teams").select("score").eq("id", teamId).single();
  const delta = target - ((t?.score as number) ?? 0);
  const state = await getState();
  if (delta) await addScore(teamId, delta, `Puntaje fijado en ${target}`, state.question_id);
}

export async function undo() {
  const { data } = await db()
    .from("score_log")
    .select("*")
    .eq("undone", false)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  await db().from("score_log").update({ undone: true }).eq("id", data.id);
  const { data: t } = await db().from("teams").select("score").eq("id", data.team_id).single();
  const newScore = Math.max(0, (t?.score as number) - (data.delta as number));
  await db().from("teams").update({ score: newScore, updated_at: new Date().toISOString() }).eq("id", data.team_id);
  return data;
}

export async function resetGame() {
  await Promise.all([
    db().from("answers").delete().not("question_id", "is", null),
    db().from("bets").delete().not("question_id", "is", null),
    db().from("buzzes").delete().not("question_id", "is", null),
    db().from("score_log").delete().gte("id", 0),
  ]);
  await db().from("teams").update({ score: 0, updated_at: new Date().toISOString() }).gte("id", 0);
  await patchState({
    screen: "cover",
    round_id: null,
    question_id: null,
    phase: "idle",
    q: null,
    started_at: null,
    duration: null,
    paused_left: null,
    answered: [],
    bet_teams: [],
    buzz_order: [],
    acting_team: null,
    team_prompts: {},
    reveal: null,
    rank_prev: {},
  });
}

/* ------------------------------------------------------------------ */
/* Equipos                                                             */
/* ------------------------------------------------------------------ */

export async function teamByToken(token: string): Promise<Team | null> {
  if (!token) return null;
  const { data } = await db().from("team_tokens").select("team_id").eq("token", token).maybeSingle();
  if (!data) return null;
  const { data: t } = await db().from("teams").select("id,name,color,score").eq("id", data.team_id).single();
  return (t as Team) ?? null;
}

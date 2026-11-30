"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { sb } from "./supabase-browser";
import type { GameState, Player, Round, Team } from "./types";

/* ---------------- fetch helpers ---------------- */

export async function api<T = unknown>(path: string, body?: unknown, method?: string): Promise<T> {
  const res = await fetch(path, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Error ${res.status}`);
  return data as T;
}

/* ---------------- reloj del servidor ---------------- */

let offsetCache: number | null = null;

/** Diferencia entre el reloj del servidor y el del dispositivo (ms). */
export function useServerOffset() {
  const [offset, setOffset] = useState(offsetCache ?? 0);
  useEffect(() => {
    if (offsetCache != null) return;
    let cancelled = false;
    (async () => {
      const samples: number[] = [];
      for (let i = 0; i < 3; i++) {
        try {
          const t0 = Date.now();
          const { now } = await api<{ now: number }>("/api/time");
          const t1 = Date.now();
          samples.push(now - (t0 + t1) / 2);
        } catch {
          /* sin red: queda en 0 */
        }
      }
      if (!cancelled && samples.length) {
        samples.sort((a, b) => a - b);
        offsetCache = samples[Math.floor(samples.length / 2)];
        setOffset(offsetCache);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return offset;
}

/** Segundos que quedan en el cronómetro, actualizado varias veces por segundo. */
export function useCountdown(state: GameState | null) {
  const offset = useServerOffset();
  const calc = useCallback(() => {
    if (!state || !state.duration) return null;
    if (state.paused_left != null) return Number(state.paused_left);
    if (!state.started_at) return state.duration;
    const now = Date.now() + offset;
    return Math.max(0, state.duration - (now - new Date(state.started_at).getTime()) / 1000);
  }, [state, offset]);
  const [left, setLeft] = useState<number | null>(calc);
  useEffect(() => {
    setLeft(calc());
    const id = setInterval(() => setLeft(calc()), 200);
    return () => clearInterval(id);
  }, [calc]);
  return left;
}

/* ---------------- estado del juego en tiempo real ---------------- */

export function useGame(opts: { players?: boolean; rounds?: boolean } = {}) {
  const [state, setState] = useState<GameState | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [online, setOnline] = useState(true);
  const lastUpdate = useRef<string>("");

  const loadState = useCallback(async () => {
    const { data, error } = await sb().from("game_state").select("*").eq("id", 1).single();
    if (!error && data) {
      setOnline(true);
      if (data.updated_at !== lastUpdate.current) {
        lastUpdate.current = data.updated_at;
        setState(data as GameState);
      }
    } else if (error) setOnline(false);
  }, []);
  const loadTeams = useCallback(async () => {
    const { data } = await sb().from("teams").select("id,name,color,score").order("id");
    if (data) setTeams(data as Team[]);
  }, []);
  const loadPlayers = useCallback(async () => {
    const { data } = await sb().from("players").select("*").order("name");
    if (data) setPlayers(data as Player[]);
  }, []);
  const loadRounds = useCallback(async () => {
    const { data } = await sb().from("rounds").select("*").order("id");
    if (data) setRounds(data as Round[]);
  }, []);

  useEffect(() => {
    loadState();
    loadTeams();
    if (opts.players) loadPlayers();
    if (opts.rounds) loadRounds();
    const ch = sb()
      .channel("juego-" + Math.random().toString(36).slice(2))
      .on("postgres_changes", { event: "*", schema: "public", table: "game_state" }, (p) => {
        const row = p.new as GameState;
        if (row && row.id === 1) {
          lastUpdate.current = row.updated_at;
          setState(row);
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "teams" }, () => loadTeams())
      .on("postgres_changes", { event: "*", schema: "public", table: "players" }, () => {
        if (opts.players) loadPlayers();
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          loadState();
          loadTeams();
        }
      });
    // Respaldo por si el tiempo real se corta (wifi del salón...)
    const poll = setInterval(() => {
      loadState();
      loadTeams();
    }, 4000);
    const onVis = () => {
      if (document.visibilityState === "visible") {
        loadState();
        loadTeams();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVis);
      sb().removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { state, teams, players, rounds, online, reload: loadState, reloadPlayers: loadPlayers };
}

/* ---------------- presencia de capitanes ---------------- */

/** El celular del capitán avisa que está conectado. */
export function useAnnounce(teamId: number | null) {
  useEffect(() => {
    if (!teamId) return;
    const ch = sb().channel("capitanes", { config: { presence: { key: String(teamId) } } });
    ch.subscribe(async (status) => {
      if (status === "SUBSCRIBED") await ch.track({ team: teamId, at: Date.now() });
    });
    return () => {
      sb().removeChannel(ch);
    };
  }, [teamId]);
}

/** La TV / el conductor ven qué capitanes están conectados. */
export function useConnectedTeams() {
  const [ids, setIds] = useState<number[]>([]);
  useEffect(() => {
    const ch = sb().channel("capitanes", { config: { presence: { key: "tv-" + Math.random().toString(36).slice(2) } } });
    const sync = () => {
      const st = ch.presenceState() as Record<string, { team?: number }[]>;
      const s = new Set<number>();
      Object.values(st).forEach((arr) => arr.forEach((m) => m.team && s.add(m.team)));
      setIds([...s]);
    };
    ch.on("presence", { event: "sync" }, sync).subscribe();
    return () => {
      sb().removeChannel(ch);
    };
  }, []);
  return ids;
}

/* ---------------- utilidades de formato ---------------- */

export const fmt = (n: number) => n.toLocaleString("es-UY");

export function rankTeams(teams: Team[]) {
  return teams.slice().sort((a, b) => b.score - a.score || a.id - b.id);
}

/** Texto oscuro o claro según el color de fondo. */
export function inkOn(hex: string) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16) || 0;
  const g = parseInt(h.slice(2, 4), 16) || 0;
  const b = parseInt(h.slice(4, 6), 16) || 0;
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? "#0A0A0C" : "#F5F3EE";
}

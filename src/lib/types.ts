export type QType = "mc" | "video_cut" | "order" | "written" | "verbal" | "acting" | "buzzer" | "team_prompts";
export type Screen = "cover" | "join" | "teams" | "round_intro" | "question" | "ranking" | "podium";
export type Phase = "idle" | "betting" | "ready" | "open" | "closed" | "revealed";

export const QTYPE_LABEL: Record<QType, string> = {
  mc: "Opción múltiple",
  video_cut: "Video cortado",
  order: "Ordenar",
  written: "Respuesta escrita (al frente)",
  verbal: "En voz alta (sin celular)",
  acting: "Actuación (consigna secreta)",
  buzzer: "Pulsador",
  team_prompts: "Consigna distinta por equipo",
};

/** Tipos que se corrigen solos al revelar. */
export const AUTO_TYPES: QType[] = ["mc", "video_cut", "order"];

/** Tipos donde los equipos responden desde el celular (hay que iniciar el cronómetro). */
export const PHONE_TYPES: QType[] = ["mc", "video_cut", "order", "written"];

export const CATEGORIES: Record<string, string> = {
  FU: "Fundador",
  HH: "Hincha histórico",
  HN: "Hincha nuevo",
  FE: "Femenino",
  JN: "Jugador nuevo",
  JT: "Jugador con trayectoria",
};

export interface Team {
  id: number;
  name: string;
  color: string;
  score: number;
}

export interface Player {
  id: string;
  name: string;
  category: string;
  team_id: number | null;
  is_captain: boolean;
}

export interface Round {
  id: number;
  title: string;
  description: string;
}

export interface Option {
  text: string;
  image?: string | null;
}

export interface Question {
  id: string;
  round_id: number;
  position: number;
  type: QType;
  prompt: string;
  answer_text: string;
  options: Option[];
  correct: number | null;
  media_url: string | null;
  media_type: "image" | "audio" | "video" | null;
  video_cut_at: number | null;
  time_limit: number;
  points: number;
  is_double: boolean;
  is_bet: boolean;
  host_notes: string;
}

/** Versión pública de la pregunta (lo que ven TV y celulares). Nunca trae la correcta. */
export interface PublicQ {
  id: string;
  roundId: number;
  roundTitle: string;
  index: number;
  total: number;
  type: QType;
  prompt: string | null; // null mientras se apuesta
  options: Option[]; // mc / video_cut
  items: { id: number; text: string; image?: string | null }[]; // order (mezclados)
  mediaUrl: string | null;
  mediaType: "image" | "audio" | "video" | null;
  videoCutAt: number | null;
  timeLimit: number;
  points: number;
  isDouble: boolean;
  isBet: boolean;
  promptCount: number; // acting / team_prompts
}

export interface TeamResult {
  team: number;
  choice: unknown;
  correct: boolean | null; // null = sin corregir todavía
  points: number;
  bet?: number | null;
  answered: boolean;
}

export interface Reveal {
  correct: number | null;
  answerText: string;
  orderCorrect?: { id: number; text: string; image?: string | null }[];
  results: TeamResult[];
}

export interface GameState {
  id: number;
  screen: Screen;
  round_id: number | null;
  question_id: string | null;
  phase: Phase;
  q: PublicQ | null;
  started_at: string | null;
  duration: number | null;
  paused_left: number | null;
  answered: number[];
  bet_teams: number[];
  buzz_order: { team: number; ms: number }[];
  acting_team: number | null;
  team_prompts: Record<string, string>;
  reveal: Reveal | null;
  rank_prev: Record<string, number>;
  updated_at: string;
}

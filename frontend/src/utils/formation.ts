import { authenticatedFetch, getApiBase } from "./api";

export interface QuizQuestion {
  question: string;
  choices: string[];
  answer: number;
  explanation: string;
}

export interface Lesson {
  id: number;
  title: string;
  video_url: string | null;
  content: string | null;
  pass_score: number;
  quiz: QuizQuestion[];
}

export interface Course {
  id: number;
  title: string;
  description: string | null;
  published: number;
  self_enroll: number;
  lesson_count: number;
  learner_count: number;
  finished_count: number;
}

export interface LessonProgress {
  lesson_id: number;
  attempts: number;
  best_score: number | null;
  completed_at: string | null;
}

export interface Learner {
  member_id: number;
  first_name: string;
  last_name: string;
  enrolled_at: string;
  last_seen_at: string | null;
  progress: LessonProgress[];
}

// Clés de traduction utilisées quand le serveur ne fournit pas de message.
export class FormationError extends Error {
  constructor(
    public key: "error" | "offline" | "forbidden",
    message = "",
  ) {
    super(message);
  }
}

// `api` (utils/api.ts) remplace une requête échouée par des données fictives ou
// un faux succès. Pour la progression et les quiz, un échec doit se voir.
export async function formationFetch<T = any>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await authenticatedFetch(`${getApiBase()}/api${path}`, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new FormationError("offline");
  }
  const data = await res.json().catch(() => null);
  if (res.status === 403) throw new FormationError("forbidden");
  // Les messages 4xx de l'API formation sont écrits pour l'utilisateur.
  if (!res.ok)
    throw new FormationError("error", res.status < 500 ? (data?.error ?? "") : "");
  return data as T;
}

export function errorText(e: unknown, t: (key: string) => string): string {
  if (e instanceof FormationError) return e.message || t(`formation.${e.key}`);
  return t("formation.error");
}

export type VideoSource = { kind: "iframe" | "file" | "link"; src: string };

// Lecteur à utiliser pour un lien de vidéo, ou null s'il n'est pas exploitable.
export function videoSource(raw: string | null | undefined): VideoSource | null {
  let url: URL;
  try {
    url = new URL((raw ?? "").trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);

  let youtube: string | null | undefined;
  if (host === "youtu.be") youtube = parts[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com")
    youtube = ["embed", "live", "shorts"].includes(parts[0] ?? "")
      ? parts[1]
      : url.searchParams.get("v");
  if (youtube && /^[\w-]{11}$/.test(youtube)) {
    const start = parseInt(url.searchParams.get("t") ?? url.searchParams.get("start") ?? "", 10);
    return {
      kind: "iframe",
      src: `https://www.youtube-nocookie.com/embed/${youtube}?rel=0${start > 0 ? `&start=${start}` : ""}`,
    };
  }

  if (host === "vimeo.com" && /^\d+$/.test(parts[0] ?? "")) {
    // Vidéo non répertoriée : vimeo.com/<id>/<clé>
    const key = /^[0-9a-f]+$/i.test(parts[1] ?? "") ? `?h=${parts[1]}` : "";
    return { kind: "iframe", src: `https://player.vimeo.com/video/${parts[0]}${key}` };
  }

  if (/\.(mp4|webm|m4v|mov)$/i.test(url.pathname)) return { kind: "file", src: url.href };
  return { kind: "link", src: url.href };
}

// SQLite renvoie des dates UTC sans fuseau : « 2026-12-11 12:00:00 ».
export const parseUtc = (value: string) => new Date(value.replace(" ", "T") + "Z");

const INACTIVE_DAYS = 14;

// Résumé d'un apprenant pour le tableau de suivi du pasteur.
export function summarize(learner: Learner, lessonCount: number, now = new Date()) {
  const done = learner.progress.filter((p) => p.completed_at).length;
  const scores = learner.progress.flatMap((p) => (p.best_score === null ? [] : [p.best_score]));
  const finished = lessonCount > 0 && done >= lessonCount;
  const last = parseUtc(learner.last_seen_at ?? learner.enrolled_at);
  return {
    done,
    finished,
    percent: lessonCount ? Math.round((done / lessonCount) * 100) : 0,
    score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    inactive: !finished && now.getTime() - last.getTime() > INACTIVE_DAYS * 86_400_000,
  };
}

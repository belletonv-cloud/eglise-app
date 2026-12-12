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

export interface MyCourse {
  id: number;
  title: string;
  description: string | null;
  enrolled: boolean;
  lesson_count: number;
  done_count: number;
}

// Cours proposé sur l'accueil : le plus avancé parmi ceux à finir.
export function courseToContinue(courses: MyCourse[]): MyCourse | undefined {
  return courses
    .filter((c) => c.enrolled && c.done_count < c.lesson_count)
    .sort((a, b) => b.done_count / b.lesson_count - a.done_count / a.lesson_count)[0];
}

export interface ThreadMessage {
  id: number;
  body: string;
  created_at: string;
  author: string | null;
  mine: boolean;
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

// Comme `api`, mais une lecture qui échoue lève aussi une erreur : l'écran ne
// doit pas confondre une panne avec « aucun cours ».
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
  // Une réponse illisible, ou dont « data » n'est ni une liste ni un objet, est
  // une panne : l'écran l'annonce au lieu de planter.
  if (res.ok && (!data || typeof data !== "object" || ("data" in data && (data.data === null || typeof data.data !== "object"))))
    throw new FormationError("error");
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

type Visit = { enrolled_at: string; last_seen_at: string | null };

// Sans aucune visite, le délai court depuis l'inscription.
const isInactive = (v: Visit, now: Date) =>
  now.getTime() - parseUtc(v.last_seen_at ?? v.enrolled_at).getTime() > INACTIVE_DAYS * 86_400_000;

// Résumé d'un apprenant pour le tableau de suivi du pasteur.
export function summarize(learner: Learner, lessonCount: number, now = new Date()) {
  const done = learner.progress.filter((p) => p.completed_at).length;
  const scores = learner.progress.flatMap((p) => (p.best_score === null ? [] : [p.best_score]));
  const finished = lessonCount > 0 && done >= lessonCount;
  return {
    done,
    finished,
    percent: lessonCount ? Math.round((done / lessonCount) * 100) : 0,
    score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    inactive: !finished && isInactive(learner, now),
  };
}

export interface Enrollment extends Visit {
  member_id: number;
  first_name: string;
  last_name: string;
  email: string | null;
  course_id: number;
  course_title: string;
  lesson_count: number;
  done_count: number;
}

// Du plus urgent au moins urgent : c'est l'ordre d'affichage.
export const LEARNER_STATUSES = ["inactive", "not_started", "in_progress", "finished"] as const;
export type LearnerStatus = (typeof LEARNER_STATUSES)[number];

export function enrollmentStatus(e: Enrollment, now = new Date()): LearnerStatus {
  if (e.lesson_count > 0 && e.done_count >= e.lesson_count) return "finished";
  // Un cours encore sans leçon ne peut pas être suivi : personne à relancer.
  if (e.lesson_count > 0 && isInactive(e, now)) return "inactive";
  return e.done_count > 0 ? "in_progress" : "not_started";
}

// Une entrée par personne, avec son statut le plus urgent, les urgences d'abord.
export function groupLearners(enrollments: Enrollment[], now = new Date()) {
  const people = new Map<number, { id: number; name: string; first_name: string; email: string | null; status: LearnerStatus; courses: (Enrollment & { status: LearnerStatus })[] }>();
  const rank = (s: LearnerStatus) => LEARNER_STATUSES.indexOf(s);
  for (const e of enrollments) {
    const course = { ...e, status: enrollmentStatus(e, now) };
    const person = people.get(e.member_id);
    if (!person) {
      const name = `${e.first_name} ${e.last_name ?? ""}`.trim();
      people.set(e.member_id, { id: e.member_id, name, first_name: e.first_name, email: e.email, status: course.status, courses: [course] });
      continue;
    }
    person.courses.push(course);
    if (rank(course.status) < rank(person.status)) person.status = course.status;
  }
  return [...people.values()].sort((a, b) => rank(a.status) - rank(b.status) || a.name.localeCompare(b.name, "fr"));
}

// Ouvre la messagerie du pasteur avec le message rédigé : il le relit et l'envoie.
export const mailto = (email: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, "\r\n"))}`;

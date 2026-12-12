// Règles métier de la formation, partagées par la gestion et la vue apprenant.

const MAX_QUESTIONS = 50;

export function isHttpUrl(value) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

// Vérifie et nettoie un quiz reçu du client. Renvoie { quiz } ou { error }.
export function normalizeQuiz(input) {
  if (input === undefined || input === null) return { quiz: [] };
  if (!Array.isArray(input)) return { error: "Le quiz doit être une liste de questions" };
  if (input.length > MAX_QUESTIONS) return { error: `Un quiz compte au maximum ${MAX_QUESTIONS} questions` };
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const quiz = [];
  for (const [i, q] of input.entries()) {
    const n = i + 1;
    const question = text(q?.question, 500);
    if (!question) return { error: `Question ${n} : l'énoncé est vide` };
    const choices = Array.isArray(q.choices) ? q.choices.map((c) => text(c, 300)) : [];
    if (choices.length < 2 || choices.length > 6) return { error: `Question ${n} : il faut entre 2 et 6 réponses` };
    if (choices.some((c) => !c)) return { error: `Question ${n} : une réponse est vide` };
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= choices.length)
      return { error: `Question ${n} : indique la bonne réponse` };
    quiz.push({ question, choices, answer: q.answer, explanation: text(q.explanation, 1000) });
  }
  return { quiz };
}

// Texte d'un message, ou null s'il est vide ou trop long.
export function messageText(body) {
  const text = typeof body?.body === "string" ? body.body.trim() : "";
  return text && text.length <= 2000 ? text : null;
}
export const MESSAGE_ERROR = "Écris un message de 2 000 caractères au maximum";

export function parseQuiz(raw) {
  if (!raw) return [];
  try {
    const quiz = JSON.parse(raw);
    return Array.isArray(quiz) ? quiz : [];
  } catch {
    return [];
  }
}

export function gradeQuiz(quiz, answers) {
  const results = quiz.map((q, i) => answers[i] === q.answer);
  const correct = results.filter(Boolean).length;
  return { results, correct, score: Math.round((correct / quiz.length) * 100) };
}

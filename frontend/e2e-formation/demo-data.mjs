// Données de démonstration : un parcours de formation plausible pour une église,
// avec des apprenants à tous les stades. Toutes les personnes sont fictives.
// `seen` et `enrolled` sont des nombres de jours dans le passé.

const q = (question, choices, answer, explanation = "") => ({ question, choices, answer, explanation });

// Vidéo libre de droits (Blender Foundation), à remplacer par les vraies vidéos.
const VIDEO = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";

export const members = [
  ["Admin", "Démo", "admin@demo.church", "admin"],
  ["Samuel", "Riou", "pasteur@demo.church", "pastor"],
  ["Anne", "Martin", "member@demo.church", "member"],
  ["Marc", "Leroy", "marc@demo.church", "member"],
  ["Julie", "Le Gall", "julie@demo.church", "member"],
  ["Élie", "Moreau", "elie@demo.church", "member"],
  ["Sarah", "Nguyen", "sarah@demo.church", "member"],
  ["Thomas", "Kerbrat", "thomas@demo.church", "member"],
  ["Grâce", "Mbemba", "grace@demo.church", "member"],
  ["David", "Tanguy", "david@demo.church", "member"],
  ["Léa", "Guillou", "lea@demo.church", "member"],
  ["Noé", "Perrin", "noe@demo.church", "member"],
].map(([first_name, last_name, email, role]) => ({ first_name, last_name, email, role }));

export const houseGroup = { name: "Groupe de maison Rennes Nord", emails: ["julie@demo.church", "lea@demo.church", "noe@demo.church"] };
export const team = { name: "Accueil", emails: ["marc@demo.church", "sarah@demo.church"] };

export const courses = [
  {
    title: "École du disciple",
    description: "Six leçons pour poser les bases de la vie avec Jésus.\nUne leçon par semaine, à reprendre ensemble le mardi soir.",
    published: 1,
    self_enroll: 0,
    lessons: [
      {
        title: "Le salut par la grâce",
        video_url: VIDEO,
        content: "À lire avant la rencontre : Éphésiens 2.1-10.\n\nÀ noter : qu'est-ce qui a changé pour toi depuis que tu connais Jésus ?",
        quiz: [
          q("Selon Éphésiens 2.8, par quoi sommes-nous sauvés ?", ["Par nos efforts", "Par la grâce, au moyen de la foi", "Par notre naissance"], 1, "Le salut est un don de Dieu, il ne se gagne pas."),
          q("Quelle place ont les bonnes œuvres dans Éphésiens 2.10 ?", ["Elles achètent le salut", "Elles n'ont aucune importance", "Dieu les a préparées pour que nous les pratiquions"], 2, "Elles sont le fruit du salut, pas sa cause."),
          q("Dans quelle lettre se trouve ce passage ?", ["Éphésiens", "Romains", "Galates"], 0),
        ],
      },
      {
        title: "Lire la Bible chaque jour",
        video_url: VIDEO,
        content: "Cette semaine, lis un chapitre de l'évangile de Marc par jour.\n\nTrois questions à te poser :\n1. Que dit ce texte de Dieu ?\n2. Que dit-il de moi ?\n3. Que vais-je mettre en pratique ?",
        quiz: [
          q("Combien y a-t-il d'évangiles dans le Nouveau Testament ?", ["Trois", "Quatre", "Douze"], 1, "Matthieu, Marc, Luc et Jean."),
          q("Qui a écrit le livre des Actes ?", ["Luc", "Pierre", "Jean"], 0, "Luc, dont l'évangile forme la première partie du récit."),
        ],
      },
      { title: "La prière", video_url: VIDEO, content: "Lis Matthieu 6.5-15, puis prends dix minutes par jour pour prier.\n\nNote un sujet de reconnaissance et un sujet de demande, nous en parlerons mardi.", quiz: [] },
      {
        title: "Le Saint-Esprit",
        video_url: VIDEO,
        content: "À lire : Actes 1.8 et Galates 5.16-25.",
        quiz: [q("Que cite Galates 5.22 en premier dans le fruit de l'Esprit ?", ["La patience", "L'amour", "La joie"], 1), q("Selon Actes 1.8, pour quoi l'Esprit donne-t-il une puissance ?", ["Être témoins de Jésus", "Dominer les autres"], 0)],
      },
      { title: "La vie dans l'Église", video_url: "", content: "À lire : Actes 2.42-47.\n\nRepère ce que faisaient ensemble les premiers chrétiens. Dans quoi as-tu envie de t'engager ?", quiz: [] },
      { title: "Partager sa foi", video_url: VIDEO, content: "Prépare ton témoignage en trois minutes : avant, la rencontre avec Jésus, depuis.", quiz: [] },
    ],
    learners: [
      { email: "marc@demo.church", enrolled: 45, seen: 2, done: 6 },
      { email: "sarah@demo.church", enrolled: 45, seen: 5, done: 4 },
      { email: "thomas@demo.church", enrolled: 45, seen: 26, done: 2 },
      { email: "elie@demo.church", enrolled: 30, seen: null, done: 0 },
      { email: "grace@demo.church", enrolled: 45, seen: 1, done: 5 },
      { email: "member@demo.church", enrolled: 3, seen: null, done: 0 },
    ],
  },
  {
    title: "Préparation au baptême",
    description: "Pour comprendre le sens du baptême et s'y préparer avec un responsable.",
    published: 1,
    self_enroll: 1,
    lessons: [
      { title: "Pourquoi se faire baptiser ?", video_url: VIDEO, content: "À lire : Matthieu 28.18-20 et Romains 6.3-4.", quiz: [q("Que représente le baptême dans Romains 6 ?", ["L'union à la mort et à la résurrection de Jésus", "L'entrée dans une association"], 0)] },
      { title: "Écrire son témoignage", video_url: "", content: "Écris ton témoignage et apporte-le à ton entretien.", quiz: [] },
    ],
    learners: [
      { email: "sarah@demo.church", enrolled: 20, seen: 4, done: 2 },
      { email: "david@demo.church", enrolled: 8, seen: 6, done: 1 },
      { email: "thomas@demo.church", enrolled: 10, seen: 9, done: 1 },
    ],
  },
  {
    title: "Servir à l'accueil",
    description: "En préparation.",
    published: 0,
    self_enroll: 0,
    lessons: [{ title: "Accueillir comme Jésus", video_url: "", content: "À rédiger.", quiz: [] }],
    learners: [],
  },
];

// Un échange terminé et une question qui attend.
export const questions = [
  {
    lesson: "La prière",
    learner: "sarah@demo.church",
    messages: [
      ["sarah@demo.church", "Je n'arrive pas à tenir dix minutes, mon esprit part ailleurs. C'est normal ?", 4],
      ["pasteur@demo.church", "Oui, et tu n'es pas la seule ! Essaie de prier à voix haute, ou d'écrire tes sujets.", 3],
    ],
  },
  {
    lesson: "Lire la Bible chaque jour",
    learner: "thomas@demo.church",
    messages: [["thomas@demo.church", "Par quel livre me conseilles-tu de commencer ?", 27]],
  },
];

// Agenda partagé avec le site public. Dates relatives à aujourd'hui (jour local).
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
// Prochain jour de la semaine voulu (0 = dimanche), au plus tôt dans `after` jours.
export const nextWeekday = (weekday, after = 0) => {
  let n = (weekday - new Date().getDay() + 7) % 7;
  if (n < after) n += 7;
  return day(n);
};
export function churchEvents() {
  return [
    // Une trentaine d'événements passés : l'app n'en lisait que 25, les plus anciens.
    ...Array.from({ length: 30 }, (_, i) => ({ title: `Réunion passée ${i + 1}`, start_date: day(-400 + i), source: "cieuxouverts.bzh" })),
    { title: "Culte du dimanche", start_date: day(-60), start_time: "10:30", repeat_period: "weekly:0", location: "Rennes", source: "cieuxouverts.bzh",
      // Le prochain culte est annulé : ni le site ni l'app ne doivent le montrer.
      exceptions: [{ exception_date: nextWeekday(0, 1), type: "cancelled", reason: "Culte commun" }] },
    { title: "Soirée Cieux Ouverts", start_date: day(-90), start_time: "20:00", repeat_period: "monthly_weekday:-1:5", source: "cieuxouverts.bzh" },
    { title: "Autel de Louange", start_date: day(-10), start_time: "19:30", repeat_period: "nweeks:4:4", source: "cieuxouverts.bzh" },
    { title: "Rythme inconnu", start_date: day(-10), repeat_period: "yearly", source: "cieuxouverts.bzh" },
    { title: "Repas solidaire", start_date: day(12), start_time: "12:00", source: "bras-ouverts" },
    { title: "Fête de Noël", start_date: day(20), start_time: "18:00", source: "cieux-et-bras-ouverts" },
    { title: "Concert annulé", start_date: day(15), status: "cancelled", source: "cieuxouverts.bzh" },
    { title: "Lancement École du Disciple", start_date: day(30), start_time: "19:00", source: null },
  ];
}

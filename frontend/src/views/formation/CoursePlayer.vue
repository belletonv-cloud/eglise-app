<template>
  <div class="max-w-6xl mx-auto">
    <router-link to="/formation" class="text-sm text-blue-700 dark:text-blue-400 hover:underline">← {{ $t("formation.back_my") }}</router-link>

    <p v-if="loading" class="mt-4 text-gray-500 dark:text-gray-400">{{ $t("formation.loading") }}</p>
    <p v-else-if="error" role="alert" class="mt-4 text-red-700 dark:text-red-400">{{ error }}</p>
    <template v-else-if="course">
      <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100 mt-2">{{ course.title }}</h1>
      <p v-if="course.description" class="text-gray-600 dark:text-gray-300 mt-1 whitespace-pre-line">{{ course.description }}</p>
      <ProgressBar class="my-4 max-w-md" :done="doneCount" :total="course.lessons.length" />
      <p v-if="finished" role="status" class="mb-4 font-medium text-green-700 dark:text-green-400">🎉 {{ $t("formation.finished") }}
        <router-link :to="`/formation/${id}/attestation`" class="ml-2 underline">{{ $t("formation.certificate_open") }}</router-link>
      </p>

      <p v-if="!lesson" class="text-gray-600 dark:text-gray-300">{{ $t("formation.no_lessons") }}</p>
      <div v-else class="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <nav :aria-label="$t('formation.lessons')">
          <ol class="space-y-1">
            <li v-for="(l, i) in course.lessons" :key="l.id">
              <button
                type="button"
                class="w-full flex items-start gap-3 px-3 py-2 rounded-lg text-left cursor-pointer"
                :class="l.id === lesson.id
                  ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 font-medium'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'"
                :aria-current="l.id === lesson.id ? 'step' : undefined"
                @click="select(l.id)"
              >
                <span aria-hidden="true">{{ l.completed_at ? "✅" : "⚪" }}</span>
                <span>{{ i + 1 }}. {{ l.title }}<span v-if="l.completed_at" class="sr-only"> ({{ $t("formation.done") }})</span></span>
              </button>
            </li>
          </ol>
        </nav>

        <article ref="article" class="space-y-6 p-5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 min-w-0 scroll-mt-20">
          <h2 class="text-xl font-semibold text-gray-800 dark:text-gray-100">{{ lesson.title }}</h2>
          <LessonVideo v-if="lesson.video_url" :key="`v${lesson.id}`" :url="lesson.video_url" :title="lesson.title" />
          <p v-if="lesson.content" class="text-gray-700 dark:text-gray-200 whitespace-pre-line break-words">{{ lesson.content }}</p>
          <LessonQuiz
            v-if="lesson.quiz.length"
            :key="`q${lesson.id}`"
            :lesson-id="lesson.id"
            :questions="lesson.quiz"
            :pass-score="lesson.pass_score"
            :best-score="lesson.best_score"
            :completed="!!lesson.completed_at"
            @graded="onGraded"
          />

          <div class="flex flex-wrap items-center gap-3">
            <button v-if="!lesson.quiz.length && !lesson.completed_at" type="button" :disabled="saving" :class="primary" @click="complete">
              {{ $t("formation.mark_done") }}
            </button>
            <span v-else-if="lesson.completed_at" class="text-green-700 dark:text-green-400 font-medium">✓ {{ $t("formation.done") }}</span>
            <button v-if="nextLesson" type="button" :class="lesson.completed_at ? primary : secondary" @click="select(nextLesson.id)">
              {{ $t("formation.next") }} →
            </button>
          </div>

          <LessonThread :key="`m${lesson.id}`" :lesson-id="lesson.id" />
        </article>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import LessonQuiz from "../../components/formation/LessonQuiz.vue";
import LessonThread from "../../components/formation/LessonThread.vue";
import LessonVideo from "../../components/formation/LessonVideo.vue";
import ProgressBar from "../../components/formation/ProgressBar.vue";
import { showToast } from "../../stores/toast";
import { errorText, formationFetch } from "../../utils/formation";

interface PlayerLesson {
  id: number;
  title: string;
  video_url: string | null;
  content: string | null;
  pass_score: number;
  quiz: { question: string; choices: string[] }[];
  best_score: number | null;
  completed_at: string | null;
}
interface PlayerCourse {
  title: string;
  description: string | null;
  lessons: PlayerLesson[];
}

const primary = "px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50 cursor-pointer";
const secondary = "px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer";

const props = defineProps<{ id: string }>();
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const course = ref<PlayerCourse | null>(null);
const article = ref<HTMLElement | null>(null);
const loading = ref(true);
const saving = ref(false);
const error = ref("");

// La leçon affichée vient de l'adresse (?lecon=12) : le bouton retour et le
// rechargement la conservent. Par défaut, la première leçon non terminée.
const lesson = computed(() => {
  const lessons = course.value?.lessons ?? [];
  return lessons.find((l) => String(l.id) === route.query.lecon) ?? lessons[0] ?? null;
});
const nextLesson = computed(() => {
  const lessons = course.value?.lessons ?? [];
  return lessons[lessons.findIndex((l) => l.id === lesson.value?.id) + 1] ?? null;
});
const doneCount = computed(() => course.value?.lessons.filter((l) => l.completed_at).length ?? 0);
const finished = computed(() => doneCount.value > 0 && doneCount.value === course.value?.lessons.length);

async function select(id: number) {
  await router.push({ query: { ...route.query, lecon: String(id) } });
  await nextTick();
  article.value?.scrollIntoView({ block: "start" });
}

function markCompleted(l: PlayerLesson) {
  l.completed_at ??= new Date().toISOString();
}

async function complete() {
  const current = lesson.value;
  if (!current) return;
  saving.value = true;
  try {
    await formationFetch("POST", `/member/lessons/${current.id}/complete`);
    markCompleted(current);
  } catch (e) {
    showToast(errorText(e, t), "error");
  } finally {
    saving.value = false;
  }
}

function onGraded(result: { score: number; passed: boolean }) {
  const current = lesson.value;
  if (!current) return;
  current.best_score = Math.max(current.best_score ?? 0, result.score);
  if (result.passed) markCompleted(current);
}

onMounted(async () => {
  try {
    const data = await formationFetch<PlayerCourse>("GET", `/member/courses/${props.id}`);
    const known = data.lessons.some((l) => String(l.id) === route.query.lecon);
    const todo = data.lessons.find((l) => !l.completed_at);
    if (!known && todo) await router.replace({ query: { ...route.query, lecon: String(todo.id) } });
    course.value = data;
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <form class="space-y-5" @submit.prevent="submit">
    <div>
      <h3 class="text-lg font-semibold text-gray-800 dark:text-gray-100">{{ $t("formation.quiz") }}</h3>
      <p class="text-sm text-gray-600 dark:text-gray-300">
        {{ bestScore !== null && completed && !result
          ? $t("formation.quiz_already", { score: bestScore })
          : $t("formation.quiz_hint", { pass: passScore }) }}
      </p>
    </div>

    <fieldset v-for="(q, i) in questions" :key="i" class="space-y-2">
      <legend class="font-medium text-gray-800 dark:text-gray-100 mb-1">{{ i + 1 }}. {{ q.question }}</legend>
      <label
        v-for="(choice, j) in q.choices"
        :key="j"
        class="flex items-start gap-3 p-3 rounded-lg border cursor-pointer text-gray-800 dark:text-gray-200"
        :class="choiceClass(i, j)"
      >
        <input v-model="answers[i]" type="radio" :name="`q${i}`" :value="j" class="mt-1" @change="clearMark(i)" />
        <span>{{ choice }}</span>
        <span v-if="answers[i] === j && marks[i] !== undefined" class="ml-auto text-sm font-medium">
          {{ $t(marks[i] ? "formation.correct" : "formation.wrong") }}
        </span>
      </label>
      <p v-if="result?.passed && result.results[i]?.explanation" class="text-sm text-gray-600 dark:text-gray-300">
        {{ result.results[i].explanation }}
      </p>
    </fieldset>

    <p v-if="error" role="alert" class="text-red-700 dark:text-red-400">{{ error }}</p>
    <p
      v-if="result"
      role="status"
      class="font-medium"
      :class="result.passed ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'"
    >
      {{ result.passed
        ? $t("formation.quiz_passed", { score: result.score })
        : $t("formation.quiz_failed", { score: result.score, pass: passScore }) }}
    </p>
    <button
      v-if="!result?.passed"
      type="submit"
      :disabled="sending || answers.some((a) => a === null)"
      class="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
    >
      {{ $t("formation.quiz_submit") }}
    </button>
  </form>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { errorText, formationFetch } from "../../utils/formation";

interface QuizResult {
  score: number;
  passed: boolean;
  results: { ok: boolean; answer?: number; explanation?: string }[];
}

const props = defineProps<{
  lessonId: number;
  questions: { question: string; choices: string[] }[];
  passScore: number;
  bestScore: number | null;
  completed: boolean;
}>();
const emit = defineEmits<{ graded: [result: { score: number; passed: boolean }] }>();

const { t } = useI18n();
const answers = ref<(number | null)[]>(props.questions.map(() => null));
// Correction affichée par question ; effacée dès que la réponse change.
const marks = ref<(boolean | undefined)[]>([]);
const result = ref<QuizResult | null>(null);
const sending = ref(false);
const error = ref("");

function clearMark(i: number) {
  marks.value[i] = undefined;
}

function choiceClass(i: number, j: number) {
  if (answers.value[i] !== j) return "border-gray-200 dark:border-gray-700";
  if (marks.value[i] === true) return "border-green-600 bg-green-50 dark:bg-green-900/20";
  if (marks.value[i] === false) return "border-red-600 bg-red-50 dark:bg-red-900/20";
  return "border-blue-600 bg-blue-50 dark:bg-blue-900/20";
}

async function submit() {
  sending.value = true;
  error.value = "";
  try {
    const res = await formationFetch<QuizResult>("POST", `/member/lessons/${props.lessonId}/quiz`, {
      answers: answers.value,
    });
    result.value = res;
    marks.value = res.results.map((r) => r.ok);
    emit("graded", res);
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    sending.value = false;
  }
}
</script>

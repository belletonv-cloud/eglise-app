<template>
  <form class="space-y-4" @submit.prevent="save">
    <div>
      <label :for="`${uid}-title`" :class="ui.label">{{ $t("formation.title") }}</label>
      <input :id="`${uid}-title`" v-model.trim="form.title" required maxlength="200" :class="ui.input" />
    </div>
    <div>
      <label :for="`${uid}-video`" :class="ui.label">{{ $t("formation.video_url") }}</label>
      <input :id="`${uid}-video`" v-model.trim="form.video_url" type="url" maxlength="2000" placeholder="https://…" :class="ui.input" :aria-describedby="`${uid}-hint`" />
      <p :id="`${uid}-hint`" class="text-xs mt-1 text-gray-500 dark:text-gray-400">
        {{ $t(videoSource(form.video_url)?.kind === "link" ? "formation.video_link_only" : "formation.video_hint") }}
      </p>
    </div>
    <div>
      <label :for="`${uid}-content`" :class="ui.label">{{ $t("formation.content") }}</label>
      <textarea :id="`${uid}-content`" v-model="form.content" rows="6" maxlength="50000" :class="ui.input" />
    </div>

    <section class="space-y-4">
      <div>
        <h4 class="font-semibold text-gray-800 dark:text-gray-100">{{ $t("formation.quiz") }}</h4>
        <p v-if="form.quiz.length" class="text-xs text-gray-500 dark:text-gray-400">{{ $t("formation.choices_hint") }}</p>
      </div>
      <fieldset v-for="(q, i) in form.quiz" :key="q.key" class="p-4 rounded-lg border border-gray-200 dark:border-gray-700 space-y-3">
        <legend class="px-1 text-sm font-medium text-gray-700 dark:text-gray-300">{{ $t("formation.question", { n: i + 1 }) }}</legend>
        <input v-model.trim="q.question" required maxlength="500" :aria-label="$t('formation.question', { n: i + 1 })" :class="ui.input" />
        <div v-for="(_, j) in q.choices" :key="j" class="flex items-center gap-2">
          <input v-model="q.answer" type="radio" :name="`${uid}-${q.key}`" :value="j" :aria-label="$t('formation.choices_hint')" />
          <input v-model.trim="q.choices[j]" required maxlength="300" :placeholder="$t('formation.choice', { n: j + 1 })" :aria-label="$t('formation.choice', { n: j + 1 })" :class="ui.input" />
          <button v-if="q.choices.length > 2" type="button" :class="ui.danger" :aria-label="$t('formation.remove_choice')" @click="removeChoice(q, j)">✕</button>
        </div>
        <button v-if="q.choices.length < 6" type="button" :class="ui.link" @click="q.choices.push('')">+ {{ $t("formation.add_choice") }}</button>
        <input v-model.trim="q.explanation" maxlength="1000" :placeholder="$t('formation.explanation')" :aria-label="$t('formation.explanation')" :class="ui.input" />
        <button type="button" :class="ui.danger" @click="form.quiz.splice(i, 1)">{{ $t("formation.remove_question") }}</button>
      </fieldset>
      <button type="button" :class="ui.secondary" @click="form.quiz.push(newQuestion())">+ {{ $t("formation.add_question") }}</button>
      <div v-if="form.quiz.length" class="max-w-48">
        <label :for="`${uid}-pass`" :class="ui.label">{{ $t("formation.pass_score") }}</label>
        <input :id="`${uid}-pass`" v-model.number="form.pass_score" type="number" min="1" max="100" step="1" required :class="ui.input" />
      </div>
    </section>

    <p v-if="error" role="alert" class="text-red-700 dark:text-red-400">{{ error }}</p>
    <div class="flex gap-3">
      <button type="submit" :class="ui.primary" :disabled="saving">{{ $t("formation.save") }}</button>
      <button type="button" :class="ui.secondary" @click="emit('cancel')">{{ $t("formation.cancel") }}</button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { reactive, ref, useId } from "vue";
import { useI18n } from "vue-i18n";
import { errorText, formationFetch, videoSource, type Lesson, type QuizQuestion } from "../../utils/formation";
import { ui } from "./ui";

type DraftQuestion = QuizQuestion & { key: number };

// Sans `lesson`, le formulaire crée une nouvelle leçon.
const props = defineProps<{ courseId: number; lesson?: Lesson }>();
const emit = defineEmits<{ saved: []; cancel: [] }>();

const { t } = useI18n();
const uid = useId();
let nextKey = 0;
const newQuestion = (): DraftQuestion => ({ key: nextKey++, question: "", choices: ["", ""], answer: 0, explanation: "" });

const form = reactive({
  title: props.lesson?.title ?? "",
  video_url: props.lesson?.video_url ?? "",
  content: props.lesson?.content ?? "",
  pass_score: props.lesson?.pass_score ?? 70,
  quiz: (props.lesson?.quiz ?? []).map((q): DraftQuestion => ({ ...q, choices: [...q.choices], key: nextKey++ })),
});
const saving = ref(false);
const error = ref("");

// Retirer une réponse décale les suivantes : la bonne réponse doit suivre.
function removeChoice(q: DraftQuestion, j: number) {
  q.choices.splice(j, 1);
  if (q.answer > j) q.answer--;
  else if (q.answer === j) q.answer = 0;
}

async function save() {
  saving.value = true;
  error.value = "";
  const body = { ...form, quiz: form.quiz.map(({ key: _key, ...q }) => q) };
  try {
    if (props.lesson) await formationFetch("PUT", `/course-lessons/${props.lesson.id}`, body);
    else await formationFetch("POST", `/courses/${props.courseId}/lessons`, body);
    emit("saved");
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="max-w-4xl mx-auto">
    <router-link :to="`/formation/${id}`" class="print:hidden text-sm text-blue-700 dark:text-blue-400 hover:underline">← {{ $t("formation.back_course") }}</router-link>

    <p v-if="loading" class="mt-4 text-gray-500 dark:text-gray-400">{{ $t("formation.loading") }}</p>
    <p v-else-if="error" role="alert" class="mt-4 text-red-700 dark:text-red-400">{{ error }}</p>
    <p v-else-if="!finishedOn" class="mt-4 text-gray-600 dark:text-gray-300">{{ $t("formation.certificate_not_yet") }}</p>
    <template v-else-if="course">
      <!-- Feuille : toujours claire, comme le papier. -->
      <article class="certificate mt-4 px-6 py-14 sm:px-14 text-center bg-white text-gray-900 border-4 border-double border-blue-800 rounded-lg">
        <p class="text-sm font-medium text-blue-800">Église Cieux Ouverts</p>
        <h1 class="mt-6 text-3xl font-bold">{{ $t("formation.certificate") }}</h1>
        <p class="mt-10">{{ $t("formation.certificate_given") }}</p>
        <p class="mt-2 text-2xl font-semibold break-words">{{ course.learner }}</p>
        <p class="mt-6">{{ $t("formation.certificate_for") }}</p>
        <p class="mt-2 text-xl font-semibold break-words">{{ course.title }}</p>
        <p class="mt-10 text-sm">{{ $t("formation.certificate_date", { date: finishedOn }) }} · {{ $t("formation.lessons_count", course.lessons.length) }}</p>
        <p class="mt-16 text-sm">{{ $t("formation.certificate_signature") }}</p>
        <p class="mt-12 mx-auto w-56 border-t border-gray-400"></p>
      </article>
      <button type="button" class="print:hidden mt-4" :class="ui.primary" @click="print">{{ $t("formation.print") }}</button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { ui } from "../../components/formation/ui";
import { errorText, formationFetch, parseUtc } from "../../utils/formation";

const props = defineProps<{ id: string }>();
const { t, locale } = useI18n();
const course = ref<{ title: string; learner: string; lessons: { completed_at: string | null }[] }>();
const loading = ref(true);
const error = ref("");

// Date de la dernière leçon validée, ou "" tant que le cours n'est pas terminé.
const finishedOn = computed(() => {
  const dates = course.value?.lessons.map((l) => l.completed_at) ?? [];
  if (!dates.length || dates.some((d) => !d)) return "";
  return parseUtc(dates.sort().at(-1)!).toLocaleDateString(locale.value, { day: "numeric", month: "long", year: "numeric" });
});

const print = () => window.print();

onMounted(async () => {
  try {
    course.value = await formationFetch("GET", `/member/courses/${props.id}`);
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    loading.value = false;
  }
});
</script>

<style>
/* Seule l'attestation s'imprime, sans le menu ni l'en-tête de l'app. */
@media print {
  body:has(.certificate) * {
    visibility: hidden;
  }
  body .certificate,
  body .certificate * {
    visibility: visible;
  }
  .certificate {
    position: fixed;
    inset: 1cm;
    margin: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
}
</style>

<template>
  <div class="max-w-4xl mx-auto">
    <router-link to="/formation/gestion" class="text-sm text-blue-700 dark:text-blue-400 hover:underline">← {{ $t("formation.back_manage") }}</router-link>
    <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100 mt-2 mb-6">{{ $t("formation.overview_title") }}</h1>

    <p v-if="loading" class="text-gray-500 dark:text-gray-400">{{ $t("formation.loading") }}</p>
    <p v-else-if="error" role="alert" class="text-red-700 dark:text-red-400">{{ error }}</p>
    <p v-else-if="!people.length" class="text-gray-600 dark:text-gray-300">{{ $t("formation.overview_empty") }}</p>
    <template v-else>
      <div class="flex flex-wrap gap-2 mb-4">
        <button
          v-for="f in filters"
          :key="f.key"
          type="button"
          :aria-pressed="filter === f.key"
          class="px-3 py-1.5 rounded-full border text-sm cursor-pointer"
          :class="filter === f.key
            ? 'bg-blue-600 border-blue-600 text-white'
            : 'bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200'"
          @click="filter = f.key"
        >{{ f.label }} ({{ f.count }})</button>
      </div>
      <input v-model="search" type="search" :placeholder="$t('formation.search_member')" :aria-label="$t('formation.search_member')" :class="ui.input" class="mb-4 sm:max-w-72" />

      <p v-if="!visible.length" class="text-gray-600 dark:text-gray-300">{{ $t("formation.no_match") }}</p>
      <ul class="space-y-3">
        <li v-for="p in visible" :key="p.id" :class="ui.card">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-semibold text-gray-800 dark:text-gray-100">{{ p.name }}</h2>
            <template v-if="p.status === 'inactive'">
              <a v-if="p.email" :href="reminder(p)" :class="ui.secondary">{{ $t("formation.remind") }}</a>
              <span v-else class="text-xs text-gray-500 dark:text-gray-400">{{ $t("formation.no_email") }}</span>
            </template>
          </div>
          <ul class="mt-3 space-y-3">
            <li v-for="c in p.courses" :key="c.course_id" class="grid gap-x-4 gap-y-1 sm:grid-cols-[1fr_14rem] items-center">
              <div class="flex flex-wrap items-center gap-2 min-w-0">
                <router-link :to="`/formation/gestion/${c.course_id}?onglet=apprenants`" :class="ui.link">{{ c.course_title }}</router-link>
                <span class="px-2 py-0.5 rounded-full text-xs font-medium" :class="badge[c.status]">{{ $t(`formation.status_${c.status}`) }}</span>
              </div>
              <ProgressBar :done="c.done_count" :total="c.lesson_count" />
              <p class="text-xs text-gray-500 dark:text-gray-400">
                {{ $t("formation.last_seen", { date: c.last_seen_at ? date(c.last_seen_at) : $t("formation.never") }) }}
              </p>
            </li>
          </ul>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import ProgressBar from "../../components/formation/ProgressBar.vue";
import { ui } from "../../components/formation/ui";
import { errorText, formationFetch, groupLearners, LEARNER_STATUSES, mailto, parseUtc, type LearnerStatus } from "../../utils/formation";

const badge: Record<LearnerStatus, string> = {
  inactive: "bg-amber-100 text-amber-900",
  not_started: "bg-gray-200 text-gray-700",
  in_progress: "bg-blue-100 text-blue-800",
  finished: "bg-green-100 text-green-800",
};

const { t, locale } = useI18n();
const people = ref<ReturnType<typeof groupLearners>>([]);
const loading = ref(true);
const error = ref("");
const search = ref("");
const filter = ref<LearnerStatus | "all">("all");

const filters = computed(() => [
  { key: "all" as const, label: t("formation.filter_all"), count: people.value.length },
  ...LEARNER_STATUSES.map((key) => ({
    key,
    label: t(`formation.status_${key}`),
    count: people.value.filter((p) => p.status === key).length,
  })),
]);

// « Élie » se trouve aussi en tapant « elie ».
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const visible = computed(() =>
  people.value.filter(
    (p) => (filter.value === "all" || p.status === filter.value) && plain(p.name).includes(plain(search.value.trim())),
  ),
);

const date = (value: string) =>
  parseUtc(value).toLocaleDateString(locale.value, { day: "numeric", month: "short", year: "numeric" });

function reminder(p: (typeof people.value)[number]) {
  const course = p.courses.find((c) => c.status === "inactive")!;
  const started = course.done_count > 0 ? "started" : "not_started";
  return mailto(
    p.email!,
    t("formation.remind_subject", { course: course.course_title }),
    t(`formation.remind_body_${started}`, {
      name: p.first_name,
      course: course.course_title,
      done: course.done_count,
      total: course.lesson_count,
      link: `${window.location.origin}/formation/${course.course_id}`,
    }),
  );
}

onMounted(async () => {
  try {
    people.value = groupLearners((await formationFetch("GET", "/course-learners")).data);
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    loading.value = false;
  }
});
</script>

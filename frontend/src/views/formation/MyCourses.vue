<template>
  <div class="max-w-4xl mx-auto">
    <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-6">{{ $t("formation.my_title") }}</h1>

    <p v-if="loading" class="text-gray-500 dark:text-gray-400">{{ $t("formation.loading") }}</p>
    <p v-else-if="error" role="alert" class="text-red-700 dark:text-red-400">{{ error }}</p>
    <template v-else>
      <p v-if="!mine.length" class="text-gray-600 dark:text-gray-300">{{ $t("formation.my_empty") }}</p>
      <ul class="grid gap-4 md:grid-cols-2">
        <li v-for="c in mine" :key="c.id" :class="card">
          <h2 class="font-semibold text-gray-800 dark:text-gray-100">{{ c.title }}</h2>
          <p v-if="c.description" class="text-sm text-gray-600 dark:text-gray-300 line-clamp-3 whitespace-pre-line">{{ c.description }}</p>
          <ProgressBar class="mt-auto" :done="c.done_count" :total="c.lesson_count" />
          <router-link :to="`/formation/${c.id}`" :class="button">
            {{ $t(c.lesson_count && c.done_count >= c.lesson_count ? "formation.review" : c.done_count ? "formation.resume" : "formation.start") }}
          </router-link>
        </li>
      </ul>

      <template v-if="open.length">
        <h2 class="text-lg font-semibold text-gray-800 dark:text-gray-100 mt-8 mb-4">{{ $t("formation.available") }}</h2>
        <ul class="grid gap-4 md:grid-cols-2">
          <li v-for="c in open" :key="c.id" :class="card">
            <h3 class="font-semibold text-gray-800 dark:text-gray-100">{{ c.title }}</h3>
            <p v-if="c.description" class="text-sm text-gray-600 dark:text-gray-300 line-clamp-3 whitespace-pre-line">{{ c.description }}</p>
            <p class="text-sm text-gray-500 dark:text-gray-400 mt-auto">{{ $t("formation.lessons_count", c.lesson_count) }}</p>
            <button type="button" :class="button" :disabled="enrolling" @click="enroll(c.id)">{{ $t("formation.enroll") }}</button>
          </li>
        </ul>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import ProgressBar from "../../components/formation/ProgressBar.vue";
import { showToast } from "../../stores/toast";
import { errorText, formationFetch } from "../../utils/formation";

interface MyCourse {
  id: number;
  title: string;
  description: string | null;
  enrolled: boolean;
  lesson_count: number;
  done_count: number;
}

const card = "flex flex-col gap-3 p-5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800";
const button = "self-start px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 cursor-pointer";

const { t } = useI18n();
const router = useRouter();
const courses = ref<MyCourse[]>([]);
const loading = ref(true);
const error = ref("");
const enrolling = ref(false);
const mine = computed(() => courses.value.filter((c) => c.enrolled));
const open = computed(() => courses.value.filter((c) => !c.enrolled));

async function enroll(id: number) {
  enrolling.value = true;
  try {
    await formationFetch("POST", `/member/courses/${id}/enroll`);
    await router.push(`/formation/${id}`);
  } catch (e) {
    showToast(errorText(e, t), "error");
  } finally {
    enrolling.value = false;
  }
}

onMounted(async () => {
  try {
    courses.value = (await formationFetch("GET", "/member/courses")).data;
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    loading.value = false;
  }
});
</script>

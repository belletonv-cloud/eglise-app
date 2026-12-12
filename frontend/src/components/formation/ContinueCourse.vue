<template>
  <div class="space-y-3">
    <NewReplies />
    <div v-if="course" :class="ui.card" class="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div class="flex-1 min-w-56">
        <p class="text-sm text-gray-600 dark:text-gray-300">{{ $t("formation.my_course") }}</p>
        <h2 class="font-semibold text-gray-800 dark:text-gray-100">{{ course.title }}</h2>
        <ProgressBar class="mt-2" :done="course.done_count" :total="course.lesson_count" />
      </div>
      <router-link :to="`/formation/${course.id}`" :class="ui.primary">
        {{ $t(course.done_count ? "formation.resume" : "formation.start") }}
      </router-link>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { courseToContinue, formationFetch, type MyCourse } from "../../utils/formation";
import NewReplies from "./NewReplies.vue";
import ProgressBar from "./ProgressBar.vue";
import { ui } from "./ui";

const course = ref<MyCourse>();

// Raccourci de l'accueil : sans cours en cours, ou en cas d'échec, rien ne s'affiche.
onMounted(async () => {
  try {
    course.value = courseToContinue((await formationFetch("GET", "/member/courses")).data ?? []);
  } catch (e) {
    console.warn("Cours en cours non chargé", e);
  }
});
</script>

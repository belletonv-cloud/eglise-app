<template>
  <ul v-if="replies.length" class="space-y-2">
    <li v-for="r in replies" :key="r.lesson_id">
      <router-link
        :to="`/formation/${r.course_id}?lecon=${r.lesson_id}`"
        class="block px-4 py-3 rounded-xl bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 text-sm text-green-900 dark:text-green-100 hover:underline"
      >{{ $t("formation.new_reply", { lesson: r.lesson_title }) }}</router-link>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { formationFetch } from "../../utils/formation";

const replies = ref<{ lesson_id: number; lesson_title: string; course_id: number }[]>([]);

// Simple rappel : un échec ici ne doit pas gêner la page qui l'affiche.
onMounted(async () => {
  try {
    replies.value = (await formationFetch("GET", "/member/course-replies")).data ?? [];
  } catch (e) {
    console.warn("Réponses non chargées", e);
  }
});
</script>

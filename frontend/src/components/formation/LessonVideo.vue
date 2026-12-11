<template>
  <div v-if="source?.kind === 'iframe'" class="aspect-video rounded-lg overflow-hidden bg-black">
    <iframe
      :src="source.src"
      :title="title"
      class="w-full h-full"
      allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowfullscreen
      referrerpolicy="strict-origin-when-cross-origin"
    />
  </div>
  <video v-else-if="source?.kind === 'file'" :src="source.src" controls playsinline class="w-full rounded-lg bg-black" />
  <a
    v-else-if="source"
    :href="source.src"
    target="_blank"
    rel="noopener noreferrer"
    class="inline-block px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
  >
    {{ $t("formation.open_video") }}
  </a>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { videoSource } from "../../utils/formation";

const props = defineProps<{ url: string | null; title: string }>();
const source = computed(() => videoSource(props.url));
</script>

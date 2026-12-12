<template>
  <div class="max-w-3xl mx-auto">
    <router-link to="/admin" class="text-sm text-blue-700 dark:text-blue-400 hover:underline">← {{ $t("menu.admin") }}</router-link>
    <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100 mt-2">{{ $t("adminPages.title") }}</h1>
    <p class="text-gray-600 dark:text-gray-300 mt-1">{{ $t("adminPages.intro") }}</p>

    <p v-if="!isAdmin" role="alert" class="mt-6 text-red-700 dark:text-red-400">{{ $t("adminPages.forbidden") }}</p>
    <p v-else-if="loading" class="mt-6 text-gray-500 dark:text-gray-400">{{ $t("formation.loading") }}</p>
    <form v-else class="mt-6 space-y-6" @submit.prevent="save">
      <section v-for="(pages, section) in PAGE_SECTIONS" :key="section" :class="ui.card">
        <h2 class="font-semibold text-gray-800 dark:text-gray-100 mb-3">{{ $t(`menu.section_${section}`) }}</h2>
        <ul class="divide-y divide-gray-100 dark:divide-gray-800">
          <li v-for="p in pages" :key="p.path" class="flex flex-wrap items-center justify-between gap-2 py-2">
            <label :for="`page-${p.path}`" class="text-gray-800 dark:text-gray-200">
              <span aria-hidden="true">{{ p.icon }}</span> {{ $t(p.label) }}
            </label>
            <select :id="`page-${p.path}`" v-model="choice[p.path]" :class="ui.input" class="sm:max-w-64">
              <option v-for="a in AUDIENCES" :key="a" :value="a">{{ $t(`adminPages.audience_${a}`) }}</option>
            </select>
          </li>
        </ul>
      </section>
      <p class="text-sm text-gray-600 dark:text-gray-300">{{ $t("adminPages.note") }}</p>
      <div class="flex flex-wrap gap-3">
        <button type="submit" :class="ui.primary" :disabled="saving || !changed">{{ $t("adminPages.save") }}</button>
        <button type="button" :class="ui.secondary" :disabled="saving" @click="showAll">{{ $t("adminPages.show_all") }}</button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { ui } from "../components/formation/ui";
import { isAdmin } from "../stores/member";
import { loadPageSettings, pageSettings } from "../stores/pages";
import { showToast } from "../stores/toast";
import { errorText, formationFetch } from "../utils/formation";
import { AUDIENCES, PAGE_SECTIONS, type Audience, type PageSettings } from "../utils/pages";

const { t } = useI18n();
const allPaths = Object.values(PAGE_SECTIONS).flat().map((p) => p.path);
const choice = reactive<Record<string, Audience>>({});
const saving = ref(false);

const fill = (settings: PageSettings) => {
  for (const path of allPaths) choice[path] = settings[path] ?? "all";
};
const loading = ref(true);

// Le réglage est relu à l'ouverture : il a pu changer depuis le chargement de l'app.
onMounted(async () => {
  await loadPageSettings();
  fill(pageSettings.value);
  loading.value = false;
});

const changed = computed(() => allPaths.some((p) => choice[p] !== (pageSettings.value[p] ?? "all")));

function showAll() {
  for (const path of allPaths) choice[path] = "all";
}

async function save() {
  saving.value = true;
  try {
    const { data } = await formationFetch("PUT", "/page-visibility", { pages: { ...choice } });
    pageSettings.value = data;
    showToast(t("adminPages.saved"));
  } catch (e) {
    showToast(errorText(e, t), "error");
  } finally {
    saving.value = false;
  }
}
</script>

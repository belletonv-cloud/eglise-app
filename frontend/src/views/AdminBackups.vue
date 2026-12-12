<template>
  <div class="max-w-3xl mx-auto">
    <router-link to="/admin" class="text-sm text-blue-700 dark:text-blue-400 hover:underline">← {{ $t("menu.admin") }}</router-link>
    <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100 mt-2">{{ $t("adminBackups.title") }}</h1>
    <p class="text-gray-600 dark:text-gray-300 mt-1">{{ $t("adminBackups.intro") }}</p>

    <p v-if="!isAdmin" role="alert" class="mt-6 text-red-700 dark:text-red-400">{{ $t("adminPages.forbidden") }}</p>
    <template v-else>
      <button type="button" class="mt-6" :class="ui.primary" :disabled="running" @click="backupNow">
        {{ $t(running ? "adminBackups.running" : "adminBackups.now") }}
      </button>

      <p v-if="loading" class="mt-6 text-gray-500 dark:text-gray-400">{{ $t("formation.loading") }}</p>
      <p v-else-if="error" role="alert" class="mt-6 text-red-700 dark:text-red-400">{{ error }}</p>
      <p v-else-if="!backups.length" class="mt-6 text-gray-600 dark:text-gray-300">{{ $t("adminBackups.empty") }}</p>
      <ul v-else class="mt-6 space-y-3">
        <li v-for="b in backups" :key="b.date" :class="ui.card" class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="font-semibold text-gray-800 dark:text-gray-100">{{ longDate(b.created_at) }}</p>
            <p class="text-sm text-gray-600 dark:text-gray-300">{{ $t("adminBackups.summary", { tables: Object.keys(b.tables).length, rows: rows(b), size: size(b.bytes) }) }}</p>
          </div>
          <button type="button" :class="ui.secondary" :disabled="downloading === b.date" @click="download(b.date)">{{ $t("adminBackups.download") }}</button>
        </li>
      </ul>
      <p class="mt-6 text-sm text-gray-600 dark:text-gray-300">{{ $t("adminBackups.note") }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { ui } from "../components/formation/ui";
import { isAdmin } from "../stores/member";
import { showToast } from "../stores/toast";
import { authenticatedFetch, getApiBase } from "../utils/api";
import { errorText, formationFetch } from "../utils/formation";

interface Backup { date: string; created_at: string; bytes: number; tables: Record<string, { rows: number }> }

const { t, locale } = useI18n();
const backups = ref<Backup[]>([]);
const loading = ref(true);
const error = ref("");
const running = ref(false);
const downloading = ref("");

const rows = (b: Backup) => Object.values(b.tables).reduce((n, x) => n + x.rows, 0).toLocaleString(locale.value);
const size = (bytes: number) => `${(bytes / 1_000_000).toLocaleString(locale.value, { maximumFractionDigits: 1 })} Mo`;
const longDate = (iso: string) =>
  new Date(iso).toLocaleString(locale.value, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

async function load() {
  try {
    backups.value = (await formationFetch("GET", "/admin/backups")).data;
    error.value = "";
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    loading.value = false;
  }
}

async function backupNow() {
  running.value = true;
  try {
    await formationFetch("POST", "/admin/backups", {});
    showToast(t("adminBackups.done"));
    await load();
  } catch (e) {
    showToast(errorText(e, t), "error");
  } finally {
    running.value = false;
  }
}

// Le fichier passe par la session de l'admin : un simple lien n'aurait pas le jeton.
async function download(date: string) {
  downloading.value = date;
  try {
    const res = await authenticatedFetch(`${getApiBase()}/api/admin/backups/${date}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: `eglise-sauvegarde-${date}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (e) {
    console.warn("Téléchargement échoué", e);
    showToast(t("formation.error"), "error");
  } finally {
    downloading.value = "";
  }
}

onMounted(load);
</script>

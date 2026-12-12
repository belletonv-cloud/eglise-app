<template>
  <div class="max-w-3xl mx-auto">
    <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100">{{ $t("siteGuide.title") }}</h1>
    <p class="text-gray-600 dark:text-gray-300 mt-1">{{ $t("siteGuide.intro") }}</p>

    <section :class="ui.card" class="mt-6" aria-labelledby="sg-account">
      <h2 id="sg-account" class="text-lg font-semibold text-gray-800 dark:text-gray-100">{{ $t("siteGuide.account_title") }}</h2>
      <p class="mt-2 text-gray-700 dark:text-gray-300">{{ $t("siteGuide.account_text") }}</p>
      <ul class="mt-2 list-disc pl-5 text-gray-700 dark:text-gray-300">
        <li v-for="r in ['editor', 'planning', 'admin']" :key="r">{{ $t(`siteGuide.role_${r}`) }}</li>
      </ul>
      <a :href="adminLink('/')" target="_blank" rel="noopener" class="inline-block mt-4" :class="ui.primary">{{ $t("siteGuide.open_admin") }} ↗</a>
    </section>

    <section :class="ui.card" class="mt-6" aria-labelledby="sg-edit">
      <h2 id="sg-edit" class="text-lg font-semibold text-gray-800 dark:text-gray-100">{{ $t("siteGuide.edit_title") }}</h2>
      <ol class="mt-2 list-decimal pl-5 space-y-1 text-gray-700 dark:text-gray-300">
        <li v-for="n in 4" :key="n">{{ $t(`siteGuide.edit_step${n}`) }}</li>
      </ol>
      <p class="mt-2 text-sm text-amber-800 dark:text-amber-300">{{ $t("siteGuide.escape") }}</p>
      <h3 class="mt-4 font-semibold text-gray-800 dark:text-gray-100">{{ $t("siteGuide.pages_title") }}</h3>
      <ul class="mt-2 flex flex-wrap gap-2">
        <li v-for="p in PAGES" :key="p.path">
          <a :href="adminLink(p.path)" target="_blank" rel="noopener" :class="ui.secondary">{{ $t(`siteGuide.page_${p.key}`) }} ↗</a>
        </li>
      </ul>
    </section>

    <section :class="ui.card" class="mt-6" aria-labelledby="sg-events">
      <h2 id="sg-events" class="text-lg font-semibold text-gray-800 dark:text-gray-100">{{ $t("siteGuide.events_title") }}</h2>
      <p class="mt-2 text-gray-700 dark:text-gray-300">{{ $t("siteGuide.events_text") }}</p>
      <div class="mt-4 flex flex-wrap gap-2">
        <router-link to="/events" :class="ui.secondary">{{ $t("siteGuide.events_app") }}</router-link>
        <a :href="adminLink('/agenda')" target="_blank" rel="noopener" :class="ui.secondary">{{ $t("siteGuide.events_site") }} ↗</a>
      </div>
    </section>

    <section :class="ui.card" class="mt-6" aria-labelledby="sg-tools">
      <h2 id="sg-tools" class="text-lg font-semibold text-gray-800 dark:text-gray-100">{{ $t("siteGuide.tools_title") }}</h2>
      <p class="mt-2 text-gray-700 dark:text-gray-300">{{ $t("siteGuide.tools_intro") }}</p>
      <dl class="mt-2 space-y-2">
        <div v-for="tool in TOOLS" :key="tool">
          <dt class="font-semibold text-gray-800 dark:text-gray-100">{{ $t(`siteGuide.tool_${tool}`) }}</dt>
          <dd class="text-gray-700 dark:text-gray-300">{{ $t(`siteGuide.tool_${tool}_desc`) }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ui } from "../components/formation/ui";
import { siteAdminLink as adminLink } from "../utils/site";

const PAGES = [
  { key: "home", path: "/" },
  { key: "agenda", path: "/agenda" },
  { key: "messages", path: "/messages" },
  { key: "photos", path: "/photos" },
  { key: "contact", path: "/contact" },
];
const TOOLS = ["events", "messages", "pages", "config", "versions", "admins", "requests", "tasks"];
</script>

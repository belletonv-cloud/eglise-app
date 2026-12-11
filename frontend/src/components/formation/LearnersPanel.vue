<template>
  <div class="space-y-6">
    <form :class="ui.card" class="space-y-4" @submit.prevent="add">
      <h2 class="text-lg font-semibold text-gray-800 dark:text-gray-100">{{ $t("formation.add_learners") }}</h2>
      <div class="flex flex-wrap gap-3">
        <select v-model="target" :aria-label="$t('formation.add_learners')" :class="ui.input" class="max-w-60">
          <option value="members">{{ $t("formation.target_members") }}</option>
          <option value="house_group">{{ $t("formation.target_house_group") }}</option>
          <option value="team">{{ $t("formation.target_team") }}</option>
          <option value="all">{{ $t("formation.target_all") }}</option>
        </select>
        <select v-if="target === 'house_group'" v-model="groupId" required :aria-label="$t('formation.target_house_group')" :class="ui.input" class="max-w-72">
          <option :value="null" disabled>{{ $t("formation.choose") }}</option>
          <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
        <select v-else-if="target === 'team'" v-model="teamId" required :aria-label="$t('formation.target_team')" :class="ui.input" class="max-w-72">
          <option :value="null" disabled>{{ $t("formation.choose") }}</option>
          <option v-for="g in teams" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
        <input v-else-if="target === 'members'" v-model="search" type="search" :placeholder="$t('formation.search_member')" :aria-label="$t('formation.search_member')" :class="ui.input" class="max-w-72" @input="onSearch" @keydown.enter.prevent />
      </div>
      <div v-if="target === 'members'" class="space-y-2">
        <ul v-if="selected.length" class="flex flex-wrap gap-2">
          <li v-for="m in selected" :key="m.id">
            <button type="button" class="px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-sm cursor-pointer" @click="toggle(m)">{{ name(m) }} ✕</button>
          </li>
        </ul>
        <ul class="max-h-56 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
          <li v-for="m in suggestions" :key="m.id">
            <button type="button" class="w-full text-left px-2 py-2 text-sm text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer" @click="toggle(m)">+ {{ name(m) }}</button>
          </li>
        </ul>
      </div>
      <p v-if="target === 'house_group' || target === 'team'" class="text-xs text-gray-500 dark:text-gray-400">{{ $t("formation.snapshot_hint") }}</p>
      <button type="submit" :class="ui.primary" :disabled="adding || (target === 'members' && !selected.length)">{{ $t("formation.submit_learners") }}</button>
    </form>

    <p v-if="loading" class="text-gray-500 dark:text-gray-400">{{ $t("formation.loading") }}</p>
    <p v-else-if="error" role="alert" class="text-red-700 dark:text-red-400">{{ error }}</p>
    <p v-else-if="!learners.length" class="text-gray-600 dark:text-gray-300">{{ $t("formation.learners_empty") }}</p>
    <div v-else :class="ui.card" class="overflow-x-auto">
      <table class="min-w-full text-sm text-gray-800 dark:text-gray-200">
        <thead class="text-left text-gray-500 dark:text-gray-400">
          <tr>
            <th class="py-2 pr-4 font-medium">{{ $t("formation.col_learner") }}</th>
            <th class="py-2 pr-4 font-medium">{{ $t("formation.col_progress") }}</th>
            <th class="py-2 pr-4 font-medium">{{ $t("formation.col_score") }}</th>
            <th class="py-2 pr-4 font-medium">{{ $t("formation.col_seen") }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <template v-for="{ learner: l, s } in rows" :key="l.member_id">
            <tr class="border-t border-gray-100 dark:border-gray-800">
              <td class="py-3 pr-4">
                <button type="button" class="font-medium text-left hover:underline cursor-pointer" :aria-expanded="openId === l.member_id" :title="$t('formation.details')" @click="openId = openId === l.member_id ? null : l.member_id">
                  <span aria-hidden="true">{{ openId === l.member_id ? "▾" : "▸" }}</span> {{ name(l) }}
                </button>
                <span v-if="s.inactive" class="ml-2 px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-900" :title="$t('formation.inactive_hint')">{{ $t("formation.inactive") }}</span>
              </td>
              <td class="py-3 pr-4 min-w-44"><ProgressBar :done="s.done" :total="lessons.length" /></td>
              <td class="py-3 pr-4 whitespace-nowrap">{{ s.score === null ? "—" : `${s.score} %` }}</td>
              <td class="py-3 pr-4 whitespace-nowrap">{{ l.last_seen_at ? date(l.last_seen_at) : $t("formation.never") }}</td>
              <td class="py-3 text-right"><button type="button" :class="ui.danger" @click="remove(l)">{{ $t("formation.remove") }}</button></td>
            </tr>
            <tr v-if="openId === l.member_id">
              <td colspan="5" class="pb-4 pl-5">
                <ul class="space-y-1">
                  <li v-for="(lesson, i) in lessons" :key="lesson.id">
                    {{ i + 1 }}. {{ lesson.title }} :
                    <span class="text-gray-600 dark:text-gray-300">{{ lessonStatus(l, lesson.id) }}</span>
                  </li>
                </ul>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { confirmDialog } from "../../stores/confirm";
import { showToast } from "../../stores/toast";
import { errorText, formationFetch, parseUtc, summarize, type Learner } from "../../utils/formation";
import ProgressBar from "./ProgressBar.vue";
import { ui } from "./ui";

interface Person { id: number; first_name: string; last_name: string }
interface Named { id: number; name: string }

const props = defineProps<{ courseId: number }>();
const { t, locale } = useI18n();

const lessons = ref<{ id: number; title: string }[]>([]);
const learners = ref<Learner[]>([]);
const loading = ref(true);
const error = ref("");
const openId = ref<number | null>(null);
const rows = computed(() => learners.value.map((learner) => ({ learner, s: summarize(learner, lessons.value.length) })));

const target = ref<"members" | "house_group" | "team" | "all">("members");
const groups = ref<Named[]>([]);
const teams = ref<Named[]>([]);
const groupId = ref<number | null>(null);
const teamId = ref<number | null>(null);
const search = ref("");
const found = ref<Person[]>([]);
const selected = ref<Person[]>([]);
const adding = ref(false);
const suggestions = computed(() => {
  const taken = new Set([...learners.value.map((l) => l.member_id), ...selected.value.map((m) => m.id)]);
  return found.value.filter((m) => !taken.has(m.id));
});

const name = (p: { first_name: string; last_name: string }) => `${p.first_name} ${p.last_name ?? ""}`.trim();
const date = (value: string) => parseUtc(value).toLocaleDateString(locale.value, { day: "numeric", month: "short", year: "numeric" });

function lessonStatus(l: Learner, lessonId: number) {
  const p = l.progress.find((x) => x.lesson_id === lessonId);
  if (!p) return t("formation.not_done");
  const score = p.best_score === null ? "" : `, ${p.best_score} % (${t("formation.attempts", p.attempts)})`;
  return (p.completed_at ? `${t("formation.done")}, ${date(p.completed_at)}` : t("formation.not_done")) + score;
}

async function load() {
  try {
    const data = await formationFetch("GET", `/courses/${props.courseId}/learners`);
    lessons.value = data.lessons;
    learners.value = data.learners;
    error.value = "";
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    loading.value = false;
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
let lastSearch = 0;
async function findMembers() {
  const id = ++lastSearch;
  try {
    const res = await formationFetch("GET", `/members?size=50&q=${encodeURIComponent(search.value.trim())}`);
    if (id === lastSearch) found.value = res.data ?? res;
  } catch (e) {
    showToast(errorText(e, t), "error");
  }
}
function onSearch() {
  clearTimeout(timer);
  timer = setTimeout(findMembers, 250);
}
onUnmounted(() => clearTimeout(timer));

function toggle(m: Person) {
  selected.value = selected.value.some((x) => x.id === m.id)
    ? selected.value.filter((x) => x.id !== m.id)
    : [...selected.value, m];
}

async function add() {
  adding.value = true;
  try {
    const { added } = await formationFetch("POST", `/courses/${props.courseId}/learners`, {
      target_type: target.value,
      ...(target.value === "members" && { member_ids: selected.value.map((m) => m.id) }),
      ...(target.value === "house_group" && { house_group_id: groupId.value }),
      ...(target.value === "team" && { team_id: teamId.value }),
    });
    showToast(t("formation.added", added));
    selected.value = [];
    await load();
  } catch (e) {
    showToast(errorText(e, t), "error");
  } finally {
    adding.value = false;
  }
}

async function remove(l: Learner) {
  if (!(await confirmDialog(t("formation.remove_confirm", { name: name(l) })))) return;
  try {
    await formationFetch("DELETE", `/courses/${props.courseId}/learners/${l.member_id}`);
    await load();
  } catch (e) {
    showToast(errorText(e, t), "error");
  }
}

onMounted(async () => {
  const list = async (path: string): Promise<Named[]> => {
    const res = await formationFetch("GET", path);
    return res?.data ?? res ?? [];
  };
  load();
  findMembers();
  try {
    [groups.value, teams.value] = await Promise.all([list("/house-groups"), list("/teams")]);
  } catch (e) {
    showToast(errorText(e, t), "error");
  }
});
</script>

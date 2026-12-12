<template>
  <div class="max-w-4xl mx-auto">
    <h1 class="text-2xl font-bold mb-6">{{ $t('resources.title') }}</h1>

    <!-- Formulaire de partage -->
    <form @submit.prevent="shareResource" class="space-y-4 bg-white dark:bg-gray-900 p-6 rounded-lg shadow border border-gray-200 dark:border-gray-800 mb-8">
      <h2 class="text-lg font-semibold text-gray-800 dark:text-gray-100">{{ $t('resources.share') }}</h2>

      <div>
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{ $t('resources.form_title') }}</label>
        <input v-model="form.title" type="text" required maxlength="200"
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100" />
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{ $t('resources.form_description') }}</label>
        <textarea v-model="form.description" rows="2" maxlength="2000"
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100"></textarea>
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{ $t('resources.form_url') }}</label>
        <input v-model="form.url" type="url" required maxlength="2000" placeholder="https://..."
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100" />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{ $t('resources.form_target') }}</label>
          <select v-model="form.target_type"
            class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100">
            <option value="all">{{ $t('resources.target_all') }}</option>
            <option value="team">{{ $t('resources.target_team') }}</option>
            <option value="house_group">{{ $t('resources.target_house_group') }}</option>
            <option value="members">{{ $t('resources.target_members') }}</option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{ $t('resources.form_expires') }}</label>
          <input v-model="form.expires_at" type="date"
            class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100" />
        </div>
      </div>

      <div v-if="form.target_type === 'team'">
        <select v-model="form.team_id" required
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100">
          <option :value="null">{{ $t('email.select') }}</option>
          <option v-for="t in teams" :key="t.id" :value="t.id">{{ t.name }}</option>
        </select>
      </div>

      <div v-else-if="form.target_type === 'house_group'">
        <select v-model="form.house_group_id" required
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100">
          <option :value="null">{{ $t('email.select') }}</option>
          <option v-for="g in houseGroups" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
      </div>

      <div v-else-if="form.target_type === 'members'" class="max-h-48 overflow-y-auto border rounded-lg p-3 dark:border-gray-600">
        <label v-for="m in members" :key="m.id" class="flex items-center gap-2 py-1 cursor-pointer text-sm text-gray-800 dark:text-gray-200">
          <input type="checkbox" :value="m.id" v-model="form.member_ids" class="rounded" />
          {{ m.first_name }} {{ m.last_name }}
        </label>
      </div>

      <p class="text-xs text-gray-500">{{ $t('resources.snapshot_hint') }}</p>

      <div class="flex items-center gap-4">
        <button type="submit" :disabled="loading"
          class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer">
          {{ loading ? $t('resources.sharing') : $t('resources.submit') }}
        </button>
        <span v-if="shareResult" class="text-sm" :class="shareResult.success ? 'text-green-700' : 'text-red-700'">
          {{ shareResult.msg }}
        </span>
      </div>
    </form>

    <!-- Liste des ressources avec stats -->
    <div class="bg-white dark:bg-gray-900 rounded-lg shadow overflow-hidden border border-gray-200 dark:border-gray-800">
      <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
        <thead class="bg-gray-50 dark:bg-gray-900">
          <tr>
            <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400">{{ $t('resources.form_title') }}</th>
            <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400">{{ $t('resources.consulted_by') }}</th>
            <th class="px-4 py-2"></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-200 dark:divide-gray-700">
          <template v-for="r in resources" :key="r.id">
            <tr class="hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer" @click="toggleDetail(r)">
              <td class="px-4 py-3">
                <p class="text-sm font-medium text-gray-900 dark:text-gray-100">{{ r.title }}</p>
                <p v-if="r.expires_at" class="text-xs text-gray-500">{{ $t('resources.expires') }} {{ r.expires_at }}</p>
              </td>
              <td class="px-4 py-3">
                <span :class="['px-2 py-1 text-xs rounded-full font-medium',
                  r.consulted_count === r.recipient_count ? 'bg-green-100 text-green-800'
                    : r.consulted_count > 0 ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-600']">
                  {{ r.consulted_count }}/{{ r.recipient_count }}
                </span>
              </td>
              <td class="px-4 py-3 text-right">
                <button @click.stop="deleteResource(r)" class="text-xs text-red-600 hover:underline cursor-pointer">✕</button>
              </td>
            </tr>
            <tr v-if="expandedId === r.id">
              <td colspan="3" class="px-6 py-3 bg-gray-50 dark:bg-gray-800">
                <p v-if="detailLoading" class="text-sm text-gray-500">{{ $t('loading') }}</p>
                <table v-else class="min-w-full text-sm">
                  <thead>
                    <tr class="text-xs text-gray-500">
                      <th class="text-left py-1">{{ $t('requests.form_member') }}</th>
                      <th class="text-left py-1">{{ $t('resources.first_access') }}</th>
                      <th class="text-left py-1">{{ $t('resources.last_access') }}</th>
                      <th class="text-left py-1">{{ $t('resources.access_count') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="rec in detail" :key="rec.member_id" class="text-gray-800 dark:text-gray-200">
                      <td class="py-1">{{ rec.first_name }} {{ rec.last_name }}</td>
                      <td class="py-1">{{ rec.first_accessed_at || $t('resources.never_consulted') }}</td>
                      <td class="py-1">{{ rec.last_accessed_at || '—' }}</td>
                      <td class="py-1">{{ rec.access_count }}</td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </template>
          <tr v-if="resources.length === 0">
            <td colspan="3" class="px-4 py-6 text-center text-gray-500">{{ $t('resources.empty') }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { api, rows } from '../utils/api'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const resources = ref<any[]>([])
const teams = ref<any[]>([])
const houseGroups = ref<any[]>([])
const members = ref<any[]>([])
const loading = ref(false)
const shareResult = ref<{ success: boolean; msg: string } | null>(null)
const expandedId = ref<number | null>(null)
const detail = ref<any[]>([])
const detailLoading = ref(false)

const emptyForm = () => ({
  title: '', description: '', url: '', expires_at: '',
  target_type: 'all', team_id: null as number | null,
  house_group_id: null as number | null, member_ids: [] as number[],
})
const form = ref(emptyForm())

async function loadData() {
  try {
    const [res, tms, grps, mbrs] = await Promise.all([
      api.getResources(),
      api.getTeams({ size: 100 }),
      api.getHouseGroups(),
      api.getMembers({ size: 500 }),
    ])
    resources.value = res?.data || res || []
    teams.value = rows(tms)
    houseGroups.value = rows(grps)
    members.value = mbrs?.data || mbrs || []
  } catch (e) { console.warn('ResourcesList: load failed', e) }
}

async function shareResource() {
  loading.value = true
  shareResult.value = null
  try {
    const payload: any = {
      title: form.value.title,
      description: form.value.description || undefined,
      url: form.value.url,
      expires_at: form.value.expires_at || undefined,
      target_type: form.value.target_type,
    }
    if (form.value.target_type === 'team') payload.team_id = form.value.team_id
    if (form.value.target_type === 'house_group') payload.house_group_id = form.value.house_group_id
    if (form.value.target_type === 'members') payload.member_ids = form.value.member_ids
    const res = await api.createResource(payload)
    if (res?.id) {
      shareResult.value = { success: true, msg: t('resources.shared', { count: res.recipient_count }) }
      form.value = emptyForm()
      await loadData()
    } else {
      shareResult.value = { success: false, msg: res?.error || t('email.fail') }
    }
  } catch (e: any) {
    shareResult.value = { success: false, msg: e.message }
  } finally {
    loading.value = false
  }
}

async function toggleDetail(r: any) {
  if (expandedId.value === r.id) { expandedId.value = null; return }
  expandedId.value = r.id
  detailLoading.value = true
  try {
    const res = await api.getResource(r.id)
    detail.value = res?.recipients || []
  } catch (e) { detail.value = [] } finally { detailLoading.value = false }
}

async function deleteResource(r: any) {
  if (!confirm(t('resources.delete_confirm'))) return
  await api.deleteResource(r.id)
  await loadData()
}

onMounted(loadData)
</script>

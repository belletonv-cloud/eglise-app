<template>
  <div class="max-w-2xl mx-auto">
    <h1 class="text-2xl font-bold mb-6">{{$t('email.title')}}
      <router-link to="/email-templates" class="text-sm font-normal text-blue-600 hover:underline ml-4">{{$t('email.manage_templates')}}</router-link>
    </h1>

    <form @submit.prevent="sendEmail" class="space-y-4 bg-white dark:bg-gray-900 p-6 rounded-lg shadow border border-gray-200 dark:border-gray-800">
      <div>
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{$t('email.recipient_type')}}</label>
        <select v-model="recipientType" @change="onRecipientTypeChange"
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100">
          <option value="single">{{$t('email.recipient_single')}}</option>
          <option value="team">{{$t('email.recipient_team')}}</option>
          <option value="plan">{{$t('email.recipient_plan')}}</option>
          <option value="house_group">{{$t('email.recipient_house_group')}}</option>
          <option value="members">{{$t('email.recipient_members')}}</option>
        </select>
      </div>

      <div v-if="recipientType === 'single'">
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{$t('email.recipient_email')}}</label>
        <input v-model="form.recipient_email" type="email" required
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100"
          placeholder="contact@exemple.com" />
      </div>

      <div v-else-if="recipientType === 'team'">
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{$t('email.team')}}</label>
        <select v-model="bulkTeamId" required
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100">
          <option :value="null">{{$t('email.select')}}</option>
          <option v-for="t in teams" :key="t.id" :value="t.id">{{ t.name }} ({{ t.member_count || '?' }} membres)</option>
        </select>
      </div>

      <div v-else-if="recipientType === 'plan'">
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{$t('email.plan')}}</label>
        <select v-model="bulkPlanId" required
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100">
          <option :value="null">{{$t('email.select')}}</option>
          <option v-for="p in plans" :key="p.id" :value="p.id">{{ p.date }} - {{ p.service_type_name || $t('email.plan') }}</option>
        </select>
      </div>

      <div v-else-if="recipientType === 'house_group'">
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{$t('email.house_group')}}</label>
        <select v-model="bulkGroupId" required
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100">
          <option :value="null">{{$t('email.select')}}</option>
          <option v-for="g in houseGroups" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
      </div>

      <div v-else-if="recipientType === 'members'">
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          {{$t('email.members')}} <span class="text-gray-400">({{ selectedMemberIds.length }})</span>
        </label>
        <div class="mb-2">
          <UiSearchInput v-model="memberSearch" :placeholder="$t('members.search_placeholder')" />
        </div>
        <div class="max-h-56 overflow-y-auto border rounded-lg p-2 dark:border-gray-600 space-y-1">
          <label v-for="m in filteredMembers" :key="m.id"
            class="flex items-center gap-2 py-0.5 text-sm text-gray-800 dark:text-gray-200 cursor-pointer">
            <input type="checkbox" :value="m.id" v-model="selectedMemberIds" class="rounded" />
            {{ m.first_name }} {{ m.last_name }}
            <span v-if="!m.email" class="text-xs text-amber-600">({{$t('email.no_email')}})</span>
          </label>
          <p v-if="filteredMembers.length === 0" class="text-sm text-gray-400 py-2 text-center">{{$t('members.no_members')}}</p>
        </div>
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{$t('email.subject')}}</label>
        <input v-model="form.subject" type="text" required
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100"
          :placeholder="$t('email.subject_placeholder')" />
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{$t('email.body')}}</label>
        <textarea v-model="form.body" required rows="8"
          class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 font-mono text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100"
          :placeholder="$t('email.body_placeholder')"></textarea>
        <p class="text-xs text-gray-500 mt-1">{{$t('email.html_hint')}}</p>
      </div>

      <div class="flex items-center gap-4">
        <UiButton type="submit" :loading="loading">
          {{ recipientType === 'single' ? $t('email.send_one') : $t('email.send_bulk') }}
        </UiButton>
        <UiButton type="button" variant="ghost" @click="resetForm">
          {{$t('email.reset')}}
        </UiButton>
      </div>

      <div v-if="result" :class="['p-4 rounded-lg', result.success ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800']">
        <p class="font-medium">{{ result.success ? result.msg : $t('email.errors') }}</p>
        <p v-if="result.error" class="text-sm mt-1">{{ result.error }}</p>
        <ul v-if="result.errors?.length" class="text-sm mt-2">
          <li v-for="e in result.errors" :key="e">{{ e }}</li>
        </ul>
      </div>
    </form>

    <div class="mt-8">
      <h2 class="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-100">{{$t('email.logs_title')}}</h2>
      <div class="bg-white dark:bg-gray-900 rounded-lg shadow overflow-hidden border border-gray-200 dark:border-gray-800">
        <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead class="bg-gray-50 dark:bg-gray-900">
            <tr>
              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500">{{$t('email.table.to')}}</th>
              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500">{{$t('email.table.subject')}}</th>
              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 dark:text-gray-500">{{$t('email.table.status')}}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200 dark:divide-gray-700">
            <tr v-for="log in logs" :key="log.id" class="hover:bg-gray-50 dark:hover:bg-gray-700">
              <td class="px-4 py-2 text-sm text-gray-800 dark:text-gray-200">{{ log.recipient_email }}</td>
              <td class="px-4 py-2 text-sm truncate max-w-xs text-gray-800 dark:text-gray-200">{{ log.subject }}</td>
              <td class="px-4 py-2">
                <span :class="['px-2 py-1 text-xs rounded-full', log.status === 'sent' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800']">
                  {{ $t('status.' + log.status) }}
                </span>
              </td>
            </tr>
            <tr v-if="logs.length === 0">
              <td colspan="3" class="px-4 py-4 text-center text-gray-500 dark:text-gray-400 dark:text-gray-500">{{$t('email.no_email_sent')}}</td>
            </tr>
          </tbody>
        </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { api } from '../utils/api'
import { useI18n } from 'vue-i18n'
import { confirmDialog } from '../stores/confirm'
import UiButton from '../components/ui/UiButton.vue'
import UiSearchInput from '../components/ui/UiSearchInput.vue'

const { t } = useI18n()
const recipientType = ref('single')
const bulkTeamId = ref<number | null>(null)
const bulkPlanId = ref<number | null>(null)
const bulkGroupId = ref<number | null>(null)
const selectedMemberIds = ref<number[]>([])
const memberSearch = ref('')
const teams = ref<any[]>([])
const plans = ref<any[]>([])
const houseGroups = ref<any[]>([])
const members = ref<any[]>([])

const form = ref({ recipient_email: '', subject: '', body: '' })
const loading = ref(false)
const result = ref<{ success: boolean; msg: string; error?: string; errors?: string[] } | null>(null)
const logs = ref<any[]>([])

const filteredMembers = computed(() => {
  const q = memberSearch.value.trim().toLowerCase()
  if (!q) return members.value
  return members.value.filter((m) =>
    `${m.first_name} ${m.last_name} ${m.email || ''}`.toLowerCase().includes(q),
  )
})

async function loadData() {
  try {
    const [tms, pls, grps, mbrs, lgs] = await Promise.all([
      api.getTeams(),
      api.getPlans(),
      api.getHouseGroups(),
      api.getMembers({ size: 500 }),
      api.getEmailLogs(),
    ])
    teams.value = tms
    plans.value = pls
    houseGroups.value = grps || []
    members.value = mbrs?.data || mbrs || []
    logs.value = lgs.slice(-10).reverse()
  } catch (e) { console.warn('EmailCompose: failed to load teams/plans/members/logs', e) }
}

function onRecipientTypeChange() {
  form.value.recipient_email = ''
}

// Description lisible de la cible d'un envoi groupé, pour la confirmation.
function bulkTargetLabel(): string | null {
  if (recipientType.value === 'team') {
    const tm = teams.value.find((t) => t.id === bulkTeamId.value)
    return tm ? t('email.confirm_team', { name: tm.name }) : null
  }
  if (recipientType.value === 'plan') {
    const p = plans.value.find((p) => p.id === bulkPlanId.value)
    return p ? t('email.confirm_plan', { date: p.date }) : null
  }
  if (recipientType.value === 'house_group') {
    const g = houseGroups.value.find((g) => g.id === bulkGroupId.value)
    return g ? t('email.confirm_group', { name: g.name }) : null
  }
  if (recipientType.value === 'members') {
    return selectedMemberIds.value.length
      ? t('email.confirm_members', { count: selectedMemberIds.value.length })
      : null
  }
  return null
}

async function sendEmail() {
  if (recipientType.value === 'single') {
    loading.value = true
    result.value = null
    try {
      const res = await api.sendEmail(form.value)
      result.value = { success: res.success, msg: res.success ? t('email.sent') : t('email.fail'), error: res.error }
      if (res.success) { resetForm(); await loadData() }
    } catch (e: any) {
      result.value = { success: false, msg: t('email.fail'), error: e.message }
    } finally { loading.value = false }
    return
  }

  // Envoi groupé : garde-fou anti-envoi involontaire (confirmation de la cible)
  const target = bulkTargetLabel()
  if (!target) { result.value = { success: false, msg: t('email.no_target') }; return }
  if (!(await confirmDialog(t('email.confirm_send', { target })))) return

  loading.value = true
  result.value = null
  try {
    const res = await api.sendBulkEmail({
      subject: form.value.subject,
      body: form.value.body,
      team_id: bulkTeamId.value || undefined,
      plan_id: bulkPlanId.value || undefined,
      house_group_id: bulkGroupId.value || undefined,
      member_ids: recipientType.value === 'members' && selectedMemberIds.value.length ? selectedMemberIds.value : undefined,
    })
    result.value = {
      success: res.failed === 0,
      msg: t('email.bulk_result', { sent: res.sent, failed: res.failed }),
      errors: res.errors,
    }
    if (res.sent > 0) { resetForm(); await loadData() }
  } catch (e: any) {
    result.value = { success: false, msg: t('email.fail'), error: e.message }
  } finally {
    loading.value = false
  }
}

function resetForm() {
  form.value = { recipient_email: '', subject: '', body: '' }
  bulkTeamId.value = null
  bulkPlanId.value = null
  bulkGroupId.value = null
  selectedMemberIds.value = []
  memberSearch.value = ''
}

onMounted(loadData)
</script>

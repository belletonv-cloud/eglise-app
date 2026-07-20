<template>
  <div class="max-w-4xl mx-auto">
    <h1 class="text-2xl font-bold mb-6">{{ $t('requests.title') }}</h1>

    <!-- Onglets -->
    <div class="flex gap-2 mb-6">
      <button v-for="tab in ['sent', 'candidacies']" :key="tab" @click="currentTab = tab"
        :class="['px-4 py-2 rounded-lg text-sm font-medium cursor-pointer',
          currentTab === tab ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200']">
        {{ $t(tab === 'sent' ? 'requests.tab_sent' : 'requests.tab_candidacies') }}
        <span v-if="tab === 'candidacies' && pendingCandidacies.length"
          class="ml-1 px-1.5 py-0.5 text-xs bg-red-500 text-white rounded-full">{{ pendingCandidacies.length }}</span>
      </button>
      <button v-if="currentTab === 'sent'" @click="showNewModal = true"
        class="ml-auto px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm cursor-pointer">
        + {{ $t('requests.new_request') }}
      </button>
    </div>

    <!-- Demandes envoyées -->
    <div v-if="currentTab === 'sent'" class="space-y-3">
      <div v-for="r in sentRequests" :key="r.id"
        class="bg-white dark:bg-gray-900 p-4 rounded-lg shadow border border-gray-200 dark:border-gray-800 flex items-start justify-between gap-4">
        <div>
          <p class="font-medium text-gray-900 dark:text-gray-100">{{ r.first_name }} {{ r.last_name }}</p>
          <p class="text-sm text-gray-600 dark:text-gray-400 mt-1">{{ r.message }}</p>
          <p v-if="r.position_label" class="text-xs text-gray-500 mt-1">{{ r.position_label }}<span v-if="r.event_date"> — {{ r.event_date }}</span></p>
          <p v-if="r.response_note" class="text-xs italic text-gray-500 mt-1">« {{ r.response_note }} »</p>
        </div>
        <div class="flex flex-col items-end gap-2 shrink-0">
          <span :class="statusPill(r.status)">{{ $t('requests.status_' + r.status) }}</span>
          <button v-if="r.status === 'pending'" @click="cancelRequest(r)"
            class="text-xs text-red-600 hover:underline cursor-pointer">{{ $t('requests.cancel_request') }}</button>
        </div>
      </div>
      <p v-if="sentRequests.length === 0" class="text-center text-gray-500 py-8">{{ $t('requests.empty_sent') }}</p>
    </div>

    <!-- Candidatures reçues -->
    <div v-else class="space-y-3">
      <div v-for="r in candidacies" :key="r.id"
        class="bg-white dark:bg-gray-900 p-4 rounded-lg shadow border border-gray-200 dark:border-gray-800 flex items-start justify-between gap-4">
        <div>
          <p class="font-medium text-gray-900 dark:text-gray-100">{{ r.first_name }} {{ r.last_name }}</p>
          <p class="text-sm font-medium text-blue-700 dark:text-blue-400 mt-1">{{ $t('requests.candidacy_for', { position: r.position_label }) }}</p>
          <p v-if="r.message" class="text-sm text-gray-600 dark:text-gray-400 mt-1">« {{ r.message }} »</p>
          <p v-if="r.response_note" class="text-xs italic text-gray-500 mt-1">{{ r.response_note }}</p>
        </div>
        <div class="flex flex-col items-end gap-2 shrink-0">
          <span :class="statusPill(r.status)">{{ $t('requests.status_' + r.status) }}</span>
          <div v-if="r.status === 'pending'" class="flex gap-2">
            <button @click="decideCandidacy(r, 'accepted')"
              class="px-3 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700 cursor-pointer">{{ $t('requests.accept') }}</button>
            <button @click="decideCandidacy(r, 'declined')"
              class="px-3 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 cursor-pointer">{{ $t('requests.decline') }}</button>
          </div>
        </div>
      </div>
      <p v-if="candidacies.length === 0" class="text-center text-gray-500 py-8">{{ $t('requests.empty_candidacies') }}</p>
    </div>

    <!-- Modale nouvelle demande -->
    <div v-if="showNewModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" @click.self="showNewModal = false">
      <form @submit.prevent="sendRequest"
        class="bg-white dark:bg-gray-900 rounded-lg shadow-xl p-6 w-full max-w-md space-y-4">
        <h2 class="text-lg font-semibold text-gray-800 dark:text-gray-100">{{ $t('requests.new_request') }}</h2>

        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{ $t('requests.form_member') }}</label>
          <select v-model="newForm.member_id" required
            class="w-full px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100">
            <option :value="null">{{ $t('email.select') }}</option>
            <option v-for="m in members" :key="m.id" :value="m.id">{{ m.first_name }} {{ m.last_name }}</option>
          </select>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{ $t('requests.form_message') }}</label>
          <textarea v-model="newForm.message" required rows="3" maxlength="1000"
            :placeholder="$t('requests.form_message_placeholder')"
            class="w-full px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100"></textarea>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{ $t('requests.form_position') }}</label>
          <input v-model="newForm.position_label" type="text" maxlength="200"
            class="w-full px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100" />
        </div>

        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{ $t('requests.form_event') }}</label>
            <select v-model="newForm.event_id"
              class="w-full px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100">
              <option :value="null">—</option>
              <option v-for="e in events" :key="e.id" :value="e.id">{{ e.title }}</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{{ $t('requests.form_event_date') }}</label>
            <input v-model="newForm.event_date" type="date"
              class="w-full px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100" />
          </div>
        </div>

        <div class="flex justify-end gap-3 pt-2">
          <button type="button" @click="showNewModal = false"
            class="px-4 py-2 text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg cursor-pointer">{{ $t('cancel') }}</button>
          <button type="submit" :disabled="sending"
            class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer">
            {{ sending ? $t('requests.sending') : $t('requests.send') }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { api } from '../utils/api'

const currentTab = ref('sent')
const requests = ref<any[]>([])
const members = ref<any[]>([])
const events = ref<any[]>([])
const showNewModal = ref(false)
const sending = ref(false)

const sentRequests = computed(() => requests.value.filter(r => r.kind === 'admin_request'))
const candidacies = computed(() => requests.value.filter(r => r.kind === 'candidacy'))
const pendingCandidacies = computed(() => candidacies.value.filter(r => r.status === 'pending'))

const newForm = ref({
  member_id: null as number | null,
  message: '',
  position_label: '',
  event_id: null as number | null,
  event_date: '',
})

function statusPill(status: string) {
  const base = 'px-2 py-1 text-xs rounded-full font-medium '
  if (status === 'pending') return base + 'bg-yellow-100 text-yellow-800'
  if (status === 'accepted') return base + 'bg-green-100 text-green-800'
  if (status === 'declined') return base + 'bg-red-100 text-red-800'
  return base + 'bg-gray-100 text-gray-600'
}

async function loadData() {
  try {
    const [reqs, mbrs, evts] = await Promise.all([
      api.getParticipationRequests(),
      api.getMembers({ size: 500 }),
      api.getChurchEvents(),
    ])
    requests.value = reqs?.data || reqs || []
    members.value = mbrs?.data || mbrs || []
    events.value = (evts?.data || evts || []).filter((e: any) => e.title)
  } catch (e) { console.warn('ParticipationRequests: load failed', e) }
}

async function sendRequest() {
  sending.value = true
  try {
    await api.createParticipationRequest({
      member_id: newForm.value.member_id,
      message: newForm.value.message,
      position_label: newForm.value.position_label || undefined,
      event_id: newForm.value.event_id || undefined,
      event_date: newForm.value.event_date || undefined,
    })
    showNewModal.value = false
    newForm.value = { member_id: null, message: '', position_label: '', event_id: null, event_date: '' }
    await loadData()
  } finally {
    sending.value = false
  }
}

async function decideCandidacy(r: any, status: 'accepted' | 'declined') {
  await api.updateParticipationRequest(r.id, { status })
  await loadData()
}

async function cancelRequest(r: any) {
  await api.updateParticipationRequest(r.id, { status: 'cancelled' })
  await loadData()
}

onMounted(loadData)
</script>

<template>
  <form class="space-y-2" @submit.prevent="submitText">
    <textarea v-model="text" rows="3" required maxlength="2000" :aria-label="label" :placeholder="label" :class="ui.input"></textarea>
    <button type="submit" :class="ui.primary" :disabled="sending || !text.trim()">{{ submit }}</button>
  </form>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { showToast } from "../../stores/toast";
import { errorText } from "../../utils/formation";
import { ui } from "./ui";

const props = defineProps<{ label: string; submit: string; send: (body: string) => Promise<void> }>();
const { t } = useI18n();
const text = ref("");
const sending = ref(false);

// En cas d'échec, le texte reste dans le champ.
async function submitText() {
  sending.value = true;
  try {
    await props.send(text.value.trim());
    text.value = "";
  } catch (e) {
    showToast(errorText(e, t), "error");
  } finally {
    sending.value = false;
  }
}
</script>

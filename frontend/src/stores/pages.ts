import { ref } from "vue";
import { getApiBase, authenticatedFetch } from "../utils/api";
import type { PageSettings } from "../utils/pages";

export const pageSettings = ref<PageSettings>({});

// Masquer une page n'est pas une protection : en cas d'échec, tout reste affiché
// plutôt que de priver les membres du menu.
export async function loadPageSettings() {
  try {
    const res = await authenticatedFetch(`${getApiBase()}/api/page-visibility`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { data } = await res.json();
    if (data && typeof data === "object") pageSettings.value = data;
  } catch (e) {
    console.warn("Réglage des pages non chargé", e);
  }
}

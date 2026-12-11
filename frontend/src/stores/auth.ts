import { ref } from "vue";
import type { User as FirebaseUser } from "firebase/auth";
import { auth, googleProvider, firebaseReady } from "../firebase";
import {
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";

export type AuthUser = FirebaseUser | { email: string; uid: string; displayName: string; role?: string; member_id?: number } | null;

let redirectAfterLogin: (() => void) | null = null;

// Auth init barrier: on first page load, Firebase auth state is async.
// Without this, router guards can redirect to /login before onAuthStateChanged fires.
export const authInitialized = ref(false);
let _resolveAuthInit: (() => void) | null = null;
const _authInitPromise = new Promise<void>((resolve) => {
  _resolveAuthInit = resolve;
});
export async function waitForAuthInitialized(): Promise<void> {
  if (authInitialized.value) return;
  await _authInitPromise;
}
function markAuthInitialized() {
  if (authInitialized.value) return;
  authInitialized.value = true;
  _resolveAuthInit?.();
}

export function onLogin(cb: () => void) {
  redirectAfterLogin = cb;
}

export function startImpersonating(personaUser: AuthUser) {
  // Ne sauvegarde originalUser que si ce n'est pas déjà un impersonation
  if (!isImpersonating.value && !originalUser.value) {
    originalUser.value = user.value;
  }
  user.value = personaUser;
  isImpersonating.value = true;
}

export function stopImpersonating() {
  if (originalUser.value) {
    user.value = originalUser.value;
    // Ne pas mettre originalUser à null - garder l'admin original pour pouvoir réimpersonnaliser
  }
  isImpersonating.value = false;
}

export const user = ref<AuthUser>(null);
export const isAuthenticated = ref(false);

// Demo mode flag (checked by member store for initial role)
export const isDemoMode = ref(false);

// Impersonation state
export const isImpersonating = ref(false);
export const originalUser = ref<AuthUser>(null);

// Démo locale : si ?demo=1 dans l'URL, on skip Firebase Auth
if (
  typeof window !== "undefined" &&
  window.location.search.includes("demo=1")
) {
  isAuthenticated.value = true;
  user.value = {
    email: "admin@demo.church",
    uid: "demo123",
    displayName: "Admin Démo",
  };
  originalUser.value = { ...user.value }; // Store original for impersonation display
  isDemoMode.value = true;
  markAuthInitialized();
}

if (firebaseReady) {
  onAuthStateChanged(auth, (firebaseUser) => {
    // Ne pas override le mode demo local
    if (
      typeof window !== "undefined" &&
      window.location.search.includes("demo=1")
    ) {
      markAuthInitialized();
      return;
    }
    // L'API refuse les adresses non confirmées : ne pas ouvrir une session
    // où tout échouerait (loginWithEmail envoie le lien de confirmation).
    if (firebaseUser?.emailVerified) {
      user.value = firebaseUser;
      if (!originalUser.value) originalUser.value = firebaseUser;
      isAuthenticated.value = true;
      redirectAfterLogin?.();
    } else {
      user.value = null;
      isAuthenticated.value = false;
    }
    markAuthInitialized();
  });
} else if (typeof auth.onAuthStateChanged === "function") {
  // Use mock onAuthStateChanged (demo or missing config)
  auth.onAuthStateChanged((firebaseUser: any) => {
    // Ne pas override le mode demo local
    if (
      typeof window !== "undefined" &&
      window.location.search.includes("demo=1")
    ) {
      markAuthInitialized();
      return;
    }
    if (firebaseUser) {
      user.value = firebaseUser;
      isAuthenticated.value = true;
      redirectAfterLogin?.();
    } else {
      user.value = null;
      isAuthenticated.value = false;
    }
    markAuthInitialized();
  });
} else {
  // No Firebase, no mock: consider auth resolved (unauthenticated)
  markAuthInitialized();
}

export class EmailNotVerifiedError extends Error {
  constructor(public linkSent: boolean) {
    super("email_not_verified");
  }
}

export const loginWithEmail = async (email: string, password: string) => {
  if (!firebaseReady) return;
  const { user: signedIn } = await signInWithEmailAndPassword(
    auth,
    email,
    password,
  );
  if (signedIn.emailVerified) return;
  let sent = true;
  try {
    await sendEmailVerification(signedIn);
  } catch (e) {
    sent = false;
    console.error("auth: verification email failed", e);
  }
  await signOut(auth);
  throw new EmailNotVerifiedError(sent);
};

export const loginWithGoogle = async () => {
  if (!firebaseReady) return;
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    throw error;
  }
};

export const logout = async () => {
  // Optimistic local state update to avoid rendering a protected page after a user clicks logout.
  isAuthenticated.value = false;
  user.value = null;

  if (
    typeof window !== "undefined" &&
    window.location.search.includes("demo=1")
  ) {
    return;
  }
  if (!firebaseReady) {
    return;
  }
  try {
    await signOut(auth);
  } catch (error) {
    // If signOut fails, keep the UI logged out; user can refresh.
    throw error;
  }
};

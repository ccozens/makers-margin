import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User
} from 'firebase/auth';
import { writable, derived } from 'svelte/store';
import { auth } from '$lib/firebase';
import { PUBLIC_ALLOWED_EMAIL } from '$env/static/public';

// ─── STORES ───────────────────────────────────────────────────────────────────

export const user = writable<User | null>(null);
export const authLoading = writable<boolean>(true);
export const authError = writable<string | null>(null);

export const isAuthorised = derived(user, ($user) => {
  if (!$user) return false;
  return $user.email === PUBLIC_ALLOWED_EMAIL;
});

// ─── AUTH STATE LISTENER ──────────────────────────────────────────────────────

onAuthStateChanged(auth, (firebaseUser) => {
  if (firebaseUser && firebaseUser.email !== PUBLIC_ALLOWED_EMAIL) {
    // Signed in but not the authorised user — sign out immediately
    firebaseSignOut(auth);
    user.set(null);
    authError.set('This account is not authorised to access Maker\'s Margin.');
  } else {
    user.set(firebaseUser);
    authError.set(null);
  }
  authLoading.set(false);
});

// ─── ACTIONS ──────────────────────────────────────────────────────────────────

export async function signIn(): Promise<void> {
  authError.set(null);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ login_hint: PUBLIC_ALLOWED_EMAIL });
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sign-in failed';
    authError.set(message);
  }
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(auth);
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

export function getUserUid(): string {
  let uid = '';
  user.subscribe(($user) => {
    uid = $user?.uid ?? '';
  })();
  return uid;
}

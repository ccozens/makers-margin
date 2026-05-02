import type { RequestHandler } from '@sveltejs/kit';
import { redirect, error } from '@sveltejs/kit';
import { ETSY_CLIENT_ID, ETSY_CLIENT_SECRET, ETSY_REDIRECT_URI } from '$env/static/private';
import { ALLOWED_EMAIL } from '$env/static/private';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

// ─── FIREBASE ADMIN INIT ──────────────────────────────────────────────────────
// Uses Application Default Credentials on Vercel (set GOOGLE_APPLICATION_CREDENTIALS)
function getAdminDb() {
  if (!getApps().length) {
    initializeApp();
  }
  return getFirestore();
}

export const GET: RequestHandler = async ({ url, cookies }) => {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const storedState = cookies.get('etsy_state');
  const codeVerifier = cookies.get('etsy_code_verifier');

  if (!code || !state || state !== storedState || !codeVerifier) {
    throw error(400, 'Invalid OAuth state or missing parameters');
  }

  // Clear cookies
  cookies.delete('etsy_state', { path: '/' });
  cookies.delete('etsy_code_verifier', { path: '/' });

  // Exchange code for tokens
  const tokenRes = await fetch('https://api.etsy.com/v3/public/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: ETSY_CLIENT_ID,
      redirect_uri: ETSY_REDIRECT_URI,
      code,
      code_verifier: codeVerifier
    })
  });

  if (!tokenRes.ok) {
    const body = await tokenRes.text();
    throw error(500, `Etsy token exchange failed: ${body}`);
  }

  const tokens = await tokenRes.json();
  const { access_token, refresh_token, expires_in } = tokens;

  // Get Etsy user/shop info
  const meRes = await fetch('https://openapi.etsy.com/v3/application/users/me', {
    headers: {
      'x-api-key': ETSY_CLIENT_ID,
      Authorization: `Bearer ${access_token}`
    }
  });

  let shopId: string | undefined;
  if (meRes.ok) {
    const me = await meRes.json();
    shopId = me.shop_id?.toString();
  }

  // Store tokens in Firestore under the authorised user's UID
  // We look up the UID by the allowed email
  const adminAuth = getAuth(getApps()[0]);
  const userRecord = await adminAuth.getUserByEmail(ALLOWED_EMAIL);
  const uid = userRecord.uid;

  const db = getAdminDb();
  await db.doc(`users/${uid}/integrations/etsy`).set({
    platform: 'etsy',
    connected: true,
    shopId: shopId ?? null,
    accessToken: access_token,
    refreshToken: refresh_token,
    tokenExpiry: Timestamp.fromDate(new Date(Date.now() + expires_in * 1000)),
    lastSyncedAt: null,
    lastSyncCount: null
  });

  throw redirect(302, '/settings');
};

import type { RequestHandler } from '@sveltejs/kit';
import { redirect, error } from '@sveltejs/kit';
import { EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, EBAY_REDIRECT_URI, EBAY_ENV, ALLOWED_EMAIL } from '$env/static/private';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

function getAdminDb() {
  if (!getApps().length) initializeApp();
  return getFirestore();
}

export const GET: RequestHandler = async ({ url, cookies }) => {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const storedState = cookies.get('ebay_state');

  if (!code || !state || state !== storedState) {
    throw error(400, 'Invalid OAuth state');
  }

  cookies.delete('ebay_state', { path: '/' });

  const tokenUrl = EBAY_ENV === 'sandbox'
    ? 'https://api.sandbox.ebay.com/identity/v1/oauth2/token'
    : 'https://api.ebay.com/identity/v1/oauth2/token';

  const credentials = Buffer.from(`${EBAY_CLIENT_ID}:${EBAY_CLIENT_SECRET}`).toString('base64');

  const tokenRes = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${credentials}`
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: EBAY_REDIRECT_URI
    })
  });

  if (!tokenRes.ok) {
    const body = await tokenRes.text();
    throw error(500, `eBay token exchange failed: ${body}`);
  }

  const tokens = await tokenRes.json();
  const { access_token, refresh_token, expires_in } = tokens;

  const adminAuth = getAuth(getApps()[0]);
  const userRecord = await adminAuth.getUserByEmail(ALLOWED_EMAIL);
  const uid = userRecord.uid;

  const db = getAdminDb();
  await db.doc(`users/${uid}/integrations/ebay`).set({
    platform: 'ebay',
    connected: true,
    accessToken: access_token,
    refreshToken: refresh_token,
    tokenExpiry: Timestamp.fromDate(new Date(Date.now() + expires_in * 1000)),
    lastSyncedAt: null,
    lastSyncCount: null
  });

  throw redirect(302, '/settings');
};

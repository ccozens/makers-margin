import type { RequestHandler } from '@sveltejs/kit';
import { json, error } from '@sveltejs/kit';
import { EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, EBAY_ENV, ALLOWED_EMAIL } from '$env/static/private';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

function getAdminDb() {
  if (!getApps().length) initializeApp();
  return getFirestore();
}

function getTaxYear(date: Date): string {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const year = date.getFullYear();
  if (month > 4 || (month === 4 && day >= 6)) {
    return `${year}-${String(year + 1).slice(2)}`;
  }
  return `${year - 1}-${String(year).slice(2)}`;
}

async function refreshEbayToken(refreshToken: string): Promise<{ access_token: string; expires_in: number } | null> {
  const tokenUrl = EBAY_ENV === 'sandbox'
    ? 'https://api.sandbox.ebay.com/identity/v1/oauth2/token'
    : 'https://api.ebay.com/identity/v1/oauth2/token';

  const credentials = Buffer.from(`${EBAY_CLIENT_ID}:${EBAY_CLIENT_SECRET}`).toString('base64');

  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${credentials}`
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      scope: 'https://api.ebay.com/oauth/api_scope/sell.finances'
    })
  });
  if (!res.ok) return null;
  return res.json();
}

export const POST: RequestHandler = async () => {
  const db = getAdminDb();
  const adminAuth = getAuth(getApps()[0]);
  const userRecord = await adminAuth.getUserByEmail(ALLOWED_EMAIL);
  const uid = userRecord.uid;

  const integrationRef = db.doc(`users/${uid}/integrations/ebay`);
  const integrationSnap = await integrationRef.get();

  if (!integrationSnap.exists || !integrationSnap.data()?.connected) {
    throw error(400, 'eBay not connected');
  }

  let { accessToken, refreshToken, tokenExpiry } = integrationSnap.data()!;

  // Refresh token if expired
  if (tokenExpiry.toDate() < new Date()) {
    const refreshed = await refreshEbayToken(refreshToken);
    if (!refreshed) throw error(500, 'Failed to refresh eBay token');
    accessToken = refreshed.access_token;
    await integrationRef.update({
      accessToken,
      tokenExpiry: Timestamp.fromDate(new Date(Date.now() + refreshed.expires_in * 1000))
    });
  }

  const apiBase = EBAY_ENV === 'sandbox'
    ? 'https://apiz.sandbox.ebay.com'
    : 'https://apiz.ebay.com';

  // Fetch transactions from eBay Finances API
  const transactionsRes = await fetch(
    `${apiBase}/sell/finances/v1/transaction?transaction_type=SALE&limit=100`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      }
    }
  );

  if (!transactionsRes.ok) {
    throw error(500, 'Failed to fetch eBay transactions');
  }

  const transactionsData = await transactionsRes.json();
  const transactions = transactionsData.transactions ?? [];

  // Fetch existing external IDs
  const salesCol = db.collection(`users/${uid}/sales`);
  const existingSnap = await salesCol.where('platform', '==', 'ebay').get();
  const existingIds = new Set(existingSnap.docs.map((d) => d.data().externalId));

  let count = 0;

  for (const tx of transactions) {
    const externalId = tx.orderId ?? tx.transactionId;
    if (!externalId || existingIds.has(externalId)) continue;

    const saleDate = new Date(tx.transactionDate);
    const taxYear = getTaxYear(saleDate);

    // eBay amounts are in the currency's minor unit (pence for GBP)
    const saleAmount = tx.amount?.convertedFromValue
      ? Math.round(parseFloat(tx.amount.convertedFromValue) * 100)
      : Math.round(parseFloat(tx.amount?.value ?? '0') * 100);

    // eBay fees come through as separate FEE transactions; use estimate if not available
    const platformFee = Math.round(saleAmount * 0.128);

    const title = tx.references?.[0]?.referenceType === 'ITEM_ID'
      ? `eBay order #${externalId}`
      : `eBay order #${externalId}`;

    await salesCol.add({
      platform: 'ebay',
      title,
      saleAmount,
      platformFee,
      postage: 0,
      postageCharged: 0,
      materialsCost: 0,
      saleDate: Timestamp.fromDate(saleDate),
      taxYear,
      source: 'api',
      externalId: String(externalId),
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });

    count++;
  }

  await integrationRef.update({
    lastSyncedAt: Timestamp.now(),
    lastSyncCount: count
  });

  return json({ count });
};

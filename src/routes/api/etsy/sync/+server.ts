import type { RequestHandler } from '@sveltejs/kit';
import { json, error } from '@sveltejs/kit';
import { ETSY_CLIENT_ID, ETSY_CLIENT_SECRET, ALLOWED_EMAIL } from '$env/static/private';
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

async function refreshEtsyToken(refreshToken: string): Promise<{ access_token: string; refresh_token: string; expires_in: number } | null> {
  const res = await fetch('https://api.etsy.com/v3/public/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: ETSY_CLIENT_ID,
      refresh_token: refreshToken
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

  const integrationRef = db.doc(`users/${uid}/integrations/etsy`);
  const integrationSnap = await integrationRef.get();

  if (!integrationSnap.exists || !integrationSnap.data()?.connected) {
    throw error(400, 'Etsy not connected');
  }

  let { accessToken, refreshToken, tokenExpiry, shopId } = integrationSnap.data()!;

  // Refresh token if expired
  if (tokenExpiry.toDate() < new Date()) {
    const refreshed = await refreshEtsyToken(refreshToken);
    if (!refreshed) throw error(500, 'Failed to refresh Etsy token');
    accessToken = refreshed.access_token;
    refreshToken = refreshed.refresh_token;
    await integrationRef.update({
      accessToken,
      refreshToken,
      tokenExpiry: Timestamp.fromDate(new Date(Date.now() + refreshed.expires_in * 1000))
    });
  }

  // Fetch receipts (sales) from Etsy
  const receiptsRes = await fetch(
    `https://openapi.etsy.com/v3/application/shops/${shopId}/receipts?limit=100&was_paid=true`,
    {
      headers: {
        'x-api-key': ETSY_CLIENT_ID,
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  if (!receiptsRes.ok) {
    throw error(500, 'Failed to fetch Etsy receipts');
  }

  const receiptsData = await receiptsRes.json();
  const receipts = receiptsData.results ?? [];

  // Fetch existing external IDs to avoid duplicates
  const salesCol = db.collection(`users/${uid}/sales`);
  const existingSnap = await salesCol.where('platform', '==', 'etsy').get();
  const existingIds = new Set(existingSnap.docs.map((d) => d.data().externalId));

  let count = 0;

  for (const receipt of receipts) {
    const externalId = String(receipt.receipt_id);
    if (existingIds.has(externalId)) continue;

    const saleDate = new Date(receipt.create_timestamp * 1000);
    const taxYear = getTaxYear(saleDate);

    // receipt.grandtotal.amount is in the smallest currency unit (cents/pence)
    const saleAmount = receipt.grandtotal?.amount ?? 0;
    const shippingCost = receipt.total_shipping_cost?.amount ?? 0;
    const itemsTotal = receipt.subtotal?.amount ?? 0;

    // Etsy fees: listing fee (£0.16 = 16p per item) + 6.5% transaction + 4% + £0.20 processing
    const listingFee = (receipt.transactions?.length ?? 1) * 16;
    const transactionFee = Math.round(itemsTotal * 0.065);
    const processingFee = Math.round(saleAmount * 0.04) + 20;
    const platformFee = listingFee + transactionFee + processingFee;

    // Build title from first transaction
    const firstTransaction = receipt.transactions?.[0];
    const title = firstTransaction?.title ?? `Etsy order #${externalId}`;

    await salesCol.add({
      platform: 'etsy',
      title,
      saleAmount,
      platformFee,
      postage: shippingCost,
      postageCharged: shippingCost,
      materialsCost: 0,
      notes: receipt.transactions?.length > 1
        ? `${receipt.transactions.length} items in order`
        : undefined,
      saleDate: Timestamp.fromDate(saleDate),
      taxYear,
      source: 'api',
      externalId,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });

    count++;
  }

  // Update last synced
  await integrationRef.update({
    lastSyncedAt: Timestamp.now(),
    lastSyncCount: count
  });

  return json({ count });
};

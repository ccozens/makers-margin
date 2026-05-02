import type { RequestHandler } from '@sveltejs/kit';
import { redirect } from '@sveltejs/kit';
import { EBAY_CLIENT_ID, EBAY_REDIRECT_URI, EBAY_ENV } from '$env/static/private';
import crypto from 'crypto';

export const GET: RequestHandler = async ({ cookies }) => {
  const state = crypto.randomBytes(16).toString('hex');

  cookies.set('ebay_state', state, {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 600
  });

  const baseUrl = EBAY_ENV === 'sandbox'
    ? 'https://auth.sandbox.ebay.com/oauth2/authorize'
    : 'https://auth.ebay.com/oauth2/authorize';

  const params = new URLSearchParams({
    client_id: EBAY_CLIENT_ID,
    redirect_uri: EBAY_REDIRECT_URI,
    response_type: 'code',
    scope: 'https://api.ebay.com/oauth/api_scope/sell.finances',
    state
  });

  throw redirect(302, `${baseUrl}?${params}`);
};

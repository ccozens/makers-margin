import type { RequestHandler } from '@sveltejs/kit';
import { redirect } from '@sveltejs/kit';
import { ETSY_CLIENT_ID, ETSY_REDIRECT_URI } from '$env/static/private';
import crypto from 'crypto';

export const GET: RequestHandler = async ({ cookies }) => {
  // Generate PKCE code verifier and challenge
  const codeVerifier = crypto.randomBytes(64).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');

  const state = crypto.randomBytes(16).toString('hex');

  // Store verifier and state in session cookie
  cookies.set('etsy_code_verifier', codeVerifier, {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 600 // 10 minutes
  });
  cookies.set('etsy_state', state, {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 600
  });

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: ETSY_CLIENT_ID,
    redirect_uri: ETSY_REDIRECT_URI,
    scope: 'transactions_r',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256'
  });

  throw redirect(302, `https://www.etsy.com/oauth/connect?${params}`);
};

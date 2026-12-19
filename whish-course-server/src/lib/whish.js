/**
 * Whish Pay adapter.
 *
 * mode = mock       → local simulator page, no real money (for development / demos)
 * mode = sandbox    → Whish test environment (credentials from Whish onboarding)
 * mode = production → live payments
 *
 * Security model: the browser is never trusted. Whatever the redirect or callback says,
 * we always ask Whish for the real status server-side (`getStatus`) before granting access.
 * Endpoint paths follow the Whish Pay API kit; if your kit differs, adjust only this file.
 */
import { config } from '../config.js';
import { HttpError } from './errors.js';

const mockStatuses = new Map(); // externalId -> 'success' | 'failed'

export const whishMode = () => config.whish.mode;

function headers() {
  return {
    'Content-Type': 'application/json',
    channel: config.whish.channel,
    secret: config.whish.secret,
    websiteurl: config.whish.websiteUrl,
  };
}

async function call(path, body) {
  const res = await fetch(`${config.whish.baseUrl}${path}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status === false) {
    console.error('[whish] error', path, res.status, JSON.stringify(json));
    throw new HttpError(502, 'The payment provider is not available right now. Please try again shortly.');
  }
  return json.data || {};
}

/** Returns { collectUrl } — where to send the customer to pay. */
export async function createCheckout({ externalId, amount, currency, invoice }) {
  const base = config.publicUrl;
  if (config.whish.mode === 'mock') {
    return { collectUrl: `${base}/payment/mock?externalId=${externalId}&amount=${amount}&currency=${currency}` };
  }
  const data = await call('/payment/whish', {
    amount,
    currency,
    invoice,
    externalId: Number(externalId),
    successCallbackUrl: `${base}/api/payments/callback?externalId=${externalId}`,
    failureCallbackUrl: `${base}/api/payments/callback?externalId=${externalId}`,
    successRedirectUrl: `${base}/payment/return?externalId=${externalId}`,
    failureRedirectUrl: `${base}/payment/return?externalId=${externalId}`,
  });
  if (!data.collectUrl) throw new HttpError(502, 'Payment provider did not return a checkout link');
  return { collectUrl: data.collectUrl };
}

/** Returns 'success' | 'failed' | 'pending' straight from Whish. */
export async function getStatus({ externalId, currency }) {
  if (config.whish.mode === 'mock') return mockStatuses.get(String(externalId)) || 'pending';
  const data = await call('/payment/collect/status', { currency, externalId: Number(externalId) });
  const s = String(data.collectStatus || '').toLowerCase();
  return s === 'success' ? 'success' : s === 'failed' ? 'failed' : 'pending';
}

export function mockSetStatus(externalId, status) {
  if (config.whish.mode !== 'mock' || !config.whish.checkoutEnabled) throw new HttpError(404, 'Not found');
  mockStatuses.set(String(externalId), status);
}

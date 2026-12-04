import { parseJobInput } from '../domain/jobParser.js';

const GATED_PLATFORMS = [
  'linkedin.com',
  'naukri.com',
  'internshala.com',
  'glassdoor.com',
  'glassdoor.co.in',
  'unstop.com',
  'indeed.com'
];

export function checkUrlForIntake(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return {
      ok: false,
      reason: 'INVALID_URL',
      message: 'Enter a valid https:// or http:// job URL.'
    };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      reason: 'UNSUPPORTED_SCHEME',
      message: 'Only http:// and https:// job URLs are supported.'
    };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return {
      ok: false,
      reason: 'UNSAFE_HOST',
      message: 'Localhost/private URLs are blocked for safety.'
    };
  }
  const isGated = GATED_PLATFORMS.some((d) => host === d || host.endsWith(`.${d}`));
  if (isGated) {
    return {
      ok: false,
      blocked: true,
      fallbackRequired: true,
      reason: 'LOGIN_OR_BOT_GATED',
      url: parsed.toString(),
      message: `${host} requires login or blocks automated fetches. Your URL is saved—paste the job description text below to parse and classify.`
    };
  }
  return { ok: true, url: parsed.toString() };
}

/**
 * Attempts permitted serverless URL fetch (/api/fetch-job) with timeout.
 * Always falls back cleanly to paste-description/manual entry if unavailable or blocked.
 */
export async function fetchJobFromUrl(rawUrl, fetchImpl = globalThis.fetch, timeoutMs = 8000) {
  const precheck = checkUrlForIntake(rawUrl);
  if (!precheck.ok) {
    return precheck;
  }

  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      fallbackRequired: true,
      reason: 'NO_FETCH_CLIENT',
      url: precheck.url,
      message: 'URL fetch helper unavailable; paste the job description manually.'
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl('/api/fetch-job', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: precheck.url }),
      signal: controller.signal
    });

    const contentType = res.headers?.get?.('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        fallbackRequired: true,
        reason: 'SERVERLESS_UNAVAILABLE',
        url: precheck.url,
        message: 'Serverless URL helper is not enabled on this static host. Paste the job description below—your URL is preserved.'
      };
    }

    const payload = await res.json();
    if (!res.ok || !payload?.ok) {
      return {
        ok: false,
        blocked: Boolean(payload?.blocked),
        fallbackRequired: true,
        reason: payload?.reason || `HTTP_${res.status}`,
        url: precheck.url,
        message: payload?.error || 'Could not fetch URL automatically. Paste the job description manually.'
      };
    }

    const parsed = parseJobInput({
      url: payload.url || precheck.url,
      html: payload.html || '',
      rawText: payload.text || ''
    });

    return {
      ok: true,
      url: payload.url || precheck.url,
      retrievedAt: payload.retrievedAt || new Date().toISOString(),
      parsed
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      fallbackRequired: true,
      reason: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      url: precheck.url,
      message: isTimeout
        ? 'URL fetch timed out. Paste the job description manually—your URL is preserved.'
        : 'URL fetch unavailable. Paste the job description manually—your URL is preserved.'
    };
  } finally {
    clearTimeout(timer);
  }
}

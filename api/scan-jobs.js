import fs from 'node:fs';
import path from 'node:path';
import { discoverAllPermittedSources } from '../src/integrations/sources/discoverAllSources.js';
import { DEFAULT_REDDIT_COMMUNITIES } from '../src/integrations/sources/reddit.js';

export const ALLOWED_SUBREDDITS = new Set(
  DEFAULT_REDDIT_COMMUNITIES.map((c) => String(c.subreddit || '').toLowerCase()).filter(Boolean)
);

function loadSeedCompaniesSafe() {
  try {
    const seedPath = path.join(process.cwd(), 'data', 'companies.seed.json');
    if (fs.existsSync(seedPath)) {
      const parsed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback handled below
  }
  return [];
}

async function resolveOptionalRedditToken(fetchImpl = globalThis.fetch) {
  if (process.env.REDDIT_ACCESS_TOKEN) {
    return process.env.REDDIT_ACCESS_TOKEN;
  }
  const clientId = process.env.REDDIT_CLIENT_ID;
  const clientSecret = process.env.REDDIT_CLIENT_SECRET;
  if (!clientId || !clientSecret || typeof fetchImpl !== 'function') {
    return null;
  }
  try {
    const creds = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const resp = await fetchImpl('https://www.reddit.com/api/v1/access_token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${creds}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': process.env.REDDIT_USER_AGENT || 'PlacementOS2027-VercelScan/1.0'
      },
      body: 'grant_type=client_credentials'
    });
    if (!resp.ok) return null;
    const json = await resp.json();
    return json?.access_token || null;
  } catch {
    return null;
  }
}

export function sanitizeRequestedSubreddits(requested) {
  if (!Array.isArray(requested)) {
    return DEFAULT_REDDIT_COMMUNITIES.filter((c) => c.enabled);
  }
  const valid = [];
  for (const item of requested) {
    const rawName = typeof item === 'string' ? item : item?.subreddit;
    const clean = String(rawName || '').replace(/^r\//i, '').trim();
    const enabled = typeof item === 'object' ? item?.enabled !== false : true;
    if (clean && enabled && ALLOWED_SUBREDDITS.has(clean.toLowerCase())) {
      valid.push({ subreddit: clean, enabled: true });
    }
  }
  return valid;
}

export default async function handler(req, res, deps = {}) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      ok: false,
      error: 'Method not allowed. Use POST /api/scan-jobs.'
    });
  }

  let body = {};
  try {
    if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      body = req.body;
    } else if (typeof req.body === 'string' && req.body.trim()) {
      body = JSON.parse(req.body);
    }
  } catch {
    return res.status(400).json({
      ok: false,
      reason: 'INVALID_JSON',
      error: 'Invalid JSON request body.'
    });
  }

  // Never allow arbitrary external URLs or custom target endpoints in request body.
  if (body.targetUrl || body.url || body.customEndpoint) {
    return res.status(400).json({
      ok: false,
      reason: 'UNSUPPORTED_TARGET_OVERRIDE',
      error: 'Arbitrary external URLs are not permitted on /api/scan-jobs.'
    });
  }

  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const companies = Array.isArray(deps.companies) ? deps.companies : loadSeedCompaniesSafe();
  const includeAts = body.includeAts !== false;
  const includeYc = body.includeYc !== false;
  const includeReddit = Boolean(body.includeReddit);
  const subreddits = sanitizeRequestedSubreddits(body.subreddits);

  try {
    const redditAccessToken = includeReddit
      ? await (deps.resolveTokenImpl || resolveOptionalRedditToken)(fetchImpl)
      : null;

    const scanRes = await discoverAllPermittedSources({
      companies,
      includeAts,
      includeYc,
      includeReddit,
      subreddits,
      redditAccessToken,
      redditUserAgent: process.env.REDDIT_USER_AGENT || 'PlacementOS2027-VercelScan/1.0',
      fetchImpl,
      nowIso: deps.nowIso || new Date().toISOString()
    });

    return res.status(200).json({
      ok: true,
      executionMode: 'vercel_api',
      ...scanRes
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      reason: 'SCAN_FAILED',
      error: err?.message || 'Server-side job scan failed.'
    });
  }
}

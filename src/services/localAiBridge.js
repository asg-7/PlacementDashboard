import {
  DEFAULT_JOB_SEARCH_PROFILE,
  DEFAULT_VERIFIED_CV_SUMMARY,
  buildDeterministicApplicationDrafts,
  evaluateJobAgainstProfile
} from '../domain/jobIntelligence.js';

export const LOCAL_BRIDGE_URL = 'http://127.0.0.1:3001';

export function isDeployedHttpsOrigin() {
  if (typeof window === 'undefined') return false;
  const { protocol, hostname } = window.location;
  return protocol === 'https:' && hostname !== 'localhost' && hostname !== '127.0.0.1';
}

export async function getLocalAiStatus({
  bridgeUrl = LOCAL_BRIDGE_URL,
  fetchImpl = globalThis.fetch
} = {}) {
  try {
    const resp = await fetchImpl(`${bridgeUrl}/api/ai/status`, { method: 'GET' });
    if (!resp.ok) {
      return {
        bridgeOnline: true,
        ok: false,
        status: 'error',
        message: `Local bridge returned HTTP ${resp.status}.`
      };
    }
    const json = await resp.json();
    return { bridgeOnline: true, ...json };
  } catch {
    return {
      bridgeOnline: false,
      ok: false,
      status: 'bridge_offline',
      model: 'qwen3.5:4b',
      message: isDeployedHttpsOrigin()
        ? 'Local AI bridge is not reachable from the deployed HTTPS site (or is stopped on your PC). Deterministic matching remains active; run locally for Ollama.'
        : 'Local AI bridge (http://127.0.0.1:3001) is not running. Start it with "npm run bridge" to enable Ollama.'
    };
  }
}

export async function evaluateJobWithLocalAi(
  job,
  {
    profile = DEFAULT_JOB_SEARCH_PROFILE,
    cvProfile = DEFAULT_VERIFIED_CV_SUMMARY,
    projects = [],
    bridgeUrl = LOCAL_BRIDGE_URL,
    fetchImpl = globalThis.fetch
  } = {}
) {
  const fallback = evaluateJobAgainstProfile(job, { profile, cvProfile, projects });
  try {
    const resp = await fetchImpl(`${bridgeUrl}/api/ai/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ job, profile, cvProfile, projects })
    });
    if (!resp.ok) {
      return { ok: true, mode: 'deterministic_fallback', evaluation: fallback, aiInsights: null };
    }
    return await resp.json();
  } catch {
    return { ok: true, mode: 'deterministic_fallback', evaluation: fallback, aiInsights: null };
  }
}

export async function generateDraftsWithLocalAi(
  job,
  {
    cvProfile = DEFAULT_VERIFIED_CV_SUMMARY,
    projects = [],
    bridgeUrl = LOCAL_BRIDGE_URL,
    fetchImpl = globalThis.fetch
  } = {}
) {
  const fallback = buildDeterministicApplicationDrafts(job, cvProfile, projects);
  try {
    const resp = await fetchImpl(`${bridgeUrl}/api/ai/draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ job, cvProfile, projects })
    });
    if (!resp.ok) {
      return { ok: true, mode: 'deterministic_fallback', drafts: fallback };
    }
    return await resp.json();
  } catch {
    return { ok: true, mode: 'deterministic_fallback', drafts: fallback };
  }
}

export async function runLocalBridgeScan(
  options = {},
  { bridgeUrl = LOCAL_BRIDGE_URL, fetchImpl = globalThis.fetch } = {}
) {
  try {
    const resp = await fetchImpl(`${bridgeUrl}/api/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    });
    if (!resp.ok) {
      return { ok: false, bridgeOffline: false, error: `Bridge scan returned HTTP ${resp.status}.` };
    }
    return await resp.json();
  } catch {
    return {
      ok: false,
      bridgeOffline: true,
      error: 'Local bridge (127.0.0.1:3001) unavailable — running browser-safe ATS + YC scan fallback.'
    };
  }
}

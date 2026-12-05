export function extractYoutubePlaylistId(rawUrl = '') {
  const str = String(rawUrl || '').trim();
  if (!str) return null;
  if (/^[A-Za-z0-9_-]{12,64}$/.test(str)) return str;
  try {
    const parsed = new URL(str);
    const listParam = parsed.searchParams.get('list');
    if (listParam && /^[A-Za-z0-9_-]{10,64}$/.test(listParam)) return listParam;
  } catch {
    return null;
  }
  return null;
}

export function extractYoutubeVideoId(rawUrl = '') {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  try {
    const parsed = new URL(str);
    if (parsed.hostname.includes('youtu.be')) {
      return parsed.pathname.replace(/^\//, '').split('/')[0] || '';
    }
    return parsed.searchParams.get('v') || '';
  } catch {
    return '';
  }
}

export async function fetchPublicPlaylistMetadata(playlistUrl, { fetchImpl = globalThis.fetch } = {}) {
  const playlistId = extractYoutubePlaylistId(playlistUrl);
  if (!playlistId) {
    return {
      ok: false,
      fallbackRequired: true,
      reason: 'INVALID_PLAYLIST_URL',
      error: 'Invalid YouTube playlist URL (expected ?list=PLAYLIST_ID). You can still track it manually below.'
    };
  }

  try {
    const response = await fetchImpl('/api/fetch-job', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'youtube_playlist', url: playlistUrl })
    });

    const contentType = response.headers?.get?.('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        fallbackRequired: true,
        reason: 'SERVERLESS_UNAVAILABLE',
        error:
          'Serverless YouTube helper is unavailable in this environment (static dev/preview). Playlist added in manual tracking mode — add or check videos locally below.'
      };
    }

    const payload = await response.json();
    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        fallbackRequired: true,
        reason: payload?.reason || `HTTP_${response.status}`,
        error:
          payload?.error ||
          'YouTube API playlist import failed. Manual video tracking remains available.'
      };
    }

    return {
      ok: true,
      playlist: payload.playlist,
      videos: Array.isArray(payload.videos) ? payload.videos : []
    };
  } catch {
    return {
      ok: false,
      fallbackRequired: true,
      reason: 'NETWORK_ERROR',
      error:
        'Could not reach serverless YouTube helper. Playlist can still be tracked manually with local video checkboxes.'
    };
  }
}

export async function checkPublicResourceUrl(url, { fetchImpl = globalThis.fetch } = {}) {
  if (!url) {
    return {
      ok: false,
      verificationStatus: 'link_pending',
      error: 'No URL recorded yet.'
    };
  }
  try {
    const response = await fetchImpl('/api/fetch-job', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'check_resource_url', url })
    });
    const contentType = response.headers?.get?.('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        verificationStatus: 'unverified',
        error: 'Serverless link checker unavailable in local dev mode — open URL manually and mark verified if it loads.'
      };
    }
    return await response.json();
  } catch {
    return {
      ok: false,
      verificationStatus: 'unverified',
      error: 'Unable to check link automatically — verify manually.'
    };
  }
}

export async function checkPublicResourceBatch(items = [], { fetchImpl = globalThis.fetch } = {}) {
  try {
    const response = await fetchImpl('/api/fetch-job', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'check_resource_batch', items })
    });
    const contentType = response.headers?.get?.('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        unavailable: true,
        results: [],
        error: 'Serverless link checker unavailable in static dev mode.'
      };
    }
    return await response.json();
  } catch {
    return {
      ok: false,
      unavailable: true,
      results: [],
      error: 'Batch link check failed.'
    };
  }
}

export async function resolveYoutubePlaylistCandidates(query, { channelId = '', fetchImpl = globalThis.fetch } = {}) {
  try {
    const response = await fetchImpl('/api/fetch-job', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'resolve_youtube_playlist', query, channelId })
    });
    const contentType = response.headers?.get?.('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        fallbackRequired: true,
        candidates: [],
        error: 'Serverless YouTube resolver unavailable in local dev mode.'
      };
    }
    return await response.json();
  } catch {
    return {
      ok: false,
      fallbackRequired: true,
      candidates: [],
      error: 'Unable to resolve playlist.'
    };
  }
}

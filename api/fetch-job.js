const BLOCKED_DOMAINS = [
  'linkedin.com',
  'naukri.com',
  'internshala.com',
  'glassdoor.com',
  'glassdoor.co.in',
  'unstop.com',
  'indeed.com'
];

const MAX_BYTES = 1024 * 1024;
const TIMEOUT_MS = 10000;

export function isPrivateOrUnsafeHost(hostname = '') {
  const host = String(hostname || '').trim().toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

export function isLoginOrBotGatedHost(hostname = '') {
  const host = String(hostname || '').trim().toLowerCase();
  return BLOCKED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}

export function validatePublicJobUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, status: 400, reason: 'INVALID_URL', error: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, status: 400, reason: 'UNSUPPORTED_SCHEME', error: 'Only http and https URLs are supported.' };
  }
  if (isPrivateOrUnsafeHost(parsed.hostname)) {
    return { ok: false, status: 400, reason: 'UNSAFE_HOST', error: 'Private or local network URLs are not allowed.' };
  }
  if (isLoginOrBotGatedHost(parsed.hostname)) {
    return {
      ok: false,
      status: 422,
      blocked: true,
      reason: 'LOGIN_OR_BOT_GATED',
      error: `${parsed.hostname} requires manual copy/paste (no login scraping or bot bypass).`
    };
  }
  return { ok: true, url: parsed.toString() };
}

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

export function formatIsoDuration(iso = '') {
  const match = String(iso || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return '';
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  const pad = (n) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

async function handleYoutubePlaylistMode(req, res) {
  const rawUrl = req.method === 'POST' ? req.body?.url : req.query?.url;
  const playlistId = extractYoutubePlaylistId(rawUrl);
  if (!playlistId) {
    return res.status(400).json({
      ok: false,
      fallbackRequired: true,
      reason: 'INVALID_PLAYLIST_URL',
      error: 'Valid public YouTube playlist URL (?list=...) is required.'
    });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      fallbackRequired: true,
      reason: 'YOUTUBE_API_KEY_NOT_CONFIGURED',
      error:
        'YouTube Data API v3 server key (YOUTUBE_API_KEY) is not configured. Use manual playlist/video tracking below (private watch history is never read).'
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const plUrl = `https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&id=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(apiKey)}`;
    const plResp = await fetch(plUrl, { signal: controller.signal });
    if (!plResp.ok) {
      return res.status(plResp.status === 403 ? 429 : 502).json({
        ok: false,
        fallbackRequired: true,
        reason: `YOUTUBE_API_HTTP_${plResp.status}`,
        error: `YouTube Data API returned HTTP ${plResp.status}. Add videos manually instead.`
      });
    }
    const plJson = await plResp.json();
    const plItem = plJson?.items?.[0];
    if (!plItem) {
      return res.status(404).json({
        ok: false,
        fallbackRequired: true,
        reason: 'PLAYLIST_NOT_FOUND',
        error: 'Playlist not found or is private. Only public playlists can be imported.'
      });
    }

    const rawVideos = [];
    let pageToken = '';
    for (let page = 0; page < 4; page += 1) {
      const itemsUrl =
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails,status&maxResults=50&playlistId=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(apiKey)}` +
        (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
      const itemsResp = await fetch(itemsUrl, { signal: controller.signal });
      if (!itemsResp.ok) break;
      const itemsJson = await itemsResp.json();
      for (const item of itemsJson?.items || []) {
        const videoId = item?.contentDetails?.videoId || item?.snippet?.resourceId?.videoId || '';
        if (!videoId) continue;
        const priv = item?.status?.privacyStatus;
        rawVideos.push({
          videoId,
          title: item?.snippet?.title || `Video ${rawVideos.length + 1}`,
          position: Number(item?.snippet?.position ?? rawVideos.length),
          thumbnailUrl:
            item?.snippet?.thumbnails?.medium?.url ||
            item?.snippet?.thumbnails?.default?.url ||
            '',
          url: `https://www.youtube.com/watch?v=${videoId}&list=${playlistId}`,
          unavailable: priv === 'private' || item?.snippet?.title === 'Private video' || item?.snippet?.title === 'Deleted video'
        });
      }
      pageToken = itemsJson?.nextPageToken || '';
      if (!pageToken) break;
    }

    // Fetch durations in batches of 50
    const durationById = {};
    for (let i = 0; i < rawVideos.length; i += 50) {
      const ids = rawVideos.slice(i, i + 50).map((v) => v.videoId).join(',');
      if (!ids) continue;
      const vUrl = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(ids)}&key=${encodeURIComponent(apiKey)}`;
      const vResp = await fetch(vUrl, { signal: controller.signal });
      if (vResp.ok) {
        const vJson = await vResp.json();
        for (const vi of vJson?.items || []) {
          durationById[vi.id] = formatIsoDuration(vi?.contentDetails?.duration || '');
        }
      }
    }

    return res.status(200).json({
      ok: true,
      playlist: {
        playlistId,
        url: `https://www.youtube.com/playlist?list=${playlistId}`,
        title: plItem?.snippet?.title || `Playlist ${playlistId}`,
        channel: plItem?.snippet?.channelTitle || '',
        videoCount: Number(plItem?.contentDetails?.itemCount ?? rawVideos.length),
        lastSyncedAt: new Date().toISOString()
      },
      videos: rawVideos.map((v) => ({
        ...v,
        duration: durationById[v.videoId] || ''
      }))
    });
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return res.status(isTimeout ? 504 : 502).json({
      ok: false,
      fallbackRequired: true,
      reason: isTimeout ? 'TIMEOUT' : 'YOUTUBE_FETCH_ERROR',
      error: 'Unable to fetch playlist metadata from YouTube Data API v3. Manual tracking remains available.'
    });
  } finally {
    clearTimeout(timer);
  }
}

async function handleCheckResourceUrlMode(req, res) {
  const rawUrl = req.method === 'POST' ? req.body?.url : req.query?.url;
  const check = validatePublicJobUrl(rawUrl);
  if (!check.ok) {
    return res.status(check.status).json({
      ok: false,
      verificationStatus: 'unreachable',
      error: check.error
    });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(check.url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'PlacementOS2027-ResourceCheck/1.0' }
    });
    const ok = response.ok;
    return res.status(200).json({
      ok,
      url: check.url,
      httpStatus: response.status,
      verificationStatus: ok ? 'verified' : 'broken',
      method: 'http_check',
      checkedAt: new Date().toISOString(),
      error: ok ? undefined : `HTTP ${response.status}`
    });
  } catch (err) {
    return res.status(200).json({
      ok: false,
      url: check.url,
      httpStatus: null,
      verificationStatus: 'broken',
      method: 'http_check',
      checkedAt: new Date().toISOString(),
      error: err?.message || 'Network check failed'
    });
  } finally {
    clearTimeout(timer);
  }
}

async function handleCheckResourceBatchMode(req, res) {
  const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 40) : [];
  const results = [];
  for (const item of items) {
    const rawUrl = item?.url || '';
    const check = validatePublicJobUrl(rawUrl);
    if (!check.ok) {
      results.push({
        id: item?.id || null,
        url: rawUrl,
        ok: false,
        verificationStatus: rawUrl ? 'broken' : 'link_pending',
        method: 'http_check',
        checkedAt: new Date().toISOString(),
        error: check.error
      });
      continue;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(check.url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': 'PlacementOS2027-ResourceCheck/1.0' }
      });
      results.push({
        id: item?.id || null,
        url: check.url,
        ok: resp.ok,
        httpStatus: resp.status,
        verificationStatus: resp.ok ? 'verified' : 'broken',
        method: 'http_check',
        checkedAt: new Date().toISOString(),
        error: resp.ok ? undefined : `HTTP ${resp.status}`
      });
    } catch (err) {
      results.push({
        id: item?.id || null,
        url: check.url,
        ok: false,
        httpStatus: null,
        verificationStatus: 'broken',
        method: 'http_check',
        checkedAt: new Date().toISOString(),
        error: err?.message || 'Network check failed'
      });
    } finally {
      clearTimeout(timer);
    }
  }
  return res.status(200).json({ ok: true, results });
}

async function handleResolveYoutubePlaylistMode(req, res) {
  const query = String((req.method === 'POST' ? req.body?.query : req.query?.query) || '').trim();
  const channelId = String((req.method === 'POST' ? req.body?.channelId : req.query?.channelId) || '').trim();
  if (!query && !channelId) {
    return res.status(400).json({ ok: false, error: 'Search query or channelId is required.' });
  }
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      fallbackRequired: true,
      reason: 'YOUTUBE_API_KEY_NOT_CONFIGURED',
      error: 'YouTube Data API v3 server key (YOUTUBE_API_KEY) is not configured. Use fallback search URL or paste playlist URL.'
    });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const apiUrl = channelId
      ? `https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&maxResults=25&channelId=${encodeURIComponent(channelId)}&key=${encodeURIComponent(apiKey)}`
      : `https://www.googleapis.com/youtube/v3/search?part=snippet&type=playlist&maxResults=10&q=${encodeURIComponent(query)}&key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(apiUrl, { signal: controller.signal });
    if (!resp.ok) {
      return res.status(resp.status === 403 ? 429 : 502).json({
        ok: false,
        fallbackRequired: true,
        error: `YouTube Data API returned HTTP ${resp.status}`
      });
    }
    const json = await resp.json();
    const candidates = (json.items || []).map((item) => {
      const pid = channelId ? item.id : item.id?.playlistId;
      return {
        playlistId: pid,
        title: item.snippet?.title || '',
        channel: item.snippet?.channelTitle || '',
        url: pid ? `https://www.youtube.com/playlist?list=${pid}` : ''
      };
    }).filter((c) => c.playlistId);

    const exact = candidates.filter((c) => c.title.toLowerCase() === query.toLowerCase());
    return res.status(200).json({
      ok: true,
      exactMatch: exact.length === 1 ? exact[0] : null,
      ambiguous: exact.length !== 1 && candidates.length > 0,
      candidates,
      checkedAt: new Date().toISOString()
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      fallbackRequired: true,
      error: err?.message || 'Unable to resolve YouTube playlist.'
    });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const mode = (req.method === 'POST' ? req.body?.mode : req.query?.mode) || 'job_url';
  if (mode === 'youtube_playlist') {
    return handleYoutubePlaylistMode(req, res);
  }
  if (mode === 'check_resource_url') {
    return handleCheckResourceUrlMode(req, res);
  }
  if (mode === 'check_resource_batch') {
    return handleCheckResourceBatchMode(req, res);
  }
  if (mode === 'resolve_youtube_playlist') {
    return handleResolveYoutubePlaylistMode(req, res);
  }

  const rawUrl = req.method === 'POST' ? req.body?.url : req.query?.url;
  const check = validatePublicJobUrl(rawUrl);
  if (!check.ok) {
    return res.status(check.status).json({
      ok: false,
      blocked: Boolean(check.blocked),
      fallbackRequired: true,
      reason: check.reason,
      error: check.error
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(check.url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'PlacementOS2027-JobIntake/1.0',
        Accept: 'text/html,application/json,text/plain;q=0.9'
      }
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location') || '';
      const redirCheck = validatePublicJobUrl(loc);
      if (!redirCheck.ok) {
        return res.status(422).json({
          ok: false,
          blocked: true,
          fallbackRequired: true,
          reason: 'UNSAFE_OR_BLOCKED_REDIRECT',
          error: 'Redirect points to a blocked or unsafe destination. Paste the job description manually.'
        });
      }
    }

    if (!response.ok) {
      return res.status(502).json({
        ok: false,
        blocked: response.status === 401 || response.status === 403 || response.status === 429,
        fallbackRequired: true,
        reason: `HTTP_${response.status}`,
        error: `Target page returned HTTP ${response.status}. Paste the job description manually.`
      });
    }

    const buf = await response.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) {
      return res.status(413).json({
        ok: false,
        fallbackRequired: true,
        reason: 'RESPONSE_TOO_LARGE',
        error: 'Target page exceeded 1 MB limit. Paste the job description manually.'
      });
    }

    const html = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    return res.status(200).json({
      ok: true,
      url: check.url,
      retrievedAt: new Date().toISOString(),
      html
    });
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return res.status(isTimeout ? 504 : 502).json({
      ok: false,
      fallbackRequired: true,
      reason: isTimeout ? 'TIMEOUT' : 'FETCH_ERROR',
      error: isTimeout
        ? 'Timed out while fetching public job URL. Paste the job description manually.'
        : 'Unable to retrieve public URL. Paste the job description manually.'
    });
  } finally {
    clearTimeout(timer);
  }
}

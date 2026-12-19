import fs from 'node:fs';
import { config } from '../config.js';
import { encrypt, decrypt } from './crypto.js';
import { getSetting, setSetting, deleteSetting } from './settings.js';
import { badRequest, HttpError } from './errors.js';

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Accepts any common YouTube URL form (watch, youtu.be, shorts, embed, live) or a bare id. */
export function parseYouTubeId(input) {
  const s = String(input || '').trim();
  if (ID_RE.test(s)) return s;
  let url;
  try {
    url = new URL(s.startsWith('http') ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
  else if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    id = url.searchParams.get('v');
    if (!id) {
      const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
      if (m) id = m[1];
    }
  }
  return id && ID_RE.test(id) ? id : null;
}

async function fetchJson(url, opts = {}, timeoutMs = 8000) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  return { ok: res.ok, status: res.status, body, headers: res.headers };
}

// oEmbed sizes are rounded (e.g. 200x113), so snap to the standard shape when close
const STANDARD = [16 / 9, 9 / 16, 4 / 3, 3 / 4, 1, 4 / 5, 21 / 9];
export const snapRatio = (r) => STANDARD.find((s) => Math.abs(s - r) / s < 0.02) ?? Number(r.toFixed(4));

function parseIsoDuration(iso) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '');
  if (!m) return null;
  const [, d = 0, h = 0, mi = 0, s = 0] = m.map((x) => Number(x || 0));
  return d * 86400 + h * 3600 + mi * 60 + s;
}

/**
 * Looks up a video's title, thumbnail and aspect ratio without needing an API key (oEmbed).
 * oEmbed reports the player size in the video's real proportions, so vertical phone videos
 * and Shorts come back as portrait (e.g. 113x200) and keep their shape on the site.
 */
export async function lookupVideo(input) {
  const id = parseYouTubeId(input);
  if (!id) throw badRequest('That does not look like a YouTube link');
  const info = { youtubeId: id, title: null, thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, aspectRatio: 16 / 9, durationSeconds: null, embeddable: true, privacyStatus: null, readable: true };

  const o = await fetchJson(
    `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
  ).catch(() => null);
  if (o?.ok) {
    info.title = o.body.title;
    if (o.body.width && o.body.height) info.aspectRatio = snapRatio(o.body.width / o.body.height);
    if (o.body.thumbnail_url) info.thumbnailUrl = o.body.thumbnail_url;
  } else if (o) {
    // 401/403/404: private, deleted, or embedding turned off. The API below tells which, when available.
    info.readable = false;
  }

  // Exact privacy, embedding and duration: via the connected channel (sees its own private videos)
  // or, failing that, an API key (public/unlisted videos only).
  const item = await videoDetails(id).catch(() => null);
  if (item) {
    info.readable = true;
    info.privacyStatus = item.status?.privacyStatus ?? null; // public | unlisted | private
    if (item.status?.embeddable === false) info.embeddable = false;
    info.durationSeconds = parseIsoDuration(item.contentDetails?.duration);
    if (!info.title) info.title = item.snippet?.title ?? null;
  }
  // oEmbed always answers 16:9 for normal (non-Shorts) uploads, even vertical phone videos.
  // For videos on the connected channel YouTube shares the real file size, so use that.
  const real = await realAspectRatio(id).catch(() => null);
  if (real) info.aspectRatio = real;
  return info;
}

/** Real width/height of an uploaded file (owner-only data), corrected for phone rotation. */
async function realAspectRatio(id) {
  if (!getSetting(TOKEN_KEY)) return null;
  const r = await fetchJson(`https://www.googleapis.com/youtube/v3/videos?part=fileDetails&id=${id}`, {
    headers: { Authorization: `Bearer ${await accessToken()}` },
  });
  const s = r.ok && r.body.items?.[0]?.fileDetails?.videoStreams?.[0];
  if (!s?.widthPixels || !s?.heightPixels) return null;
  const turned = s.rotation === 'clockwise' || s.rotation === 'counterClockwise';
  return snapRatio(turned ? s.heightPixels / s.widthPixels : s.widthPixels / s.heightPixels);
}

async function videoDetails(id) {
  const q = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id=${id}`;
  if (getSetting(TOKEN_KEY)) {
    const r = await fetchJson(q, { headers: { Authorization: `Bearer ${await accessToken()}` } });
    if (r.ok && r.body.items?.[0]) return r.body.items[0];
  }
  if (config.youtube.apiKey) {
    const r = await fetchJson(`${q}&key=${config.youtube.apiKey}`);
    if (r.ok) return r.body.items?.[0] ?? null;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Upload-from-website: OAuth connection to the channel + resumable upload */
/* ------------------------------------------------------------------ */

const SCOPE = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';
const TOKEN_KEY = 'youtube_refresh_token';
const redirectUri = () => `${config.publicUrl}/api/admin/youtube/oauth/callback`;

export const youtubeUploadConfigured = () => Boolean(config.youtube.clientId && config.youtube.clientSecret);

export function youtubeStatus() {
  return {
    configured: youtubeUploadConfigured(),
    connected: Boolean(getSetting(TOKEN_KEY)),
    channelTitle: getSetting('youtube_channel_title'),
    redirectUri: redirectUri(),
  };
}

export function youtubeAuthUrl(state) {
  const p = new URLSearchParams({
    client_id: config.youtube.clientId,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function tokenRequest(params) {
  const r = await fetchJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.youtube.clientId, client_secret: config.youtube.clientSecret, ...params }),
  });
  if (!r.ok) throw new HttpError(502, `Google rejected the request: ${r.body.error_description || r.body.error || r.status}`);
  return r.body;
}

export async function youtubeHandleCallback(code) {
  const t = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri() });
  if (!t.refresh_token) throw new HttpError(502, 'Google did not return a refresh token. Remove the app from your Google account permissions and connect again.');
  setSetting(TOKEN_KEY, encrypt(t.refresh_token));
  const ch = await fetchJson('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
    headers: { Authorization: `Bearer ${t.access_token}` },
  }).catch(() => null);
  const title = ch?.body?.items?.[0]?.snippet?.title;
  if (title) setSetting('youtube_channel_title', title);
}

export function youtubeDisconnect() {
  deleteSetting(TOKEN_KEY);
  deleteSetting('youtube_channel_title');
}

async function accessToken() {
  const stored = getSetting(TOKEN_KEY);
  if (!stored) throw badRequest('Connect your YouTube channel first (Studio → Settings).');
  const t = await tokenRequest({ refresh_token: decrypt(stored), grant_type: 'refresh_token' });
  return t.access_token;
}

/**
 * Uploads a local file to YouTube as *unlisted* using the resumable protocol,
 * streaming from disk so large videos never sit in memory.
 */
export async function uploadToYouTube({ filePath, mimeType, title, description }) {
  const token = await accessToken();
  const size = fs.statSync(filePath).size;
  const init = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(size),
        'X-Upload-Content-Type': mimeType || 'video/*',
      },
      body: JSON.stringify({
        snippet: { title: title.slice(0, 100), description: description || '', categoryId: '27' },
        status: { privacyStatus: 'unlisted', embeddable: true, selfDeclaredMadeForKids: false },
      }),
    },
  );
  if (!init.ok) throw new HttpError(502, `YouTube refused the upload (${init.status}): ${await init.text()}`);
  const location = init.headers.get('location');

  const put = await fetch(location, {
    method: 'PUT',
    headers: { 'Content-Length': String(size), 'Content-Type': mimeType || 'video/*' },
    body: fs.createReadStream(filePath),
    duplex: 'half',
  });
  const body = await put.json().catch(() => ({}));
  if (!put.ok) throw new HttpError(502, `YouTube upload failed (${put.status}): ${body.error?.message || ''}`);
  return { youtubeId: body.id, privacyStatus: body.status?.privacyStatus };
}

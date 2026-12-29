// Classroom Bulk Downloader: MV3 service worker (classic script, so importScripts is used).
if (typeof importScripts === 'function') {
  importScripts('../utils/urls.js', '../utils/naming.js', '../utils/generators.js', '../utils/storage.js');
}

const LOG = (...args) => console.log('[ClassroomDL]', ...args);
const jobs = new Map();
const pendingById = new Map();   // downloadId -> { path }
const pendingByUrl = new Map();  // url -> { path }, used before the downloadId is known
const waiters = new Map();       // downloadId -> settle(errorOrNull)
let jobSeq = 0;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const clampInt = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const MIME_EXT = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/zip': 'zip',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'text/plain': 'txt',
  'text/csv': 'csv'
};

// ---------- Setup ----------

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'cdl-page',
      title: 'Download all Classroom attachments here',
      contexts: ['page'],
      documentUrlPatterns: ['https://classroom.google.com/*']
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'cdl-page' && tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'quickDownload' }).catch(() => {});
  }
});

chrome.commands.onCommand.addListener(async cmd => {
  if (cmd !== 'download-classroom-attachments') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'quickDownload' }).catch(() => {});
});

// ---------- Filename control and completion tracking ----------

// Must answer synchronously. Overrides any server-provided name so the folder path always holds.
// Firefox has no onDeterminingFilename; there the filename passed to downloads.download is used directly.
if (chrome.downloads.onDeterminingFilename) {
  chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
    const entry = pendingById.get(item.id) || pendingByUrl.get(item.finalUrl) || pendingByUrl.get(item.url);
    if (!entry) return false;
    suggest({ filename: entry.path, conflictAction: 'uniquify' });
    return false;
  });
}

chrome.downloads.onChanged.addListener(delta => {
  const settle = waiters.get(delta.id);
  if (!settle || !delta.state) return;
  if (delta.state.current === 'complete') settle(null);
  else if (delta.state.current === 'interrupted') settle(delta.error?.current || 'interrupted');
});

function waitForDownload(id) {
  return new Promise(resolve => {
    const settle = err => { if (waiters.delete(id)) resolve(err); };
    waiters.set(id, settle);
    // Catch downloads that finished before the listener was attached.
    chrome.downloads.search({ id }, items => {
      const it = items && items[0];
      if (it && it.state !== 'in_progress') settle(it.state === 'complete' ? null : (it.error || 'interrupted'));
    });
  });
}

async function startDownload(url, path) {
  pendingByUrl.set(url, { path });
  try {
    const id = await chrome.downloads.download({ url, filename: path, conflictAction: 'uniquify', saveAs: false });
    pendingById.set(id, { path });
    const err = await waitForDownload(id);
    pendingById.delete(id);
    if (err) throw Object.assign(new Error(err), { reason: err });
    return path;
  } finally {
    pendingByUrl.delete(url);
  }
}

// ---------- Fetch guards: interstitials, login walls, size ----------

function virusScanConfirmUrl(html, base) {
  if (!/confirm|uuid|download-form|can.t scan/i.test(html)) return null;
  const form = html.match(/<form[^>]*action="([^"]+)"/i);
  if (!form) return null;
  const target = new URL(form[1].replace(/&amp;/g, '&'), base);
  if (!/(^|\.)google\.com$|(^|\.)googleusercontent\.com$/.test(target.hostname)) return null;
  for (const tag of html.match(/<input[^>]*>/gi) || []) {
    const n = tag.match(/name="([^"]+)"/i);
    const v = tag.match(/value="([^"]*)"/i);
    if (n) target.searchParams.set(n[1], (v ? v[1] : '').replace(/&amp;/g, '&'));
  }
  return target.toString();
}

// Reads headers, then cancels the body so large files are not pulled twice.
async function probe(url, depth = 0) {
  const res = await fetch(url, { credentials: 'include', redirect: 'follow' });
  const type = (res.headers.get('content-type') || '').toLowerCase();
  if (type.includes('text/html')) {
    const html = (await res.text()).slice(0, 300000);
    const next = depth < 2 ? virusScanConfirmUrl(html, res.url || url) : null;
    if (next) return probe(next, depth + 1);
    const loginWall = /accounts\.google\.com/.test(res.url || '');
    throw Object.assign(new Error('restricted'), {
      reason: loginWall
        ? 'sign-in needed for this account (check the Google account in the URL)'
        : 'view-only or restricted (tap Open to check it in Drive)'
    });
  }
  const length = Number(res.headers.get('content-length') || 0);
  const disposition = res.headers.get('content-disposition') || '';
  try { await res.body?.cancel(); } catch (_) {}
  return { url: res.url || url, length, disposition, type };
}

function nameFromDisposition(d) {
  if (!d) return '';
  const star = d.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (star) { try { return decodeURIComponent(star[1].trim().replace(/"/g, '')); } catch (_) {} }
  const plain = d.match(/filename\s*=\s*"?([^";]+)"?/i);
  return plain ? plain[1].trim() : '';
}

const exportFormat = (kind, s) =>
  kind === 'gdoc' ? s.formats.doc
    : kind === 'gsheet' ? s.formats.sheet
      : kind === 'gslide' ? s.formats.slide
        : 'png';

const reasonOf = e => e?.reason || (e instanceof TypeError ? 'network error' : (e?.message || 'failed'));

// ---------- Per-item download ----------

async function downloadOne(job, item) {
  const s = job.settings;
  const google = CDL.isGoogleFile(item.kind);
  let ext = '';
  let baseName = item.title;
  let url;
  if (google) {
    ext = exportFormat(item.kind, s);
    url = CDL.exportUrl(item.kind, item.driveId, ext, item.authuser);
  } else {
    url = CDL.directDriveUrl(item.driveId, item.authuser);
  }

  const probed = await probe(url);
  if (s.maxMB > 0 && probed.length > s.maxMB * 1024 * 1024) {
    throw Object.assign(new Error('too large'), { reason: `over ${s.maxMB} MB limit` });
  }

  if (!google) {
    const named = nameFromDisposition(probed.disposition);
    if (named) baseName = named;
    const dot = baseName.lastIndexOf('.');
    if (dot > 0 && dot < baseName.length - 1) {
      ext = baseName.slice(dot + 1);
      baseName = baseName.slice(0, dot);
    } else {
      ext = MIME_EXT[probed.type.split(';')[0].trim()] || 'bin';
    }
  }
  ext = (ext || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 10).toLowerCase() || 'bin';

  let fileName;
  if (s.renameFiles) {
    const base = CDL.applyTemplate(s.template, {
      Index: String(item.index).padStart(2, '0'),
      OriginalName: baseName,
      CourseName: job.ctx.courseName,
      AssignmentTitle: job.ctx.title,
      Topic: job.ctx.topic || '',
      DueDate: job.ctx.dueDate || ''
    });
    fileName = CDL.sanitizeFilename(`${base}.${ext}`);
  } else {
    fileName = CDL.sanitizeFilename(`${baseName}.${ext}`);
  }
  return startDownload(probed.url, [...job.folder, fileName].join('/'));
}

// ---------- Job queue ----------

function emit(job) {
  const state = {
    jobId: job.id,
    total: job.total,
    done: job.done.length,
    failed: job.failed.length,
    skipped: job.skipped,
    current: job.current,
    paused: job.paused,
    cancelled: job.cancelled,
    finished: !job.running && job.queue.length === 0 && job.active === 0,
    failures: job.errors.slice(-5)
  };
  chrome.tabs.sendMessage(job.tabId, { type: 'jobUpdate', state }).catch(() => {});
}

async function worker(job) {
  while (!job.cancelled) {
    if (job.paused) { await sleep(300); continue; }
    const item = job.queue.shift();
    if (!item) break;
    job.active++;
    job.current = item.title;
    emit(job);
    try {
      const path = await downloadOne(job, item);
      job.done.push({ title: item.title, path, key: item.key });
      await CDL.Storage.recordFiles(job.ctx.assignmentKey, [{ fileKey: item.key, path, title: item.title }]);
      LOG('saved', path);
    } catch (e) {
      const reason = reasonOf(e);
      LOG('failed', item.title, reason);
      job.failed.push({ ...item, reason });
      job.errors.push({ key: item.key, title: item.title, reason, url: item.url });
    } finally {
      job.active--;
      emit(job);
    }
  }
}

async function runJob(job) {
  if (job.running) return;
  job.running = true;
  const conc = clampInt(job.settings.concurrency, 1, 5, 2);
  try {
    while (!job.cancelled && job.queue.length) {
      await Promise.all(Array.from({ length: conc }, () => worker(job)));
    }
  } finally {
    job.running = false;
  }
  if (!job.cancelled && !job.artifactsDone) {
    job.artifactsDone = true;
    try {
      await writeArtifacts(job);
    } catch (e) {
      job.errors.push({ title: 'Notes files', reason: reasonOf(e) });
    }
  }
  emit(job);
}

async function writeArtifacts(job) {
  const a = job.settings.artifacts;
  const dir = job.folder.join('/');
  const files = job.done.map(d => ({ title: d.title, path: d.path }));
  if (a.instructions) {
    await saveText(`${dir}/Instructions.html`, CDL.buildInstructionsHtml(job.ctx, files, job.links), 'text/html');
  }
  if (a.links && job.links.length) {
    await saveText(`${dir}/Links.html`, CDL.buildLinksHtml(job.links), 'text/html');
  }
  if (a.linksTxt && job.links.length) {
    await saveText(`${dir}/Links.txt`, CDL.buildLinksTxt(job.links), 'text/plain');
  }
  if (a.feedbackFile && job.ctx.feedbackText) {
    await saveText(`${dir}/Feedback.txt`, job.ctx.feedbackText, 'text/plain');
  }
}

// Small text artifacts go through data: URLs, which chrome.downloads accepts from a service worker.
async function saveText(path, text, mime) {
  const url = `data:${mime};charset=utf-8,${encodeURIComponent(text)}`;
  const id = await chrome.downloads.download({ url, filename: path, conflictAction: 'uniquify', saveAs: false });
  const err = await waitForDownload(id);
  if (err) throw new Error(`could not save ${path.split('/').pop()}: ${err}`);
}

async function startJob(msg) {
  const settings = await CDL.Storage.getSettings();
  const ctx = msg.ctx || {};
  const known = await CDL.Storage.allKnownKeys();
  let selected = Array.isArray(msg.items) ? msg.items : [];
  let skipped = 0;
  if (settings.skipDownloaded && !msg.includeDownloaded) {
    selected = selected.filter(i => {
      const hit = CDL.isDownloadable(i.kind) && known.has(i.key);
      if (hit) skipped++;
      return !hit;
    });
  }
  const files = selected.filter(i => CDL.isDownloadable(i.kind));
  const links = selected.filter(i => !CDL.isDownloadable(i.kind));
  const parts = [settings.rootName, ctx.courseName];
  if (settings.topicFolder && ctx.topic) parts.push(ctx.topic);
  parts.push(ctx.title);
  const folder = parts.map(v => CDL.sanitizeSegment(v));
  const id = `${++jobSeq}-${Date.now()}`;
  const job = {
    id, tabId: msg.tabId, ctx, settings, folder, links,
    queue: files.map((item, i) => ({ ...item, index: i + 1 })),
    done: [], failed: [], errors: [],
    running: false, paused: false, cancelled: false,
    active: 0, current: '', total: files.length, skipped, artifactsDone: false
  };
  jobs.set(id, job);
  LOG('job', id, 'files', files.length, 'links', links.length, 'skipped', skipped);
  runJob(job);
  return { jobId: id, total: files.length, skipped };
}

function control(jobId, action) {
  const job = jobs.get(jobId);
  if (!job) return;
  if (action === 'pause') job.paused = true;
  else if (action === 'resume') job.paused = false;
  else if (action === 'cancel') {
    job.cancelled = true;
    job.paused = false;
    job.queue.length = 0;
  } else if (action === 'retryFailed') {
    const failed = job.failed.splice(0);
    if (failed.length) {
      const retryKeys = new Set(failed.map(item => item.key));
      job.errors = job.errors.filter(error => !retryKeys.has(error.key));
      job.queue.push(...failed);
      job.artifactsDone = false;
    }
    runJob(job);
  }
  emit(job);
}

// ---------- Messages from content script and popup ----------

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg.type) {
      case 'startJob':
        sendResponse(await startJob({ ...msg, tabId: sender.tab?.id }));
        break;
      case 'control':
        control(msg.jobId, msg.action);
        sendResponse({ ok: true });
        break;
      case 'getKnown':
        sendResponse({ keys: [...(await CDL.Storage.allKnownKeys())] });
        break;
      case 'openTab':
        if (/^https?:\/\//i.test(msg.url || '')) await chrome.tabs.create({ url: msg.url });
        sendResponse({ ok: true });
        break;
      default:
        sendResponse({ error: 'unknown message' });
    }
  })().catch(err => sendResponse({ error: err.message || String(err) }));
  return true;
});

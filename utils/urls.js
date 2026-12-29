globalThis.CDL = globalThis.CDL || {};
(function () {
  const DOWNLOADABLE = new Set(['drive-file', 'gdoc', 'gsheet', 'gslide', 'gdraw']);
  CDL.isDownloadable = kind => DOWNLOADABLE.has(kind);
  CDL.isGoogleFile = kind => ['gdoc', 'gsheet', 'gslide', 'gdraw'].includes(kind);

  // Reads /u/N/ account index and the page type from a Classroom URL.
  CDL.parseRoute = function (href) {
    let u;
    try { u = new URL(href); } catch (_) { return { type: 'other', authuser: '0' }; }
    if (u.hostname !== 'classroom.google.com') return { type: 'other', authuser: '0' };
    const m = u.pathname.match(/^(?:\/u\/(\d+))?\/c\/([^/]+)(?:\/([am])\/([^/]+))?/);
    if (!m) return { type: 'other', authuser: '0' };
    const seg = m[3];
    const type = seg === 'a' ? 'assignment' : seg === 'm' ? 'material' : 'stream';
    return { type, authuser: m[1] || u.searchParams.get('authuser') || '0', courseId: m[2], itemId: m[4] || '' };
  };

  // Sets exactly one authuser param and removes any /u/N/ path segment.
  CDL.withAuthuser = function (url, authuser) {
    if (!authuser) return url;
    const u = new URL(url);
    u.pathname = u.pathname.replace(/^\/u\/\d+(?=\/)/, '');
    u.searchParams.set('authuser', String(authuser));
    return u.toString();
  };

  CDL.directDriveUrl = (id, authuser) =>
    CDL.withAuthuser(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`, authuser);

  // Google Workspace export URLs. Slides and Drawings use /export/<fmt>, Docs and Sheets use ?format=.
  CDL.exportUrl = function (kind, id, format, authuser) {
    const base = {
      gdoc: 'https://docs.google.com/document/d/',
      gsheet: 'https://docs.google.com/spreadsheets/d/',
      gslide: 'https://docs.google.com/presentation/d/',
      gdraw: 'https://docs.google.com/drawings/d/'
    }[kind];
    const url = (kind === 'gslide' || kind === 'gdraw')
      ? `${base}${id}/export/${format}`
      : `${base}${id}/export?format=${format}`;
    return CDL.withAuthuser(url, authuser);
  };

  CDL.classifyUrl = function (href) {
    let u;
    try { u = new URL(href); } catch (_) { return { kind: 'invalid' }; }
    const host = u.hostname;
    const path = u.pathname.replace(/^\/u\/\d+(?=\/)/, '');
    if (host === 'classroom.google.com') return { kind: 'internal' };
    if (host === 'docs.google.com') {
      const m = path.match(/^\/(document|spreadsheets|presentation|drawings)\/d\/([\w-]{10,})/);
      if (m) return { kind: { document: 'gdoc', spreadsheets: 'gsheet', presentation: 'gslide', drawings: 'gdraw' }[m[1]], id: m[2] };
    }
    if (host === 'drive.google.com') {
      const f = path.match(/^\/file\/d\/([\w-]{10,})/);
      if (f) return { kind: 'drive-file', id: f[1] };
      const d = path.match(/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,})/);
      if (d) return { kind: 'drive-folder', id: d[1] };
    }
    const qid = u.searchParams.get('id');
    if ((host === 'drive.google.com' || host === 'drive.usercontent.google.com') && qid) {
      return { kind: 'drive-file', id: qid };
    }
    if (/(^|\.)youtube\.com$|^youtu\.be$/.test(host)) return { kind: 'video' };
    return { kind: 'link' };
  };
})();

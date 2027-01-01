globalThis.CDL = globalThis.CDL || {};
(function () {
  if (globalThis.__cdlInstalled) return;
  globalThis.__cdlInstalled = true;

  const KIND_LABEL = { 'drive-file': 'File', gdoc: 'Doc', gsheet: 'Sheet', gslide: 'Slides', gdraw: 'Drawing', 'drive-folder': 'Folder', video: 'Video', link: 'Link' };

  const supported = () => ['assignment', 'material'].includes(CDL.parseRoute(location.href).type);
  const sendMsg = msg => chrome.runtime.sendMessage(msg).catch(() => null);

  async function knownSet() {
    const r = await sendMsg({ type: 'getKnown' });
    return new Set(r?.keys || []);
  }

  function badgesFor(item, known) {
    const badges = [{ text: KIND_LABEL[item.kind] || 'Link' }];
    if (CDL.isDownloadable(item.kind)) {
      badges.push(known.has(item.key) ? { text: 'Downloaded', done: true } : { text: 'New' });
    }
    return badges;
  }

  async function start(ctx, items, includeDownloaded) {
    const reply = await sendMsg({ type: 'startJob', ctx, items, includeDownloaded });
    if (!reply || reply.error) {
      CDL.UI.toast({
        total: 0, done: 0, failed: 1, current: '', paused: false, cancelled: false, finished: true,
        failures: [{ title: 'Start', reason: reply?.error || 'extension did not respond' }]
      }, () => {});
    }
  }

  // One-click: category defaults from settings, skips files already downloaded.
  async function quick() {
    const { ctx, items } = CDL.scrape();
    const s = await CDL.Storage.getSettings();
    await start(ctx, items.filter(i => s.categories[i.category]), false);
  }

  // Dialog: tick individual files. Already-downloaded files start unticked.
  async function select() {
    const { ctx, items } = CDL.scrape();
    const s = await CDL.Storage.getSettings();
    const known = await knownSet();
    const view = items.map(i => {
      const isKnown = CDL.isDownloadable(i.kind) && known.has(i.key);
      return {
        ...i,
        defaultOn: !!s.categories[i.category] && !isKnown,
        badges: badgesFor(i, known)
      };
    });
    CDL.UI.openModal(view, { onStart: ({ items: chosen, includeDownloaded }) => start(ctx, chosen, includeDownloaded) });
  }

  let seq = 0;
  async function refresh() {
    const mine = ++seq;
    if (!supported()) { CDL.UI.hideButton(); return; }
    const { ctx, items } = CDL.scrape();
    if (!items.length) { CDL.UI.hideButton(); return; }
    const known = await knownSet();
    const s = await CDL.Storage.getSettings();
    if (mine !== seq) return;
    CDL.Sound.enabled = s.clickSound;
    const fresh = items.filter(i => CDL.isDownloadable(i.kind) && !known.has(i.key)).length;
    const label = fresh ? `Download attachments · ${fresh} new` : 'Download attachments';
    CDL.UI.showButton({ label, onQuick: quick, onSelect: select });
  }

  let debounce = null;
  const schedule = () => { clearTimeout(debounce); debounce = setTimeout(refresh, 500); };

  // Classroom is an SPA. Poll the URL because history patches made in this isolated world never see page navigation.
  let lastHref = location.href;
  setInterval(() => {
    if (location.href !== lastHref) {
      lastHref = location.href;
      CDL.UI.hideButton();
      schedule();
    }
  }, 700);
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  setInterval(schedule, 3000);

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'jobUpdate') {
      const jobId = msg.state.jobId;
      CDL.UI.toast(msg.state, action => sendMsg({ type: 'control', jobId, action }));
      return false;
    }
    if (msg.type === 'quickDownload') {
      const ok = supported();
      if (ok) quick();
      sendResponse({ ok });
      return false;
    }
    if (msg.type === 'debugSnapshot') {
      sendResponse(CDL.debugSnapshot());
      return false;
    }
    return false;
  });

  schedule();
  console.log('[ClassroomDL] content script ready');
})();

globalThis.CDL = globalThis.CDL || {};
(function () {
  CDL.DEFAULT_SETTINGS = {
    formats: { doc: 'docx', sheet: 'xlsx', slide: 'pptx' },
    categories: { material: true, work: false, feedback: false, inline: true },
    artifacts: { instructions: true, links: true, linksTxt: false, feedbackFile: true },
    concurrency: 2,
    maxMB: 50,
    rootName: 'Google Classroom',
    renameFiles: false,
    template: '{Index}_{OriginalName}',
    topicFolder: true,
    skipDownloaded: true,
    clickSound: true
  };

  CDL.mergeSettings = function (saved) {
    const d = CDL.DEFAULT_SETTINGS;
    const s = saved || {};
    return {
      ...d, ...s,
      formats: { ...d.formats, ...(s.formats || {}) },
      categories: { ...d.categories, ...(s.categories || {}) },
      artifacts: { ...d.artifacts, ...(s.artifacts || {}) }
    };
  };

  // History: { [assignmentKey]: { [fileKey]: { ts, path, title } } }, fileKey = "drive:<id>" or "url:<href>".
  let chain = Promise.resolve();
  const maxTs = bucket => Math.max(0, ...Object.values(bucket).map(v => v.ts || 0));

  CDL.Storage = {
    async getSettings() {
      const r = await chrome.storage.local.get('settings');
      return CDL.mergeSettings(r.settings);
    },
    async saveSettings(settings) {
      await chrome.storage.local.set({ settings });
    },
    async getHistory() {
      const r = await chrome.storage.local.get('history');
      return r.history || {};
    },
    // Every file key downloaded from ANY assignment. This is what stops re-downloads.
    async allKnownKeys() {
      const h = await this.getHistory();
      const out = new Set();
      for (const bucket of Object.values(h)) for (const k of Object.keys(bucket)) out.add(k);
      return out;
    },
    recordFiles(assignmentKey, entries) {
      chain = chain.then(async () => {
        const h = await this.getHistory();
        const bucket = h[assignmentKey] || {};
        const now = Date.now();
        for (const e of entries) bucket[e.fileKey] = { ts: now, path: e.path, title: e.title };
        h[assignmentKey] = bucket;
        const keys = Object.keys(h);
        if (keys.length > 300) {
          keys.sort((a, b) => maxTs(h[a]) - maxTs(h[b]));
          for (const k of keys.slice(0, keys.length - 300)) delete h[k];
        }
        await chrome.storage.local.set({ history: h });
      }).catch(err => console.warn('[ClassroomDL] history write failed', err));
      return chain;
    },
    async clearHistory() {
      await chrome.storage.local.remove('history');
    }
  };
})();

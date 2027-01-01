(async function () {
  const $ = id => document.getElementById(id);
  const flash = msg => {
    $('status').textContent = msg;
    setTimeout(() => { if ($('status').textContent === msg) $('status').textContent = ''; }, 2500);
  };
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const SAMPLE = { Index: '01', OriginalName: 'Lecture 3', CourseName: 'Biology', AssignmentTitle: 'Lab report', Topic: 'Cells', DueDate: '2026-12-01' };

  const s = await CDL.Storage.getSettings();
  $('fmtDoc').value = s.formats.doc;
  $('fmtSheet').value = s.formats.sheet;
  $('fmtSlide').value = s.formats.slide;
  $('concurrency').value = s.concurrency;
  $('maxMB').value = s.maxMB;
  $('rootName').value = s.rootName;
  $('topicFolder').checked = s.topicFolder;
  $('skipDownloaded').checked = s.skipDownloaded;
  $('clickSound').checked = s.clickSound;
  $('renameFiles').checked = s.renameFiles;
  $('template').value = s.template;
  $('catMaterial').checked = s.categories.material;
  $('catWork').checked = s.categories.work;
  $('catFeedback').checked = s.categories.feedback;
  $('catInline').checked = s.categories.inline;
  $('artInstructions').checked = s.artifacts.instructions;
  $('artLinks').checked = s.artifacts.links;
  $('artLinksTxt').checked = s.artifacts.linksTxt;
  $('artFeedback').checked = s.artifacts.feedbackFile;

  const syncTemplateState = () => {
    $('template').disabled = !$('renameFiles').checked;
    const name = CDL.applyTemplate($('template').value || s.template, SAMPLE) + '.pdf';
    $('preview').textContent = $('renameFiles').checked ? CDL.sanitizeFilename(name) : 'original file name kept';
  };
  $('renameFiles').addEventListener('change', syncTemplateState);
  $('template').addEventListener('input', syncTemplateState);
  syncTemplateState();

  document.querySelectorAll('.tab').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.panel').forEach(p => { p.hidden = p.id !== btn.dataset.panel; });
  }));

  $('save').addEventListener('click', async () => {
    const next = CDL.mergeSettings({
      formats: { doc: $('fmtDoc').value, sheet: $('fmtSheet').value, slide: $('fmtSlide').value },
      categories: {
        material: $('catMaterial').checked,
        work: $('catWork').checked,
        feedback: $('catFeedback').checked,
        inline: $('catInline').checked
      },
      artifacts: {
        instructions: $('artInstructions').checked,
        links: $('artLinks').checked,
        linksTxt: $('artLinksTxt').checked,
        feedbackFile: $('artFeedback').checked
      },
      concurrency: clamp(Number($('concurrency').value) || 2, 1, 5),
      maxMB: Math.max(0, Number($('maxMB').value) || 0),
      rootName: $('rootName').value.trim() || 'Google Classroom',
      topicFolder: $('topicFolder').checked,
      skipDownloaded: $('skipDownloaded').checked,
      clickSound: $('clickSound').checked,
      renameFiles: $('renameFiles').checked,
      template: $('template').value.trim() || '{Index}_{OriginalName}'
    });
    await CDL.Storage.saveSettings(next);
    flash('Saved');
  });

  async function activeTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  $('downloadCurrent').addEventListener('click', async () => {
    try {
      const tab = await activeTab();
      const r = await chrome.tabs.sendMessage(tab.id, { type: 'quickDownload' });
      flash(r?.ok ? 'Download started' : 'Open a Classroom assignment first');
    } catch (_) {
      flash('Open a Classroom assignment first');
    }
  });

  $('debug').addEventListener('click', async () => {
    try {
      const tab = await activeTab();
      const snap = await chrome.tabs.sendMessage(tab.id, { type: 'debugSnapshot' });
      const text = JSON.stringify(snap, null, 2);
      $('debugOut').textContent = text;
      await navigator.clipboard.writeText(text).catch(() => {});
      flash('Snapshot copied');
    } catch (_) {
      flash('Open a Classroom page first');
    }
  });

  async function renderHistory() {
    const h = await CDL.Storage.getHistory();
    const list = $('history');
    list.replaceChildren();
    const rows = Object.values(h).flatMap(files => Object.values(files)).sort((a, b) => b.ts - a.ts).slice(0, 50);
    if (!rows.length) {
      const li = document.createElement('li');
      li.textContent = 'No downloads yet.';
      list.append(li);
      return;
    }
    for (const r of rows) {
      const li = document.createElement('li');
      li.textContent = `${new Date(r.ts).toLocaleString()} - ${r.path}`;
      list.append(li);
    }
  }

  $('clearHistory').addEventListener('click', async () => {
    await CDL.Storage.clearHistory();
    await renderHistory();
    flash('History cleared');
  });

  renderHistory();
})();

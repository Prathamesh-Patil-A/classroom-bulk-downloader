globalThis.CDL = globalThis.CDL || {};
(function () {
  // Cozy theme: cream paper cards, chunky brown outlines, honey buttons, mint confirm.
  const CSS = `
    .wrap{position:fixed;right:18px;bottom:18px;z-index:2147483647;font-family:"Nunito","Trebuchet MS",ui-rounded,system-ui,sans-serif;color:#5A3A22;display:flex;flex-direction:column;align-items:flex-end;gap:10px}
    .split{display:flex;gap:6px}
    .btn{font:inherit;font-weight:800;color:#5A3A22;background:#F7C873;border:3px solid #6B4423;border-radius:999px;padding:8px 16px;box-shadow:0 4px 0 #6B4423;cursor:pointer}
    .btn:active{transform:translateY(3px);box-shadow:0 1px 0 #6B4423}
    .btn.go{background:#9BD9A0}
    .btn.ghost{background:#FFF4E3}
    .link{font:inherit;font-size:12px;font-weight:800;color:#6B4423;background:#FFFBF3;border:2px solid #C98B52;border-radius:999px;padding:1px 8px;cursor:pointer;white-space:nowrap}
    .card,.panel{background:#FFF4E3;border:3px solid #6B4423;border-radius:18px;box-shadow:0 6px 0 #C98B52;color:#5A3A22}
    .card{padding:12px 14px;width:320px;max-height:60vh;overflow:auto}
    .title,.ptitle{font-weight:800;font-size:15px;color:#6B4423}
    .sub{font-size:12px;opacity:.8;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .err{color:#B5452E;font-size:12px;margin-top:6px;display:flex;align-items:center;gap:6px}
    .err span{flex:1}
    .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
    .overlay{position:fixed;inset:0;background:rgba(107,68,35,.35);display:flex;align-items:center;justify-content:center;z-index:2147483647;font-family:"Nunito","Trebuchet MS",ui-rounded,system-ui,sans-serif}
    .panel{padding:18px;width:min(560px,92vw);max-height:80vh;display:flex;flex-direction:column;box-shadow:0 8px 0 #C98B52}
    .ptitle{font-size:19px;margin-bottom:10px}
    .list{overflow:auto;flex:1;background:#FFFBF3;border:2px dashed #D9B98A;border-radius:12px;padding:6px}
    .item{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:10px}
    .item:hover{background:#FCEBCB}
    .item input,.opt input{accent-color:#D9894A;width:16px;height:16px}
    .name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
    .badge{font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;background:#F9E2B8;border:2px solid #C98B52;white-space:nowrap}
    .badge.dl{background:#CDEBC9;border-color:#6DB47A}
    .opt{display:block;margin-top:10px;font-weight:600}
  `;
  const FONT = '"Nunito","Trebuchet MS",ui-rounded,system-ui,sans-serif';

  let host = null, root = null, wrap = null, btnSlot = null, toastSlot = null, overlay = null;
  const doneSounded = new Set();

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const button = (label, onClick, cls = 'btn') => {
    const b = el('button', cls, label);
    b.addEventListener('click', onClick);
    return b;
  };
  const openUrl = url => chrome.runtime.sendMessage({ type: 'openTab', url }).catch(() => {});

  // Click and done sounds are synthesized with WebAudio, so no audio file is needed.
  let audio = null;
  function tone(freq, dur, type, vol, slideTo) {
    if (!CDL.Sound.enabled) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime;
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(audio.destination);
      o.start(t);
      o.stop(t + dur + 0.03);
    } catch (_) {}
  }
  CDL.Sound = {
    enabled: true,
    click() { tone(900, 0.07, 'sine', 0.10, 560); },
    done() {
      tone(660, 0.14, 'triangle', 0.10);
      setTimeout(() => tone(990, 0.22, 'triangle', 0.10), 130);
    }
  };

  function ensure() {
    if (host && host.isConnected && root) return;
    host = document.createElement('div');
    host.id = 'cdl-host';
    document.documentElement.appendChild(host);
    root = host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];
    wrap = el('div', 'wrap');
    toastSlot = el('div');
    btnSlot = el('div');
    wrap.append(toastSlot, btnSlot);
    root.append(wrap);
  }

  // Shown only when the current page has attachments or links.
  function showButton({ label, onQuick, onSelect }) {
    ensure();
    btnSlot.replaceChildren();
    const split = el('div', 'split');
    split.append(button(label, () => { CDL.Sound.click(); onQuick(); }));
    const caret = button('▾', () => { CDL.Sound.click(); onSelect(); }, 'btn ghost');
    caret.title = 'Choose files';
    split.append(caret);
    btnSlot.append(split);
  }

  function hideButton() {
    btnSlot?.replaceChildren();
  }

  function closeModal() {
    overlay?.remove();
    overlay = null;
  }

  // items: [{ title, kind, url, defaultOn, badges: [{ text, done }] }]
  function openModal(items, { onStart }) {
    ensure();
    closeModal();
    overlay = el('div', 'overlay');
    const panel = el('div', 'panel');
    panel.append(el('div', 'ptitle', 'Choose files'));

    const list = el('div', 'list');
    const rows = items.map(it => {
      const label = el('label', 'item');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = !!it.defaultOn;
      label.append(cb, el('span', 'name', it.title));
      for (const b of it.badges || []) label.append(el('span', b.done ? 'badge dl' : 'badge', b.text));
      if (it.kind === 'drive-folder' || it.kind === 'link') {
        label.append(button('Open', e => { e.preventDefault(); openUrl(it.url); }, 'link'));
      }
      list.append(label);
      return { cb, it };
    });

    const incl = el('label', 'opt');
    const inclCb = el('input');
    inclCb.type = 'checkbox';
    incl.append(inclCb, ' Include files I already downloaded');

    const actions = el('div', 'row');
    actions.append(
      button('Cancel', closeModal, 'btn ghost'),
      button('Download selected', () => {
        const chosen = rows.filter(r => r.cb.checked).map(r => r.it);
        closeModal();
        CDL.Sound.click();
        onStart({ items: chosen, includeDownloaded: inclCb.checked });
      }, 'btn go')
    );

    overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
    panel.append(list, incl, actions);
    overlay.append(panel);
    root.append(overlay);
  }

  function toast(state, onControl) {
    ensure();
    toastSlot.replaceChildren();
    const processed = state.done + state.failed;
    let headline;
    if (state.finished) {
      headline = state.cancelled
        ? 'Cancelled'
        : `Done: ${state.done} saved${state.failed ? `, ${state.failed} failed` : ''}${state.skipped ? `, ${state.skipped} skipped` : ''}`;
    } else if (state.paused) {
      headline = `Paused at ${processed} of ${state.total}`;
    } else {
      headline = `Downloading ${Math.min(processed + 1, state.total)} of ${state.total}...`;
    }

    const card = el('div', 'card');
    card.append(el('div', 'title', headline));
    if (state.current && !state.finished) card.append(el('div', 'sub', state.current));
    if (state.jobId && state.finished && !doneSounded.has(state.jobId)) {
      doneSounded.add(state.jobId);
      CDL.Sound.done();
    }
    for (const f of state.failures || []) {
      const line = el('div', 'err');
      line.append(el('span', `${f.title}: ${f.reason}`));
      if (f.url) line.append(button('Open', () => openUrl(f.url), 'link'));
      card.append(line);
    }

    const row = el('div', 'row');
    if (!state.finished && !state.cancelled) {
      row.append(button(state.paused ? 'Resume' : 'Pause', () => { CDL.Sound.click(); onControl(state.paused ? 'resume' : 'pause'); }));
      row.append(button('Cancel', () => onControl('cancel'), 'btn ghost'));
    } else if (state.failed && !state.cancelled) {
      row.append(button('Retry failed', () => { CDL.Sound.click(); onControl('retryFailed'); }, 'btn go'));
    }
    row.append(button('Close', () => toastSlot.replaceChildren(), 'btn ghost'));
    card.append(row);
    toastSlot.append(card);
  }

  CDL.UI = { showButton, hideButton, openModal, toast, FONT };
})();

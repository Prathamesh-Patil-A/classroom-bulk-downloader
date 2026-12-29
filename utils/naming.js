globalThis.CDL = globalThis.CDL || {};
(function () {
  const RESERVED = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\..*)?$/i;

  // One folder segment: strip characters illegal on Windows/macOS/Linux, control chars, trailing dots/spaces.
  CDL.sanitizeSegment = function (value, max = 120) {
    let out = String(value ?? '')
      .normalize('NFC')
      .replace(/[<>:"\/\\|?*\u0000-\u001F]/g, '_')
      .replace(/\s+/g, ' ')
      .replace(/_+/g, '_')
      .trim()
      .replace(/[. ]+$/, '');
    if (RESERVED.test(out)) out = '_' + out;
    out = out.slice(0, max).replace(/[. ]+$/, '');
    return out || 'untitled';
  };

  // A filename that keeps a short extension intact while sanitizing the base name.
  CDL.sanitizeFilename = function (name, max = 180) {
    const s = String(name ?? '');
    const dot = s.lastIndexOf('.');
    if (dot > 0 && dot < s.length - 1 && s.length - dot <= 11) {
      const ext = s.slice(dot + 1).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 10);
      const base = CDL.sanitizeSegment(s.slice(0, dot), max - ext.length - 1);
      return ext ? `${base}.${ext}` : base;
    }
    return CDL.sanitizeSegment(s, max);
  };

  // Replaces {Token} placeholders. Unknown tokens become empty strings.
  CDL.applyTemplate = function (template, vars) {
    return String(template || '').replace(/\{(\w+)\}/g, (_, key) => (vars[key] ?? ''));
  };
})();

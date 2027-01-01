globalThis.CDL = globalThis.CDL || {};
(function () {
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  CDL.escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ESC[c]);
  CDL.safeHref = url => (/^https?:\/\//i.test(url) ? CDL.escapeHtml(url) : '#');

  const list = (items, render) => (items.length ? items.map(render).join('\n') : '<li>None</li>');

  CDL.buildInstructionsHtml = function (ctx, files, links) {
    const e = CDL.escapeHtml;
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${e(ctx.title)}</title>
<style>
body{font:15px/1.5 system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;color:#202124}
pre{white-space:pre-wrap;background:#f1f3f4;padding:12px;border-radius:8px}
@media print{body{margin:0}}
</style></head><body>
<h1>${e(ctx.title)}</h1>
<p><strong>Course:</strong> ${e(ctx.courseName)}</p>
<p><strong>Source:</strong> <a href="${CDL.safeHref(ctx.url)}">${e(ctx.url)}</a></p>
<p><strong>Saved:</strong> ${e(new Date().toLocaleString())}</p>
<h2>Instructions</h2>
<pre>${e(ctx.description || '(none)')}</pre>
<h2>Files</h2>
<ul>${list(files, f => `<li>${e(f.title)} <small>(${e(String(f.path).split('/').pop())})</small></li>`)}</ul>
<h2>Links</h2>
<ul>${list(links, l => `<li><a href="${CDL.safeHref(l.url)}">${e(l.title)}</a></li>`)}</ul>
</body></html>`;
  };

  CDL.buildLinksHtml = function (links) {
    const e = CDL.escapeHtml;
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Links</title></head><body>
<h1>Links</h1>
<ul>${list(links, l => `<li><a href="${CDL.safeHref(l.url)}" target="_blank" rel="noopener noreferrer">${e(l.title)}</a> <small>${e(l.kind)}</small></li>`)}</ul>
</body></html>`;
  };

  CDL.buildLinksTxt = links => links.map(l => `${l.title}\n${l.url}`).join('\n\n');
})();

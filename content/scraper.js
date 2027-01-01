globalThis.CDL = globalThis.CDL || {};
(function () {
  const SKIP = 'nav, header, [role="navigation"], [role="banner"], [role="tablist"]';
  const FEEDBACK_RE = /feedback|returned|graded/i;

  function firstMatch(selectors, root = document) {
    for (const sel of selectors) {
      try { const el = root.querySelector(sel); if (el) return el; } catch (_) {}
    }
    return null;
  }

  function isVisible(el) {
    return el.getClientRects().length > 0 && !el.closest('[hidden], [aria-hidden="true"]');
  }

  function sectionLabel(el) {
    const sec = el.closest('section, [role="region"], [aria-label]');
    if (!sec) return '';
    return (sec.getAttribute('aria-label') || sec.querySelector('h2, h3')?.textContent || '').trim();
  }

  function categoryFor(a, descEl) {
    if (descEl && descEl.contains(a)) return 'inline';
    const label = sectionLabel(a);
    if (FEEDBACK_RE.test(label)) return 'feedback';
    if (/your work|submission|turned in/i.test(label)) return 'work';
    return 'material';
  }

  function pageInfo() {
    const parts = document.title.split(/\s[-–—]\s/).map(p => p.trim())
      .filter(p => p && !/^(google )?classroom$/i.test(p));
    const heading = firstMatch(CDL.SELECTORS.pageTitle)?.textContent?.trim();
    return {
      title: heading || parts[0] || 'Untitled',
      courseName: parts.length > 1 ? parts[parts.length - 1] : 'Course'
    };
  }

  function topicName(main) {
    const named = firstMatch(CDL.SELECTORS.topic, main);
    if (named) return (named.getAttribute('data-topic-name') || named.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    const link = main.querySelector('a[href*="/t/"]');
    return link ? link.textContent.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
  }

  // Grades, rubric and private comments live in feedback sections. Best-effort text capture.
  function feedbackText(main) {
    const parts = [];
    for (const sec of main.querySelectorAll('section, [role="region"], [aria-label]')) {
      const label = sec.getAttribute('aria-label') || sec.querySelector('h2, h3')?.textContent || '';
      if (!FEEDBACK_RE.test(label)) continue;
      const t = (sec.innerText || '').trim();
      if (t && !parts.some(p => p.includes(t))) parts.push(t);
      if (parts.length >= 3) break;
    }
    return parts.join('\n\n').slice(0, 8000);
  }

  function scrape() {
    const route = CDL.parseRoute(location.href);
    const main = firstMatch(CDL.SELECTORS.mainContent) || document.body;
    const descEl = firstMatch(CDL.SELECTORS.description, main);
    const { title, courseName } = pageInfo();
    const byKey = new Map();

    for (const a of main.querySelectorAll('a[href]')) {
      if (a.closest(SKIP)) continue;
      if (!isVisible(a)) continue;
      const href = a.href;
      if (!/^https?:/i.test(href)) continue;
      const cls = CDL.classifyUrl(href);
      if (cls.kind === 'internal' || cls.kind === 'invalid') continue;
      const key = cls.id ? 'drive:' + cls.id : 'url:' + href.split('#')[0];
      const label = (a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim();
      const existing = byKey.get(key);
      if (existing) {
        if (existing.title === existing.kind && label) existing.title = label;
        continue;
      }
      byKey.set(key, {
        key,
        url: href,
        kind: cls.kind,
        driveId: cls.id || '',
        title: label || cls.kind,
        category: categoryFor(a, descEl),
        authuser: route.authuser || '0'
      });
    }

    const ctx = {
      assignmentKey: `${route.courseId || 'c'}:${route.itemId || location.pathname}`,
      routeType: route.type,
      title,
      courseName,
      topic: topicName(main),
      url: location.href,
      description: (descEl?.innerText || '').trim().slice(0, 8000),
      feedbackText: feedbackText(main),
      dueDate: ''
    };
    return { ctx, items: [...byKey.values()] };
  }

  function debugSnapshot() {
    const route = CDL.parseRoute(location.href);
    const matchedSelectors = {};
    for (const [key, list] of Object.entries(CDL.SELECTORS)) {
      matchedSelectors[key] = list.find(sel => {
        try { return !!document.querySelector(sel); } catch (_) { return false; }
      }) || null;
    }
    const { items, ctx } = scrape();
    const byKind = {};
    for (const i of items) byKind[i.kind] = (byKind[i.kind] || 0) + 1;
    return {
      route, matchedSelectors, byKind,
      attachments: items.length,
      topic: ctx.topic || null,
      hasFeedbackText: !!ctx.feedbackText,
      page: location.origin + location.pathname
    };
  }

  CDL.scrape = scrape;
  CDL.debugSnapshot = debugSnapshot;
})();

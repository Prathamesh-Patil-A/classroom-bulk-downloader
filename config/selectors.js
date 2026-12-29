globalThis.CDL = globalThis.CDL || {};
// All Google Classroom DOM lookups live here. Each list is tried in order; first match wins.
// If Classroom changes its markup, edit these lists and check the popup's debug snapshot.
CDL.SELECTORS = {
  mainContent: ['[role="main"]', 'main'],
  pageTitle: ['h1', '[role="heading"][aria-level="1"]'],
  description: ['[aria-label*="escription" i]', '[data-description]'],
  topic: ['[data-topic-name]', '[aria-label^="Topic" i]']
};

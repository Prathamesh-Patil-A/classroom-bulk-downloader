# Classroom Bulk Downloader

> **Stop clicking every single PDF.** One-click batch downloads for Google Classroom assignments—engineered to handle the messy edge cases standard downloaders break on.

![Version](https://img.shields.io/badge/version-1.2.0-blue)
![Manifest](https://img.shields.io/badge/manifest-v3-success)
![Privacy](https://img.shields.io/badge/data%20collected-none-brightgreen)
![Browsers](https://img.shields.io/badge/browsers-Chrome%20%7C%20Edge%20%7C%20Brave%20%7C%20Opera%20%7C%20Firefox-informational)

---

## Why This Exists

Most Classroom downloaders assume every link is a clean, single-account file download. In reality, university accounts and large lecture decks break that assumption fast. **Classroom Bulk Downloader** is built around the real failure modes:

- **Visible-DOM Accuracy:** Tracks only attachments currently visible on screen (with a lightweight 3s fallback check), preventing hidden leftover links from previous assignments from sneaking into your queue when navigating Classroom without a full reload.
- **Multi-Account (`authuser`) Awareness:** Designed to stay aligned with the active Google account session instead of silently throwing access errors when you're signed into both personal and university Gmail accounts.
- **Queue Throttling & Clean Naming:** Handles batch downloads smoothly without choking your browser, applying sanitized filenames—including a dedicated direct-filename fallback for Firefox since it doesn't implement `downloads.onDeterminingFilename`.
- **Zero-Footprint Privacy:** No analytics, no tracking pixels, no external servers. Everything runs locally inside your browser.

---

## Browser Support

| Browser | Status | Source |
| :--- | :--- | :--- |
| **Chrome / Brave** | Supported | Chrome Web Store *(or Load Unpacked)* |
| **Microsoft Edge** | Supported | Edge Add-ons *(uses Chrome package)* |
| **Opera** | Supported | Opera Add-ons *(uses Chrome package)* |
| **Firefox (140+)** | Supported | addons.mozilla.org *(dedicated package)* |

---

## Quick Start (Local Testing)

**Chrome / Edge / Brave / Opera**
1. Unzip `classroom-bulk-downloader-chrome-1.2.0.zip`.
2. Navigate to `chrome://extensions/` and toggle **Developer mode** on.
3. Click **Load unpacked** and select the extracted folder.

**Firefox (140+)**
1. Navigate to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...** and select the `manifest.json` inside the unzipped Firefox package.

---

## Privacy Policy

This extension collects **zero user data**. Read the full policy here: [`PRIVACY.md`](./PRIVACY.md).

---

Built by **Pratham** (`@prathamsp1005`).

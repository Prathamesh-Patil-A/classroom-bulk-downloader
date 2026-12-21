<div align="center">

<img width="120" height="120" alt="Classroom Bulk Downloader logo" src="https://github.com/user-attachments/assets/73f00d59-b23a-48a1-8347-8e67d0d7e924" />

<h1>Classroom Bulk Downloader</h1>

<p><em>Every attachment from your Classroom assignment, gathered into a tidy folder, with a cup of something warm.</em></p>

<p>
  <img alt="version" src="https://img.shields.io/badge/version-1.2.0-f7c873?labelColor=6b4423" />
  <img alt="manifest" src="https://img.shields.io/badge/Manifest-V3-9bd9a0?labelColor=6b4423" />
  <img alt="privacy" src="https://img.shields.io/badge/data%20collected-none-cdebc9?labelColor=6b4423" />
  <img alt="browsers" src="https://img.shields.io/badge/Chrome%20%C2%B7%20Edge%20%C2%B7%20Brave%20%C2%B7%20Opera%20%C2%B7%20Firefox%20140%2B-f9e2b8?labelColor=6b4423" />
  <img alt="license" src="https://img.shields.io/badge/license-MIT-fff4e3?labelColor=6b4423" />
</p>

</div>

---

## Why this exists

Saving a Classroom assignment used to mean clicking through every attachment, one at a time, and hoping the file names made sense later. This extension does it in one click, puts everything in a folder named after the course and the assignment, and skips the files you already have.

Some of the quirks it works around:

- **Multiple Google accounts.** Drive and Docs links need the right `authuser` index, or they fail with an "access needed" page. The extension keeps the index from the URL you are on.
- **Leftover links in the page.** Classroom can keep the previous assignment's markup in the DOM. Only links that are actually visible are counted, so you don't re-download last week's worksheet.
- **Queue throttling.** Downloads run two at a time by default (configurable from 1 to 5), so Drive doesn't throttle you and the browser stays responsive.
- **Firefox filenames.** Firefox has no `downloads.onDeterminingFilename`, so the extension passes the folder path straight to `downloads.download` there. Same result, different route.

## Features

- One button on assignment pages that have attachments, showing how many are new
- Folders by course, topic, and assignment, with Windows-safe names
- Google Docs, Sheets, Slides, and Drawings exported in the format you choose
- Skips files you have already downloaded, from any assignment
- Pause, cancel, retry failed, or open view-only files in Drive
- Optional renaming with a template (off by default, so original names stay)
- `Instructions.html`, `Links.html`, and `Feedback.txt` saved alongside the files
- Keyboard shortcut `Alt+Shift+D` and a right-click menu item

## Install

### Chrome, Edge, Brave, Opera

Build the package (see below), or download `classroom-bulk-downloader-chrome-<version>.zip` from the Releases page.

1. Unzip the package into a folder you'll keep.
2. Open `chrome://extensions` (`edge://extensions`, `brave://extensions`, or `opera://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the unzipped folder.

### Firefox 140 or later

1. Download `classroom-bulk-downloader-firefox-<version>.zip` and unzip it.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select `manifest.json` in the unzipped folder.

A temporary add-on stays until Firefox restarts. Once it's listed on addons.mozilla.org, you can install it permanently from there.

## Build from source

```bash
python3 build.py
```

This writes three zips to `dist/`: one for Chrome-family browsers, one for Firefox, and a source archive for Firefox review.

## Privacy

The extension collects no data. Settings and download history stay in your browser's local extension storage. It talks only to Classroom and Google Drive/Docs, and only to fetch files you are already viewing. Full details are in [PRIVACY.md](PRIVACY.md).

## Contributing

Issues and pull requests are welcome. Classroom's markup changes from time to time, so if the button stops appearing, please open an issue with the output of the popup's **Copy debug snapshot** button (History tab). It helps a lot.

## License

[MIT](LICENSE) © 2026 Pratham ([@prathamsp1005](https://github.com/prathamsp1005))

---

<div align="center">
<sub>Made with tea, a little patience, and an owl who reads ahead.</sub>
</div>

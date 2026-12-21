<h1 align="center">
  <img src="public/icons/icon128.png" width="48" height="48" alt=""><br>
  GitHub Release Pick
</h1>

<p align="center">
  A Chrome extension that puts the download for your OS and CPU above the release notes on GitHub.
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
  &nbsp; | &nbsp;
  <a href="https://github.com/DipsySu/github-release-pick/releases/latest/download/github-release-pick-chrome.zip"><strong>Download Chrome ZIP</strong></a> ·
  <a href="https://github.com/DipsySu/github-release-pick/releases/latest">Release notes</a>
</p>

![RustDesk 1.5.5 in Chrome. Release Pick recommends the arm64 DMG on Apple Silicon and groups 32 files by platform.](docs/screenshots/rustdesk-en.png)

[RustDesk 1.5.5](https://github.com/rustdesk/rustdesk/releases/tag/1.5.5) has 32 files. On an Apple Silicon Mac, the first button points to the arm64 DMG. **Browse files** shows both Mac builds and lets you switch to another platform.

## Install in Chrome

1. [Download `github-release-pick-chrome.zip`](https://github.com/DipsySu/github-release-pick/releases/latest/download/github-release-pick-chrome.zip) and extract it to a folder you can keep. GitHub's **Source code** archives require a separate build.
2. Open `chrome://extensions` in desktop Chrome and turn on **Developer mode**.
3. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
4. Open [RustDesk Releases](https://github.com/rustdesk/rustdesk/releases) or refresh an existing GitHub tab. Look for **Release Pick** above the first release.

**Updating** — Replace the files in the same folder with the contents of the new ZIP. Click **Reload** on the extension card in `chrome://extensions`, then refresh your GitHub tabs.

## Find a download

| What you want to do | How to do it |
| --- | --- |
| Download for another device | Open the platform menu and choose an OS and architecture, such as **Windows · x64**. Choose **Auto** to return to the detected system. |
| Compare builds | The arrow beside the download button shows up to two alternatives. When the desktop app and CLI both match, the desktop app takes priority. |
| Avoid preview builds | Nightly and pre-release cards use a distinct button and link to the **Latest stable release**. |
| Find a file | With five or more files, search by filename or enter a full group name such as `Linux`. Press <kbd>Esc</kbd> to clear the query and restore the previous tab. |
| Check a download | **SHA256** copies the digest GitHub displays. When a paired checksum or signature is available instead, **Verify** opens that file. You still need to compare the downloaded file or verify its signature yourself. |

Release Pick infers compatibility from filenames and formats. Check the filename before downloading, especially if the publisher omits the architecture. If nothing matches, the file list opens automatically. Checksums, signatures, source archives and supporting files stay accessible without being recommended as installers.

### Read the notes beside the files

**Top Card** is the default. On screens at least 1100 px wide, **Split View** keeps the files beside the notes. Drag the divider, or focus it and use the arrow keys. Double-click to reset its width. **Native** restores GitHub's layout while keeping the toolbar available.

![ImHex in dark mode with release notes on the left and four AppImage search results on the right.](docs/screenshots/imhex-split-en.png)

Try [ImHex v1.38.1](https://github.com/WerWolv/ImHex/releases/tag/v1.38.1) with **Linux · x64** selected. Searching for `AppImage` also finds the related `.zsync` files. The recommended download remains the AppImage.

### Settings and Quick Pick

| Extension popup | Repository sidebar |
| --- | --- |
| <img src="docs/screenshots/settings-en.png" width="320" alt="Extension settings on a Mac with Windows x64 selected as the download target"> | <img src="docs/screenshots/sidebar-en.png" width="296" alt="Quick Pick for the RustDesk Windows x64 installer in the Releases sidebar"> |

- **Language** follows Chrome by default. Switch to English, 简体中文 or 繁體中文 in the popup. Open tabs keep their search, selected group and expanded notes. Published filenames and release notes stay in their original language.
- **Quick Pick** adds a direct download under **Releases** on a repository homepage when a matching file is available. The toolbar gear and the popup let you turn it off or disable long-note folding on release lists.
- **Keyboard and motion** — Use the arrow keys to switch file tabs. On narrow panels, **More** lists additional platforms. Focusing a link hidden in folded notes reveals it. The interface respects reduced motion preferences.

## Access and privacy

The Manifest V3 content script runs on `https://github.com/*`. It reads release assets from GitHub's own `/releases/expanded_assets/<tag>` endpoint using your existing session, including for private repositories you can access. It needs no API token or separate backend. Self-hosted GitHub domains are outside its scope.

The `storage` permission saves preferences in `chrome.storage.sync`. Release file lists are cached in memory for up to five minutes. Nightly builds are checked again on each visit. If the file list fails to load or parse, GitHub's native assets remain available.

## Build and test

With Node.js and npm installed, run the following from the repository root.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

Load the resulting `dist/` folder using the installation steps above. To package it, archive the **contents** of `dist/` so `manifest.json` is at the ZIP root.

The screenshots above were captured in desktop Chrome with the unpacked extension. Other useful test cases include [PowerToys](https://github.com/microsoft/PowerToys/releases) for long notes, [Alacritty](https://github.com/alacritty/alacritty/releases) for digest copying, and [scrcpy](https://github.com/Genymobile/scrcpy/releases) for architecture naming.

<details>
<summary>Project structure</summary>

- `src/core/` detects platforms, ranks files, parses GitHub responses and stores preferences.
- `src/content/` manages navigation, the toolbar, release cards and the repository sidebar.
- `src/popup/` contains the settings UI.
- `src/core/locales/` contains UI translations. `public/_locales/` localizes the Chrome manifest.
- `tests/` contains Vitest unit tests and DOM integration tests.

</details>

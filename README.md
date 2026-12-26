<h1 align="center">
  <img src="public/icons/icon128.png" width="60" height="60" alt=""><br>
  Release Pick for GitHub
</h1>

<p align="center">
  A Chrome extension that puts the download for your OS and CPU above the release notes on GitHub.
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/release-pick-for-github/lfnincdjmciffdhhnpbmkeidibnhohch"><img src="docs/install-chrome-en.svg" width="230" height="46" alt="Add to Chrome from the Chrome Web Store"></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
  &nbsp; | &nbsp;
  <a href="https://dipsysu.github.io/release-pick-for-github/">Live demo</a> ·
  <a href="https://github.com/DipsySu/release-pick-for-github/releases/latest/download/release-pick-for-github-chrome.zip">Download ZIP</a> ·
  <a href="https://github.com/DipsySu/release-pick-for-github/releases/latest">Release notes</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="Code licensed under MPL-2.0" src="https://img.shields.io/badge/code-MPL--2.0-0969da"></a>
  <a href="LICENSES/CC-BY-4.0.txt"><img alt="Documentation licensed under CC BY 4.0" src="https://img.shields.io/badge/docs-CC_BY_4.0-1a7f37"></a>
</p>

![RustDesk 1.5.5 in Chrome. Release Pick recommends the arm64 DMG on Apple Silicon and groups 32 files by platform.](docs/screenshots/rustdesk-en.png)

[RustDesk 1.5.5](https://github.com/rustdesk/rustdesk/releases/tag/1.5.5) has 32 files. On an Apple Silicon Mac, the first button points to the arm64 DMG. **Browse files** shows both Mac builds and lets you switch to another platform.

## Install in Chrome

In desktop Chrome, open [Release Pick for GitHub in the Chrome Web Store](https://chromewebstore.google.com/detail/release-pick-for-github/lfnincdjmciffdhhnpbmkeidibnhohch) and click **Add to Chrome**. Chrome updates the extension automatically.

If you already use the ZIP version, disable that copy in `chrome://extensions` so only one copy runs.

Open [RustDesk Releases](https://github.com/rustdesk/rustdesk/releases) or refresh an open GitHub release page. **Release Pick** appears above the first release.

<details>
<summary>Install manually from a ZIP</summary>

[Download `release-pick-for-github-chrome.zip`](https://github.com/DipsySu/release-pick-for-github/releases/latest/download/release-pick-for-github-chrome.zip) and extract it to a folder you can keep. GitHub's **Source code** archives require a separate build.

1. Open `chrome://extensions` in desktop Chrome and turn on **Developer mode**.
2. Click **Load unpacked** and select the extracted folder containing `manifest.json`.

To update manually, replace the files in the same folder with the new ZIP contents. Click **Reload** on its extension card in `chrome://extensions`, then refresh your GitHub tabs.

</details>

## Find a download

| What you want to do | How to do it |
| --- | --- |
| Download for another device | Pick an OS and architecture in the toolbar, for example **Windows · x64**. A temporary choice, marked **Temp**, lasts until you reload or leave the repository. Choose **Auto** to use the detected system. |
| Compare builds | The arrow beside the download button shows up to two alternatives. When the desktop app and CLI both match, the desktop app takes priority. |
| Avoid preview builds | Nightly and pre-release cards use a distinct button and link to the most recent stable version via **Latest stable**. |
| Find a file | With five or more files, search by filename or enter a full group name such as `Linux`. Press <kbd>Esc</kbd> to clear the query and restore the previous tab. |
| Check a download | **SHA256** copies the digest GitHub displays. When a paired checksum or signature is available instead, **Verify** opens that file. You still need to compare the downloaded file or verify its signature yourself. |

Release Pick infers compatibility from filenames and formats. Check the filename before downloading, especially if the publisher omits the architecture. If nothing matches, the file list opens automatically. Checksums, signatures, source archives and supporting files stay accessible without being recommended as installers.

### Download for another device (v0.2.0)

Set your usual OS and architecture in the extension popup. To always get Linux builds for [frp](https://github.com/fatedier/frp/releases), choose **Linux · x64** in the toolbar, reopen the menu and choose **Pin to this repo**. The pin applies to Releases and the sidebar. You can try another platform temporarily, return to the pin or unpin it to use your default again.

On public repositories, these actions appear inside **Browse files** without changing your preferred platform. Since v0.2.1, they also appear on matching recommended downloads.

- **Android APK** — Click the QR icon next to the file and scan it on your phone. The extension generates the code locally using the direct GitHub link. You can also copy the link.
- **Linux** — Click the terminal icon to copy a `curl` command for Linux or WSL. With a valid inline SHA-256 digest, the command also checks the downloaded file using `sha256sum`. Review it before running it in a directory without a file of the same name. The extension never executes commands.

<details>
<summary>See the LocalSend QR code and frp command in Chrome</summary>

![A LocalSend Android APK with its QR code open while macOS remains selected](docs/screenshots/localsend-en.png)

![Pinned Linux x64 target for frp with the download command copied](docs/screenshots/frp-en.png)

</details>

### Read the notes beside the files

**Top Card** is the default. On screens at least 1100 px wide, **Split View** keeps the files beside the notes. Drag the divider, or focus it and use the arrow keys. Double-click to reset its width. **Native** restores GitHub's layout while keeping the toolbar available.

![ImHex in dark mode with release notes on the left and four AppImage search results on the right.](docs/screenshots/imhex-split-en.png)

Try [ImHex v1.38.1](https://github.com/WerWolv/ImHex/releases/tag/v1.38.1) with **Linux · x64** selected. Searching for `AppImage` also finds the related `.zsync` files. The recommended download remains the AppImage.

### Settings and quick download

| Extension popup | Repository sidebar |
| --- | --- |
| <img src="docs/screenshots/settings-en.png" width="320" alt="A Mac using automatic defaults with Windows x64 pinned for this repository"> | <img src="docs/screenshots/sidebar-en.png" width="296" alt="Quick download of the RustDesk Windows x64 installer in the Releases sidebar"> |

- **Language** follows Chrome by default. Switch to English, 简体中文 or 繁體中文 in the popup. Open tabs keep their search, selected group and expanded notes. Published filenames and release notes stay in their original language.
- **Quick download** adds a direct download under **Releases** on a repository homepage when a matching file is available. The toolbar gear and the popup let you turn it off or disable long-note folding on release lists.
- **Keyboard and motion** — Use the arrow keys to switch file tabs. On narrow panels, **More** lists additional platforms. Focusing a link hidden in folded notes reveals it. The interface respects reduced motion preferences.

## Access and privacy

The Manifest V3 content script runs on `https://github.com/*`. It reads release assets from GitHub's own `/releases/expanded_assets/<tag>` endpoint using your existing session, including for private repositories you can access. It needs no API token or separate backend. Self-hosted GitHub domains are outside its scope.

The `storage` permission keeps global defaults in `chrome.storage.sync`. Repository names and their pinned platforms stay in `chrome.storage.local` on this device. Temporary choices stay in the tab. Release file lists are cached in memory for up to five minutes. Nightly builds are checked again on each visit. If the file list fails to load or parse, GitHub's native assets remain available. The [privacy policy](PRIVACY.md) lists everything the extension reads, stores and sends.

## Build and test

With Node.js 24 and npm installed, run the following from the repository root.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

In `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and select the resulting `dist/` folder. To package it the same way as the release workflow, run `python3 scripts/package-extension.py v0.2.3 release-pick-for-github-chrome.zip` with Python 3 in a Git checkout. The tag must match the package and extension versions. Files in the ZIP carry the date of the current commit, or the one in `SOURCE_DATE_EPOCH` if it is set.

Pushing a stable version tag such as `v0.2.3` starts the [release workflow](.github/workflows/release.yml). GitHub Actions runs the checks, builds the extension and publishes the ZIP and its SHA-256 checksum. Release notes come from `.github/releases/<tag>.md` when available.

The [website](https://dipsysu.github.io/release-pick-for-github/) is in `site/`. Its demo runs the extension's own interface with the file list of one LocalSend release. `npm run site` starts a local preview, and `npm run build:site` writes the pages to `site-dist/`. When a change reaches `main`, the [website workflow](.github/workflows/pages.yml) publishes it on GitHub Pages.

To refresh the before-and-after screenshots, run `npm run build` and then `node scripts/render-compare.mjs`. Set `CHROME_BIN` if Chrome is outside its default macOS location. The script captures the same release at desktop and narrow widths. If the first release on GitHub no longer matches [the demo](site/localsend.json), it stops and keeps the previous images.

The screenshots above were captured in desktop Chrome with the unpacked extension. Other useful test cases include [PowerToys](https://github.com/microsoft/PowerToys/releases) for long notes, [Alacritty](https://github.com/alacritty/alacritty/releases) for digest copying, and [scrcpy](https://github.com/Genymobile/scrcpy/releases) for architecture naming.

<details>
<summary>Project structure</summary>

- `src/core/` detects platforms, ranks files, parses GitHub responses and stores preferences.
- `src/content/` manages navigation, the toolbar, release cards and the repository sidebar.
- `src/popup/` contains the settings UI.
- `src/core/locales/` contains UI translations. `public/_locales/` localizes the Chrome manifest.
- `site/` contains the website. The extension shares its static logo, [`site/icon.svg`](site/icon.svg). Only the website loads the hidden eye in `site/peek.svg`.
- `store/` contains the texts and images for the Chrome Web Store.
- `tests/` contains Vitest unit tests and DOM integration tests.

</details>

## Licensing and branding

- **Code** · The extension, website code and build tools use [MPL-2.0](LICENSE). If you distribute a modified build, make the source of the MPL-covered files, including your changes, available under MPL-2.0 and tell recipients where to find it.
- **Documentation** · Original documentation and website copy use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) ([full text](LICENSES/CC-BY-4.0.txt)). Credit the authors, link to the source and license, and indicate changes. For example, “Adapted from [Release Pick for GitHub](https://github.com/DipsySu/release-pick-for-github) by DipsySu and contributors, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Examples shortened.”
- **Brand** · For a fork, choose your own name, icon and store listing. The [brand policy](TRADEMARKS.md) explains how to credit the original project, show screenshots and redistribute official builds.

[NOTICE.txt](NOTICE.txt) lists the scope and exceptions. Third-party content retains its own terms, including the MIT notices for [uqr](public/uqr.LICENSE.txt) and [Octicons and Bootstrap Icons](public/icons.LICENSE.txt). The release and website workflows include these notices and a link to the exact source revision in each build.

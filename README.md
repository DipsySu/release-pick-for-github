# GitHub Release Pick

A lightweight Chrome (Manifest V3) extension that reorganizes GitHub Releases pages so you can find and download the right installer without scrolling past huge changelogs or sorting through dozens of checksums and source archives.

## Features

- **One recommended download** appears above the notes with its format, size and available verification action. When both a desktop app and a CLI are available for the same platform and architecture, the desktop app takes priority. The arrow beside the button reveals up to two more matches. When there is no match, the file list opens automatically.
- **Target platform** defaults to the detected system. Pick a different OS and architecture in the toolbar, or choose **Auto** to restore detection. Changing OS in the popup resets an incompatible architecture to **Auto**. Use the gear to manage long notes and the repository sidebar.
- **Release channels** distinguish stable downloads from pre-release and nightly builds. Preview cards include a shortcut to GitHub's latest stable release.
- **Three layouts** are available from the toolbar.
  - **Top Card** places the download above the release notes by default.
  - **Split View** keeps the download panel beside the notes on screens at least 1100 px wide. Drag the divider or focus it and use the arrow keys to adjust the width for this page. Double-click it to reset. Narrow screens use one column.
  - **Native** restores GitHub's layout and keeps the toolbar available.
- **Browse files** expands the full list. Releases with five or more files have a search field. Typing searches all files, then you can narrow matches by platform. Each tab shows its match count. Clear the query or press Esc to restore the previous tab. Use the arrow keys on a tab to switch groups, or **More** in compact layouts.
- **Platform Tabs & Noise Reduction**: Groups assets into `macOS`, `Windows`, `Linux`, `Android`, `iOS`, `Other`, and tucks `.sha256`, `.sig`, `.asc`, `.blockmap`, updater manifests, and `Source code` archives into `Checksums & Source`.
- **Supporting files** remain searchable and downloadable. The extension excludes recognized update archives, debug symbols, Group Policy templates, manual pages, shell completions, and desktop integration files from installer counts and recommendations.
- **One-Click SHA-256 Copy & Pairing**: Copies inline GitHub SHA-256 digests directly, or links standalone `.sha256`/`.sig` files next to their installer.
- **Collapsible Long Release Notes**: Automatically trims long changelogs on `/releases` list pages with an expand/collapse button.
- **Repo Home Sidebar Quick Pick**: Adds a compact direct download button in the repository homepage's `Releases` sidebar section.
- **Asset loading** uses GitHub's same-origin `/releases/expanded_assets/<tag>` HTML fragment with your existing GitHub access. No API token or separate backend is required. If the fragment cannot be loaded or parsed, GitHub's native files remain visible.
- **Freshness** is checked each time you revisit a nightly release. Other release file lists are cached for up to five minutes within the page session.
- **Native GitHub Theme Support**: Built with GitHub Primer CSS variables for seamless light, dark, and dimmed themes.

## Build & Load in Chrome

```bash
npm install
npm run build
```

1. Open `chrome://extensions` in Chrome (or any Chromium browser).
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the generated `dist/` folder.
4. Visit any GitHub repository's `/releases` page, `/releases/tag/...` page, or homepage.

## Development

```bash
npm test          # Run unit and JSDOM integration tests
npm run typecheck # Run TypeScript strict type checking
npm run build     # Regenerate icons and build MV3 bundle into dist/
```

## Project Structure

- `src/core/` — Platform detection, filename classifier/scoring engine, `expanded_assets` HTML parser, cached same-origin fetcher, and `chrome.storage.sync` wrapper.
- `src/content/` — Content script lifecycle (Turbo/PJAX & MutationObserver aware), release page controller, pick card UI, repo sidebar quick pick, and Primer-compatible CSS.
- `src/popup/` — Extension popup settings panel synced across tabs.
- `tests/` — Vitest unit and JSDOM integration tests.

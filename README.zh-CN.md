<h1 align="center">
  <img src="public/icons/icon128.png" width="60" height="60" alt=""><br>
  Release Pick for GitHub
</h1>

<p align="center">
  这款 Chrome 扩展会根据你的系统和处理器架构，在 GitHub 更新日志上方直接推荐合适的安装包。
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/release-pick-for-github/lfnincdjmciffdhhnpbmkeidibnhohch"><img src="docs/install-chrome-zh.svg" width="230" height="46" alt="从 Chrome 应用商店添加至 Chrome"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
  &nbsp; | &nbsp;
  <a href="https://dipsysu.github.io/release-pick-for-github/zh/">在线演示</a> ·
  <a href="https://github.com/DipsySu/release-pick-for-github/releases/latest/download/release-pick-for-github-chrome.zip">下载 ZIP</a> ·
  <a href="https://github.com/DipsySu/release-pick-for-github/releases/latest">版本说明</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="代码采用 MPL-2.0" src="https://img.shields.io/badge/code-MPL--2.0-0969da"></a>
  <a href="LICENSES/CC-BY-4.0.txt"><img alt="文档采用 CC BY 4.0" src="https://img.shields.io/badge/docs-CC_BY_4.0-1a7f37"></a>
</p>

![在 Chrome 中打开 RustDesk 1.5.5，扩展为 Apple Silicon 推荐 arm64 版 DMG，并将 32 个文件按平台分组。](docs/screenshots/rustdesk-zh.png)

以 [RustDesk 1.5.5](https://github.com/rustdesk/rustdesk/releases/tag/1.5.5) 为例，这个版本有 32 个文件。在 Apple Silicon Mac 上，首个下载按钮直接指向 arm64 版 DMG。展开「浏览文件」，就能看到两个 Mac 版本，也可以切到其他平台。

## 安装到 Chrome

用桌面版 Chrome 打开 [Chrome 应用商店里的 Release Pick for GitHub](https://chromewebstore.google.com/detail/release-pick-for-github/lfnincdjmciffdhhnpbmkeidibnhohch)，点击「添加至 Chrome」。之后 Chrome 会自动更新扩展。

如果之前用 ZIP 安装过，请在 `chrome://extensions` 中停用手动加载的版本，避免两个版本同时运行。

打开 [RustDesk 版本列表](https://github.com/rustdesk/rustdesk/releases)，或刷新已打开的 GitHub 版本页。第一个版本上方会出现 **Release Pick** 工具栏。

<details>
<summary>用 ZIP 手动安装（备用）</summary>

[下载 `release-pick-for-github-chrome.zip`](https://github.com/DipsySu/release-pick-for-github/releases/latest/download/release-pick-for-github-chrome.zip)，解压到一个可以长期保留的文件夹。GitHub 自动生成的 **Source code** 压缩包需要自行构建。

1. 在桌面版 Chrome 地址栏输入 `chrome://extensions`，打开右上角的「开发者模式」。
2. 点击「加载未打包的扩展程序」，选择解压后直接包含 `manifest.json` 的文件夹。

手动更新时，将新版 ZIP 的内容解压到原文件夹并替换旧文件，在 `chrome://extensions` 中点击对应扩展卡片上的「重新加载」，然后刷新 GitHub 标签页。

</details>

## 怎么找到需要的文件

| 想做什么 | 操作 |
| --- | --- |
| 给另一台设备下载安装包 | 在工具栏中选择系统和架构，例如 **Windows · x64**。标有「临时」的选择在刷新或离开当前仓库后失效。选「自动」可恢复本机检测。 |
| 比较同一版本的不同安装包 | 点击下载按钮旁的箭头，最多可查看两个备选。桌面应用和命令行工具同时匹配时，优先推荐桌面应用。 |
| 只用稳定版 | Nightly 版和预发布版使用醒目的提示色，点击「最新正式版」即可切换。 |
| 搜索文件 | 至少有 5 个文件时显示搜索框。输入文件名片段，或输入完整的分组名，如 `Linux`。按 <kbd>Esc</kbd> 清空搜索并返回原来的分组。 |
| 校验下载 | 点击 **SHA256** 复制 GitHub 提供的校验值。没有校验值但存在配对的校验文件或签名时，点击「校验」可打开对应文件。下载后仍需自行比对校验值或验证签名。 |

扩展根据文件名和格式判断兼容性。发布者没有标明架构时，建议下载前对照项目说明确认。找不到匹配项时，扩展会自动展开文件列表。校验文件、签名、源码和附属文件仍可搜索和下载，推荐安装包时会排除这些文件。

### 给其他设备下载（v0.2.0）

在扩展弹窗中设置平时使用的系统和架构。如果总是给 Linux 服务器下载 [frp](https://github.com/fatedier/frp/releases)，在工具栏选 **Linux · x64**，重新打开平台菜单，点击「固定到此仓库」。这个仓库的发布页和首页快捷下载都会使用 Linux。临时切换后，可恢复已固定的平台，也可以取消固定，回到全局默认值。

在公开仓库中，展开「浏览文件」即可给其他设备下载，无需切换主推荐平台。自 v0.2.1 起，匹配的推荐下载旁也会直接提供这些操作。

- **Android APK** — 点击文件旁的二维码图标，手机扫码即可打开 GitHub 下载直链。二维码在本机生成，也可以直接复制链接。
- **Linux** — 点击文件旁的终端图标，复制适用于 Linux 或 WSL 的 `curl` 命令。若 GitHub 提供有效的 SHA-256 校验值，命令会在下载成功后用 `sha256sum` 校验文件。请先查看命令，确认当前目录没有同名文件再运行。扩展只复制命令，不会执行。

<details>
<summary>查看 Chrome 实测截图，了解 LocalSend 扫码下载和 frp 命令复制</summary>

![保持 macOS 推荐，在 LocalSend 的 Android 文件旁打开二维码](docs/screenshots/localsend-zh.png)

![在 frp 仓库固定 Linux x64 并复制下载命令](docs/screenshots/frp-zh.png)

</details>

### 一边读更新日志，一边挑安装包

默认的「置顶卡片」把下载区放在更新日志上方。窗口宽度达到 1100 像素时，切换到「分栏」可在右侧查看文件。拖动分隔线或聚焦后按方向键调整宽度，双击恢复默认值。「原生」会还原 GitHub 的排版，并保留工具栏。

![深色模式下的 ImHex 分栏视图，左侧是更新日志，右侧是 4 个与 AppImage 相关的文件。](docs/screenshots/imhex-split-zh.png)

可以在 [ImHex v1.38.1](https://github.com/WerWolv/ImHex/releases/tag/v1.38.1) 试试。选择 **Linux · x64**，输入 `AppImage`，列表会同时列出相关的 `.zsync` 文件，主下载按钮仍然指向 AppImage。

### 扩展设置与侧栏快捷下载

| 扩展弹窗 | 仓库首页侧栏 |
| --- | --- |
| <img src="docs/screenshots/settings-zh.png" width="320" alt="Mac 默认自动检测系统，当前仓库固定为 Windows x64"> | <img src="docs/screenshots/sidebar-zh.png" width="296" alt="RustDesk 仓库侧栏为 Windows x64 提供快捷下载按钮"> |

- **语言**默认跟随 Chrome，可在弹窗底部选择简体中文、繁體中文或 English。切换后，已打开的标签页会保留搜索词、当前分组和已展开的日志。项目原文和发布者提供的文件名保持不变。
- **侧栏快捷下载**会在仓库首页的 **Releases** 下方显示匹配的安装包。可在工具栏的齿轮菜单或扩展弹窗中关闭此功能，也可以关闭版本列表的长日志折叠。
- 使用**键盘**时，聚焦分组后可用方向键切换平台。窄屏可从「更多」选择其他平台。键盘焦点进入被折叠的链接时，日志会自动展开。界面遵循系统的「减弱动态效果」设置。

## 权限与隐私

这个 Manifest V3 扩展的内容脚本只在 `https://github.com/*` 运行。它使用当前 GitHub 登录会话，通过 GitHub 自己的 `/releases/expanded_assets/<tag>` 接口读取文件列表。已有访问权限的私有仓库也适用，无需 API 令牌或额外服务器。自托管的 GitHub 域名不在支持范围内。

扩展使用 `storage` 权限将全局默认设置保存到 `chrome.storage.sync`。仓库名称和固定平台仅保存在本机的 `chrome.storage.local` 中，临时选择只在当前标签页生效。普通版本的文件列表在页面内存中最多缓存 5 分钟，每次重新访问 Nightly 版时会重新获取。加载或解析失败时，仍能使用 GitHub 原生文件列表。扩展读取、保存和发送的全部内容见[隐私政策](PRIVACY.md#隐私政策)。

## 构建与测试

安装 Node.js 24 和 npm 后，在仓库根目录运行以下命令。

```sh
npm ci
npm run typecheck
npm test
npm run build
```

在 `chrome://extensions` 中打开「开发者模式」，点击「加载未打包的扩展程序」，选择生成的 `dist/` 目录。如需按发布工作流的方式打包，在 Git 仓库中使用 Python 3 运行 `python3 scripts/package-extension.py v0.2.3 release-pick-for-github-chrome.zip`。标签要与 npm 包和扩展清单中的版本一致。ZIP 内的文件日期取自当前提交，也可以用环境变量 `SOURCE_DATE_EPOCH` 指定。

推送形如 `v0.2.3` 的正式版标签会触发[发布工作流](.github/workflows/release.yml)。GitHub Actions 会先运行检查和测试，再构建扩展，发布 ZIP 和 SHA-256 校验文件。若存在 `.github/releases/<标签>.md`，工作流会使用其中的发布说明。

[产品介绍页](https://dipsysu.github.io/release-pick-for-github/zh/)的代码在 `site/`，页面中的演示直接运行扩展自己的界面代码，文件列表取自 LocalSend 的一个版本。`npm run site` 启动本地预览，`npm run build:site` 将页面生成到 `site-dist/`。改动推送到 `main` 后，[网站工作流](.github/workflows/pages.yml)会将其发布到 GitHub Pages。

更新前后对比图时，先运行 `npm run build`，再运行 `node scripts/render-compare.mjs`。如果 Chrome 不在 macOS 默认安装位置，用 `CHROME_BIN` 指定可执行文件。脚本会用桌面和窄屏两种宽度截取同一版本。若 GitHub 列表首个版本与[演示数据](site/localsend.json)不符，脚本会停止并保留原图。

本文截图均来自桌面版 Chrome 加载解压后扩展的实测。还可以用 [PowerToys](https://github.com/microsoft/PowerToys/releases) 试折叠长日志，用 [Alacritty](https://github.com/alacritty/alacritty/releases) 试复制校验值，用 [scrcpy](https://github.com/Genymobile/scrcpy/releases) 检查不同架构的文件匹配。

<details>
<summary>项目结构</summary>

- `src/core/` 负责平台检测、文件分类与排序、解析 GitHub 响应和保存偏好设置。
- `src/content/` 管理页面导航、工具栏、下载卡片和仓库侧栏。
- `src/popup/` 是扩展设置面板。
- `src/core/locales/` 存放界面翻译，`public/_locales/` 存放 Chrome 扩展清单的翻译。
- `site/` 是产品介绍页。扩展与官网共用静态图标 [`site/icon.svg`](site/icon.svg)，只有官网会加载 `site/peek.svg` 里的睁眼彩蛋。
- `store/` 存放 Chrome 应用商店的文案和图片。
- `tests/` 包含 Vitest 单元测试和 DOM 集成测试。

</details>

## 许可与品牌

- **代码** · 扩展、官网代码和构建工具采用 [MPL-2.0](LICENSE)。如果分发修改后的构建产物，请按 MPL-2.0 提供受该协议覆盖的文件源码，包含你的修改，并告诉接收者如何获取。
- **文档** · 原创文档和官网说明文字采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)（[协议全文](LICENSES/CC-BY-4.0.txt)）。引用时请注明作者，附上原文和协议链接，并说明所作改动。例如，“改编自 DipsySu 及贡献者的 [Release Pick for GitHub](https://github.com/DipsySu/release-pick-for-github) 文档，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，已精简示例。”
- **品牌** · 发布分支版本时，请使用自己的名称、图标和商店介绍。如何注明来源、展示截图和转发官方安装包，请参阅[品牌使用规范](TRADEMARKS.md#品牌使用规范)。

[NOTICE.txt](NOTICE.txt) 列出了授权范围和例外。第三方内容保留原有许可，包括 [uqr](public/uqr.LICENSE.txt) 和 [Octicons、Bootstrap Icons](public/icons.LICENSE.txt) 的 MIT 声明。扩展和官网的发布流程会将这些声明及对应提交的源码链接一起打包。

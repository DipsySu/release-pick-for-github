# Chrome 应用商店上架材料

内容按[开发者后台](https://chrome.google.com/webstore/devconsole)的页面顺序排列，代码块中的文字可以直接复制。

## 准备

1. 注册开发者账号，支付一次性注册费，开启两步验证。账号邮箱以后不能更改。
2. 在 **Account** 页填写 Publisher name，验证联系邮箱，声明 Trader 或 Non-trader。发布者名称和联系邮箱会公开显示在商店页。
3. 在 **Account** 页的 Item support 中关闭 Visibility。问题统一在 GitHub Issues 中处理，[隐私政策](../PRIVACY.md)写的联系方式也是那里。

## Package

从[版本页](https://github.com/DipsySu/release-pick-for-github/releases)下载并上传包含新图标的 `release-pick-for-github-chrome.zip`。v0.2.2 仍使用旧图标，请在新版发布后配套上传本页素材。名称和简介来自安装包，不能在后台修改。

| 项目 | 内容 |
| --- | --- |
| 名称 | Release Pick for GitHub |
| 简介（English） | Find the right GitHub release download for your system, browse files by platform, and collapse long release notes. |
| 简介（简体中文） | 在 GitHub 版本页推荐适合你系统的下载包，按平台浏览文件，并自动折叠过长的更新日志。 |
| 简介（繁體中文） | 在 GitHub 版本頁推薦適合你系統的下載檔，依平台瀏覽檔案，並自動收合過長的版本資訊。 |

## Store listing

| 项目 | 内容 |
| --- | --- |
| Category | Developer Tools |
| Language | English |
| Store icon | [`public/icons/icon128.png`](../public/icons/icon128.png) |
| Small promo tile | [`promo-small.png`](promo-small.png) |
| Marquee promo tile | [`promo-marquee.png`](promo-marquee.png) |
| Homepage URL | `https://dipsysu.github.io/release-pick-for-github/` |
| Support URL | `https://github.com/DipsySu/release-pick-for-github/issues` |

在页面上切换语言，分别粘贴说明，并上传对应文件夹中的 3 张截图。截图按文件名顺序排列。

### English

截图在 [`screenshots/en`](screenshots/en)。

```text
GitHub release pages often list dozens of files. Release Pick finds the one that fits your operating system and CPU, and puts its download button above the release notes.

What it does

• Recommends a file. A Windows PC gets the x64 installer, an Apple Silicon Mac gets the arm64 build. If other files fit as well, up to two alternatives are one click away.
• Sorts the rest. Files are grouped by platform: macOS, Windows, Linux, Android and iOS. Longer lists have a search box. Checksums, signatures and source archives stay within reach but are not recommended as downloads.
• Works for your other devices. Switch to another system for one visit, or pin a platform for a repository whose files always go to the same machine.
• Sends Android apps to your phone. Scan a QR code to open the APK link there.
• Copies a curl command for Linux and WSL. When a SHA-256 digest is available, the command also checks the file.
• Keeps release notes readable. Long notes are folded in release lists, and the split view shows notes and files side by side.
• Adds a quick download button to the sidebar of repository home pages.

QR codes and curl commands are available only for public repositories.

Privacy

The extension runs only on github.com. It needs no sign-up and no API token. It uses your existing session, so it also works in private repositories you can access. It has no server, no analytics and no ads. Pinned platforms stay on your device.

Good to know

Recommendations are based on file names and formats. Check the file name before you download, especially if the publisher does not mention the CPU. The interface is available in English, Simplified Chinese and Traditional Chinese.

Release Pick for GitHub is an independent project. It is not affiliated with or endorsed by GitHub.
```

### 简体中文

截图在 [`screenshots/zh-CN`](screenshots/zh-CN)。

```text
GitHub 的版本页常常一次列出几十个文件。Release Pick 会找出适合你的系统和处理器架构的那一个，把下载按钮放在更新日志上方。

主要功能

• 推荐合适的文件。Windows 电脑推荐 x64 安装程序，Apple Silicon Mac 推荐 arm64 版。还有其他合适的文件时，点一下就能看到，最多两个备选。
• 整理其余文件。按 macOS、Windows、Linux、Android 和 iOS 分组，文件较多时可以搜索。校验文件、签名和源码随时可以查看，但不会作为安装包推荐。
• 给其他设备下载。可以临时切换到别的系统。如果某个仓库的文件总是用在同一台机器上，可以在这个仓库固定平台。
• 手机扫码下载 Android 应用。扫描二维码，就能在手机上打开 APK 下载链接。
• 复制 Linux 和 WSL 的 curl 下载命令。有 SHA-256 校验值时，命令还会校验文件。
• 更新日志更好读。版本列表中过长的日志会自动折叠，也可以用分栏视图对照日志和文件。
• 在仓库首页的侧栏显示快速下载按钮。

二维码和下载命令仅适用于公开仓库。

隐私

扩展只在 github.com 上运行，无需注册，也不需要 API 令牌。它使用你现有的登录会话，因此你有权访问的私有仓库也能使用。没有服务器，不做统计，也没有广告。固定的平台只保存在你的设备上。

使用提示

推荐依据的是文件名和格式。下载前请看一下文件名，尤其是发布者没有注明处理器架构的时候。界面提供英文、简体中文和繁体中文。

Release Pick for GitHub 是独立项目，与 GitHub 公司没有关联，也未经其认可或背书。
```

### 繁體中文

截图在 [`screenshots/zh-TW`](screenshots/zh-TW)。

```text
GitHub 的版本頁常常一次列出幾十個檔案。Release Pick 會找出適合你的系統和處理器架構的那一個，把下載按鈕放在版本資訊上方。

主要功能

• 推薦合適的檔案。Windows 電腦推薦 x64 安裝程式，Apple Silicon Mac 推薦 arm64 版。還有其他合適的檔案時，按一下就能看到，最多兩個備選。
• 整理其餘檔案。依 macOS、Windows、Linux、Android 和 iOS 分組，檔案較多時可以搜尋。校驗檔、簽章和原始碼隨時可以查看，但不會當成安裝檔推薦。
• 為其他裝置下載。可以暫時切換到別的系統。如果某個儲存庫的檔案總是用在同一台機器上，可以在這個儲存庫固定平台。
• 手機掃碼下載 Android 應用程式。掃描 QR Code，就能在手機上開啟 APK 下載連結。
• 複製 Linux 和 WSL 的 curl 下載指令。有 SHA-256 雜湊值時，指令還會驗證檔案。
• 版本資訊更好讀。版本列表中過長的版本資訊會自動收合，也可以用分欄檢視對照版本資訊和檔案。
• 在儲存庫首頁的側欄顯示快速下載按鈕。

QR Code 和下載指令僅適用於公開儲存庫。

隱私

擴充功能只在 github.com 上執行，不需要註冊，也不需要 API 權杖。它使用你現有的登入工作階段，因此你有權存取的私人儲存庫也能使用。沒有伺服器，不做統計，也沒有廣告。固定的平台只儲存在你的裝置上。

使用提示

推薦依據的是檔名和格式。下載前請看一下檔名，尤其是發布者沒有註明處理器架構的時候。介面提供英文、簡體中文和繁體中文。

Release Pick for GitHub 是獨立專案，與 GitHub 公司沒有關聯，也未經其認可或背書。
```

## Privacy

**Single purpose**

```text
Helps users find the right download on GitHub release pages. It recommends the file that suits the user's operating system and CPU, and groups the other files by platform.
```

**storage 权限的理由**

```text
Saves the user's settings, such as language, layout and preferred platform, and the platforms pinned for individual repositories. Settings use Chrome's synced storage, so Chrome may sync them between the user's own devices. Pinned platforms stay on the device. Nothing is sent to the developer.
```

**Host permission 的理由**

```text
The extension only works on github.com. It reads the list of release files and shows the recommended download on release pages and in the sidebar of repository pages. GitHub switches between pages without a full reload, so a narrower pattern would miss releases opened from another page.
```

| 项目 | 选择 |
| --- | --- |
| Remote code | No, I am not using remote code |
| Data usage | 只勾选 Website content |
| 三项声明 | 全部勾选 |
| Privacy policy URL | `https://github.com/DipsySu/release-pick-for-github/blob/main/PRIVACY.md` |

扩展会读取页面上的版本信息，所以勾选 Website content。这是根据官方 FAQ 作出的判断，最终以审核结果为准。

## Distribution

免费，Visibility 选 Public，地区选全部。

## Test instructions

```text
No account or sign-in is needed.

1. Open https://github.com/localsend/localsend/releases. The Release Pick toolbar appears above the first release, followed by a recommended download.
2. Choose another system in the toolbar. The recommendation changes.
3. Click "Browse files", open the Android tab and click the QR icon next to an APK. A QR code with the download link appears.
4. Open https://github.com/localsend/localsend. A quick download button appears under Releases in the sidebar.
```

## 提交与更新

- 审核通常需要几天，新账号的首个扩展可能要几周。
- 提交对话框中可以取消自动发布。审核通过后有 30 天时间手动发布，过期需要重新提交审核。
- 每次更新都要使用更高的版本号。推送新的版本标签后，上传对应版本页中的 ZIP。
- 商店版和 ZIP 版是两个独立的扩展，设置和固定的平台不会转移。安装商店版前请先移除 ZIP 版，否则 GitHub 页面上会出现两套工具栏和下载卡片。

## 图片来源

- `1-recommendation.png` 和 `3-settings.png` 是扩展界面在 Chrome 中的实际渲染，另加了背景。文件名和大小取自 LocalSend v1.19.1。
- `2-scan.png` 裁自 GitHub 页面的真实截图。
- 静态图标以 [`site/icon.svg`](../site/icon.svg) 为母版。在仓库根目录运行 `npm run icons` 可生成四个尺寸的 PNG，运行 `npm run check:icons` 可检查它们是否同步。睁眼彩蛋只在官网出现。
- 运行 `node scripts/render-promo.mjs`，用本机 Chrome 从 [`promo.svg`](promo.svg) 导出两张宣传图，同时生成官网的中英文分享图。默认使用 macOS 的 Chrome，其他环境可设置 `CHROME_BIN` 指向 Chrome 可执行文件。

## 授权范围

本页的上架操作指南采用 [CC BY 4.0](../LICENSES/CC-BY-4.0.txt)。项目名称、图标、商店上架文案、截图中的原创设计和宣传图适用[品牌使用规范](../TRADEMARKS.md#品牌使用规范)。第三方界面、标识和发布数据归各自权利人所有。

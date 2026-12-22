# Privacy policy

**English** · [简体中文](#隐私政策)

Release Pick for GitHub is a Chrome extension that recommends the right file on GitHub release pages. It does its work in your browser. The developer runs no server for it and receives no data from it. The extension contains no analytics and no ads.

Last updated: December 22, 2026

## What the extension reads

The extension runs only on pages under `https://github.com/`. Chrome gives it no access to other websites. It reads:

- **The address of the page**, to tell release pages and repository home pages from other pages.
- **Release information** on those two kinds of pages: the repository name and whether the repository is public, release tags and labels, and the names, sizes, dates, links and SHA-256 digests of the files. It also measures the length of release notes so that it can fold long ones.
- **Your operating system and CPU architecture**, as reported by Chrome, to recommend a file that runs on your computer.
- **The language of Chrome**, to choose the language of its own texts.

This information is used only to show recommendations, file lists and settings. Nothing is saved except what the next section lists.

## What it stores

| Data | Where | Until when |
| --- | --- | --- |
| Settings: whether the extension is on, language, layout, default operating system and architecture, folding of long notes and the download button in the repository sidebar | Chrome's synced extension storage. If you are signed in to Chrome, Chrome may also save these settings in your Google Account and sync them to your other devices. | You remove the extension |
| Repositories with a pinned platform: the repository name and the platform you chose | On this device only | You unpin the platform or remove the extension |
| File lists of releases you viewed | In the memory of the tab | Reused for up to five minutes, gone when you reload or close the tab |
| A platform chosen for this visit only | In the memory of the tab | You reload the page or leave the repository |

## What it sends

- **To GitHub:** To list the files of a release, the extension requests the list from `github.com` over HTTPS. The request names the repository and the release tag. GitHub's own page makes the same kind of request when you expand its list of files. Chrome includes your existing GitHub session, so the extension also works in private repositories you can access. The extension does not read your password, cookies or access tokens.
- **To anyone else:** Nothing. The extension sends no data to the developer or to other companies. Syncing settings, as described above, is a feature of Chrome.

QR codes and terminal commands are created on your computer. The extension writes to the clipboard only when you click a copy button, and it never reads the clipboard. Files are downloaded directly from GitHub when you click a link.

GitHub handles these requests under its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). Google handles synced settings under its [privacy policy](https://policies.google.com/privacy).

## Limited use

The use of information received from Chrome APIs and from GitHub pages adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use), including the Limited Use requirements. The information serves only the features described here. It is not sold, not used for advertising or credit decisions, and not read by the developer or any other person. It is not transferred to third parties beyond the requests to GitHub and the Chrome sync described above.

## Your choices

- Turn off the extension in its popup. It then no longer changes GitHub pages or requests file lists.
- Turn off the download button in the repository sidebar. The extension then requests no file lists on repository home pages.
- Unpin a platform to delete the stored repository name.
- Remove the extension to delete its data from your device. If you are signed in to Chrome, you can delete the Chrome data in your Google Account at [chrome.google.com/data](https://chrome.google.com/data).

## The website

The [website of the extension](https://dipsysu.github.io/release-pick-for-github/) is hosted on GitHub Pages. It sets no cookies and contains no analytics. GitHub logs the IP addresses of visitors for security.

## Changes and contact

If a later version handles data differently, this policy is updated together with that version and gets a new date.

For questions, [open an issue on GitHub](https://github.com/DipsySu/release-pick-for-github/issues). Issues are public, so leave out personal information.

Release Pick for GitHub is an independent project. It is not affiliated with or endorsed by GitHub.

---

# 隐私政策

[English](#privacy-policy) · **简体中文**

Release Pick for GitHub 是一款 Chrome 扩展，在 GitHub 版本页推荐适合你的文件。处理过程在你的浏览器中完成。开发者没有为它架设服务器，也不会从扩展收到任何数据。扩展不含统计分析和广告。

最后更新：2026 年 12 月 22 日

## 扩展读取什么

扩展只在 `https://github.com/` 下的页面运行，Chrome 不允许它访问其他网站。它会读取：

- **页面地址**，用来区分版本页、仓库首页和其他页面。
- **版本信息**，仅限版本页和仓库首页，包括仓库名称、仓库是否公开、版本标签、版本状态（如 Latest 和 Pre-release），以及文件的名称、大小、日期、链接和 SHA-256 校验值。扩展还会测量更新日志的长度，以便折叠过长的内容。
- **操作系统和处理器架构**，由 Chrome 提供，用来推荐能在你的电脑上运行的文件。
- **Chrome 的界面语言**，用来选择扩展自身的显示语言。

这些信息只用来显示推荐、文件列表和设置。除下一节列出的内容外，扩展不会保存任何信息。

## 扩展保存什么

| 内容 | 位置 | 保留到何时 |
| --- | --- | --- |
| 设置，包括是否启用扩展、语言、布局、默认系统和架构、是否折叠过长的日志、是否在仓库侧栏显示下载按钮 | Chrome 的扩展同步存储。如果你登录了 Chrome，这些设置可能还会保存到你的 Google 账号，并同步到你的其他设备 | 移除扩展 |
| 固定了平台的仓库，包括仓库名称和你选择的平台 | 仅保存在当前设备 | 取消固定或移除扩展 |
| 看过的版本的文件列表 | 标签页的内存 | 最多重复使用 5 分钟，刷新或关闭标签页后消失 |
| 仅本次使用的平台 | 标签页的内存 | 刷新页面或离开仓库 |

## 扩展发送什么

- **发送给 GitHub**：为了列出版本中的文件，扩展通过 HTTPS 向 `github.com` 请求文件列表。请求中包含仓库名称和版本标签。在 GitHub 页面上展开文件列表时，GitHub 自己也会发出同样的请求。Chrome 会附上你现有的 GitHub 登录会话，因此你有权访问的私有仓库也能使用。扩展不会读取你的密码、Cookie 或访问令牌。
- **发送给其他人**：没有。扩展不会向开发者或其他公司发送数据。上文提到的设置同步是 Chrome 自身的功能。

二维码和终端命令在你的电脑上生成。只有点击复制按钮时，扩展才会写入剪贴板，它从不读取剪贴板。点击链接后，文件直接从 GitHub 下载。

GitHub 依据其[隐私声明](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)处理这些请求。Google 依据其[隐私权政策](https://policies.google.com/privacy)处理同步的设置。

## 有限使用

扩展使用从 Chrome API 和 GitHub 页面获得的信息时，遵守 [Chrome 应用商店用户数据政策](https://developer.chrome.com/docs/webstore/program-policies/limited-use)，包括其中的「有限使用」要求。这些信息只用于本政策描述的功能，不会出售，不会用于广告或信用评估，开发者和其他任何人都不会查看。除了上文所述的 GitHub 请求和 Chrome 同步，信息不会转交给第三方。

## 你可以做什么

- 在扩展弹窗中关闭扩展。关闭后，扩展不再改动 GitHub 页面，也不再请求文件列表。
- 关闭仓库侧栏的下载按钮。关闭后，扩展不再在仓库首页请求文件列表。
- 取消固定平台，即可删除已保存的仓库名称。
- 移除扩展，即可删除它在你设备上的数据。如果你登录了 Chrome，可以在 [chrome.google.com/data](https://chrome.google.com/data) 删除 Google 账号中的 Chrome 数据。

## 产品网站

[扩展的网站](https://dipsysu.github.io/release-pick-for-github/zh/)托管在 GitHub Pages 上，不使用 Cookie，也没有统计分析。出于安全目的，GitHub 会记录访问者的 IP 地址。

## 变更与联系方式

如果以后的版本改变了处理数据的方式，本政策会随该版本一起更新，并修改日期。

如有疑问，请[在 GitHub 上提交 issue](https://github.com/DipsySu/release-pick-for-github/issues)。issue 是公开的，请不要写入个人信息。

Release Pick for GitHub 是独立项目，与 GitHub 公司没有关联，也未经其认可或背书。

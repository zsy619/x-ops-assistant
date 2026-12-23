(() => {
  if (!isRuntimeAlive()) return;
  if (isSameLiveSession()) return;
  teardownPreviousSession();

  const CONTENT_REV = "0.29.2";
  const MAX_WECHAT = 16000;
  const MAX_GITHUB = 48000;
  let lastSignature = "";
  let hrefTimer = 0;
  let hrefObserver = null;
  let emitTimer = 0;
  let lastHref = location.href;
  let emitGeneration = 0;

  const onMessage = (message, _sender, sendResponse) => {
    if (!message?.type) return;
    if (message.type !== "PING" && message.type !== "GET_PAGE_CONTEXT") return;
    Promise.resolve()
      .then(() => (message.type === "PING" ? { ready: true, rev: CONTENT_REV } : collectSourceContext()))
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));
    return true;
  };
  chrome.runtime.onMessage.addListener(onMessage);
  startTracking();
  markLiveSession();
  globalThis.__xopsSourceCleanup = () => {
    try {
      chrome.runtime.onMessage.removeListener(onMessage);
    } catch {
      // runtime may already be gone
    }
    clearInterval(hrefTimer);
    clearTimeout(emitTimer);
    hrefObserver?.disconnect();
    window.removeEventListener("popstate", scheduleEmit);
    window.removeEventListener("hashchange", scheduleEmit);
    document.removeEventListener("visibilitychange", onSourceVisibility);
  };

  function isRuntimeAlive() {
    try {
      return Boolean(chrome.runtime?.id);
    } catch {
      return false;
    }
  }

  function isSameLiveSession() {
    try {
      return globalThis.__xopsSourceMarker?.id === chrome.runtime.id && globalThis.__xopsSourceReady;
    } catch {
      return false;
    }
  }

  function markLiveSession() {
    globalThis.__xopsSourceMarker = chrome.runtime;
    globalThis.__xopsSourceReady = true;
  }

  function teardownPreviousSession() {
    try {
      globalThis.__xopsSourceCleanup?.();
    } catch {
      // previous session may already be invalid
    }
    globalThis.__xopsSourceCleanup = null;
    globalThis.__xopsSourceReady = false;
  }

  function onSourceVisibility() {
    if (document.hidden) hrefObserver?.disconnect();
    else hrefObserver?.observe(document.documentElement, { childList: true, subtree: true });
  }

  function startTracking() {
    window.addEventListener("popstate", scheduleEmit);
    window.addEventListener("hashchange", scheduleEmit);
    document.addEventListener("visibilitychange", onSourceVisibility);
    const observer = new MutationObserver(() => scheduleEmit());
    observer.observe(document.documentElement, { childList: true, subtree: true });
    hrefTimer = setInterval(() => {
      if (location.href === lastHref) return;
      lastHref = location.href;
      scheduleEmit();
    }, 800);
    hrefObserver = observer;
    scheduleEmit();
  }

  function scheduleEmit() {
    clearTimeout(emitTimer);
    emitTimer = setTimeout(flushEmit, 400);
  }

  function flushEmit() {
    const generation = ++emitGeneration;
    collectSourceContext()
      .then((context) => {
        if (generation !== emitGeneration) return;
        const signature = [context.url, context.tweetText, context.pageKind, context.readError || ""].join("|");
        if (signature === lastSignature) return;
        lastSignature = signature;
        chrome.runtime.sendMessage({ type: "PAGE_CONTEXT_UPDATED", payload: context }).catch(() => {});
      })
      .catch(() => {});
  }

  async function collectSourceContext() {
    const host = pageHost();
    if (host === "mp.weixin.qq.com") return readWechatArticle();
    if (host === "github.com") return readGithubPage();
    if (host === "gitlab.com" || host === "gitee.com") return readRepoPage(host === "gitlab.com" ? "gitlab" : "gitee");
    if (host === "zhihu.com" || host.endsWith(".zhihu.com")) {
      if (!/\/p\/\d+|\/answer\/\d+|\/question\/\d+/.test(location.pathname)) {
        return emptyContext("zhihu", "请打开一篇知乎文章或回答后再刷新。");
      }
      return readZhihuPage();
    }
    if (host === "juejin.cn") {
      if (!/\/post\/\d+/.test(location.pathname)) return emptyContext("juejin", "请打开一篇掘金文章后再刷新。");
      return readArticlePage("juejin", "掘金", ["h1.article-title", "h1"], [".markdown-body", "article", ".article-content"]);
    }
    if (host === "segmentfault.com") {
      if (!/\/a\/\d+/.test(location.pathname)) return emptyContext("segmentfault", "请打开一篇思否文章后再刷新。");
      return readArticlePage("segmentfault", "思否", ["h1"], [".article-content", "article", ".markdown-body"]);
    }
    if (host === "weibo.com" || host === "m.weibo.cn") {
      if (!/\/(detail|status)\//.test(location.pathname) && !/\/\d{5,}\/[A-Za-z0-9]+/.test(location.pathname)) {
        return emptyContext("weibo", "请打开一条微博详情后再刷新。");
      }
      if (loginWall("weibo")) return emptyContext("weibo", "当前微博页需要登录后才能读到正文。请先登录，或选中文字后再刷新。");
      return readWeiboPage();
    }
    if (host.endsWith("okjike.com")) return readArticlePage("jike", "即刻", ["h1"], ["article", ".content", "main"]);
    if (host === "medium.com" || host.endsWith(".medium.com")) {
      if (!/\/p\/|\/@[^/]+\/[^/]+/.test(location.pathname) && location.pathname.split("/").filter(Boolean).length < 2) {
        return emptyContext("medium", "请打开一篇 Medium 文章后再刷新。");
      }
      return readArticlePage("medium", "Medium", ["h1"], ["article", ".meteredContent", "section"]);
    }
    if (host.endsWith("substack.com")) {
      if (!/\/p\//.test(location.pathname)) return emptyContext("substack", "请打开一篇 Substack 文章后再刷新。");
      return readArticlePage("substack", "Substack", ["h1"], ["article", ".available-content", ".body"]);
    }
    if (host === "arxiv.org") {
      if (/\/pdf\//.test(location.pathname)) return emptyContext("arxiv", "PDF 页读不到稳定正文。请打开摘要页或 HTML 页后再刷新。");
      if (!/\/(abs|html)\//.test(location.pathname)) return emptyContext("arxiv", "请打开一篇 arXiv 摘要页后再刷新。");
      return readArxivPage();
    }
    if (host === "huggingface.co") {
      const parts = location.pathname.split("/").filter(Boolean);
      const listing = parts.length === 0 || (["models", "datasets", "spaces", "papers"].includes(parts[0]) && parts.length < 3);
      if (listing) {
        return emptyContext("huggingface", "请打开一个具体的模型、数据集或论文页面后再刷新。");
      }
      return readArticlePage("huggingface", "Hugging Face", ["h1"], [".prose", ".model-card", "article", "main"]);
    }
    if (host === "news.ycombinator.com") {
      if (!/[?&]id=\d+/.test(location.search)) return emptyContext("hackernews", "请打开一条 Hacker News 讨论后再刷新。");
      return readHackerNewsPage();
    }
    if (host === "bilibili.com") {
      if (!/\/video\//.test(location.pathname)) return emptyContext("bilibili", "请打开一个 Bilibili 视频页后再刷新。");
      return readVideoPage("bilibili", "Bilibili", ["h1.video-title", ".video-title", "h1"], [".video-desc-container .desc-info-text", ".basic-desc-info", "#v_desc", ".up-description"]);
    }
    if (host === "youtube.com" || host === "youtu.be") {
      if (host === "youtube.com" && !location.pathname.startsWith("/watch") && !location.pathname.startsWith("/shorts")) {
        return emptyContext("youtube", "请打开一个 YouTube 视频页后再刷新。");
      }
      return readVideoPage("youtube", "YouTube", ["h1", "h1.ytd-watch-metadata"], ["#description", "ytd-text-inline-expander", "#description-inline-expander"]);
    }
    if (host === "xiaohongshu.com") {
      if (!/\/explore\/|\/discovery\/item\//.test(location.pathname)) return emptyContext("xiaohongshu", "请打开一条小红书笔记后再刷新。");
      if (loginWall("xiaohongshu")) return emptyContext("xiaohongshu", "当前小红书页需要登录后才能读到笔记正文。请先登录，或选中文字后再刷新。");
      return readGuardedPage("xiaohongshu", "小红书", ["#detail-title", "h1"], ["#detail-desc", ".note-text", ".desc"]);
    }
    if (host === "linkedin.com") {
      if (!/\/feed\/update\/|\/posts\/|\/pulse\//.test(location.pathname)) return emptyContext("linkedin", "请打开一条 LinkedIn 帖子或文章后再刷新。");
      if (loginWall("linkedin")) return emptyContext("linkedin", "当前 LinkedIn 页需要登录后才能读到正文。请先登录，或选中文字后再刷新。");
      return readGuardedPage("linkedin", "LinkedIn", ["h1"], [".feed-shared-update-v2", ".update-components-text", "article"]);
    }
    if (host === "reddit.com") {
      if (!/\/comments\//.test(location.pathname)) return emptyContext("reddit", "请打开一条 Reddit 帖子后再刷新。");
      return readRedditPage();
    }
    if (host === "producthunt.com") {
      if (!/\/posts\//.test(location.pathname)) return emptyContext("producthunt", "请打开一个 Product Hunt 产品页后再刷新。");
      return readArticlePage("producthunt", "Product Hunt", ["h1"], ["[data-test='header']", "main", "article"]);
    }
    if (host === "csdn.net" || host.endsWith(".csdn.net")) {
      if (!/\/article\/details\/\d+/.test(location.pathname)) return emptyContext("csdn", "请打开一篇 CSDN 文章后再刷新。");
      return readArticlePage("csdn", "CSDN", ["h1.title-article", "h1"], ["#content_views", "article", ".blog-content-box"]);
    }
    if (host === "cnblogs.com" || host.endsWith(".cnblogs.com")) {
      if (!/\/p\/\d+|\/articles\/\d+|\/archive\//.test(location.pathname)) return emptyContext("cnblogs", "请打开一篇博客园文章后再刷新。");
      return readArticlePage("cnblogs", "博客园", ["#cb_post_title_url", ".postTitle", "h1"], ["#cnblogs_post_body", "article"]);
    }
    if (host === "stackoverflow.com") {
      if (!/\/questions\/\d+/.test(location.pathname)) return emptyContext("stackoverflow", "请打开一个 Stack Overflow 问题页后再刷新。");
      return readStackOverflowPage();
    }
    if (host === "npmjs.com") {
      if (!/^\/package\//.test(location.pathname)) return emptyContext("npm", "请打开一个 npm 软件包页面后再刷新。");
      return readArticlePage("npm", "npm", ["h1"], ["#tabpanel-readme", "#readme", "article", "main"]);
    }
    if (host === "pypi.org") {
      if (!/^\/project\//.test(location.pathname)) return emptyContext("pypi", "请打开一个 PyPI 项目页面后再刷新。");
      return readArticlePage("pypi", "PyPI", ["h1"], [".project-description", "article", "main"]);
    }
    if (host === "yuque.com" || host.endsWith(".yuque.com")) {
      if (location.pathname.split("/").filter(Boolean).length < 2) return emptyContext("yuque", "请打开一篇语雀文档后再刷新。");
      await waitFor(() => firstText([".ne-viewer-body", ".lake-content", "h1"]), 40);
      if (!firstText([".ne-viewer-body", ".lake-content", "article"])) {
        return emptyContext("yuque", "语雀正文还没加载出来。请等页面展开，或选中文字后再刷新。");
      }
      return readArticlePage("yuque", "语雀", ["h1"], [".ne-viewer-body", "article", ".lake-content"]);
    }
    if (host === "notion.so" || host.endsWith(".notion.site")) {
      await waitFor(() => firstText([".notion-page-content", "h1", "article"]), 40);
      if (!firstText([".notion-page-content", "article", "main"])) {
        return emptyContext("notion", "Notion 正文还没加载出来。请等页面展开，或选中文字后再刷新。");
      }
      return readArticlePage("notion", "Notion", ["h1"], [".notion-page-content", "main", "article"]);
    }
    if (host === "feishu.cn" || host.endsWith(".feishu.cn") || host.endsWith(".larksuite.com")) {
      await waitFor(() => firstText([".wiki-content", ".doc-content", "h1"]), 40);
      if (!firstText([".wiki-content", ".doc-content", "article", "main"])) {
        return emptyContext("feishu", "飞书文档正文还没加载出来。请等页面展开，或选中文字后再刷新。");
      }
      return readArticlePage("feishu", "飞书", ["h1"], [".wiki-content", ".doc-content", "article", "main"]);
    }
    return readGenericArticle();
  }

  async function readWechatArticle() {
    await waitFor(() => textOf("#js_content") || textOf("#activity-name"));
    const title = textOf("#activity-name") || textOf("h1.rich_media_title") || metaContent("og:title");
    const author = textOf("#js_name") || textOf(".rich_media_meta_nickname") || metaContent("og:article:author");
    const published = textOf("#publish_time");
    const bodyNode = document.querySelector("#js_content");
    const body = clip(cleanNodeText(bodyNode), MAX_WECHAT);
    const imageAlts = [...(bodyNode?.querySelectorAll("img") || [])]
      .map((img) => String(img.getAttribute("alt") || img.getAttribute("data-caption") || "").trim())
      .filter((item) => item.length >= 2)
      .slice(0, 6);
    const selection = String(window.getSelection?.() || "").trim();
    const selected = selection.length >= 20 ? selection : "";
    if (!body && !selected) {
      const pageText = document.body?.textContent || "";
      const blocked = textOf("#js_tags_preview_toast, .share_notice, #js_preview_area") || /环境异常|请在微信客户端打开|验证/.test(pageText);
      const missingArticle = !document.querySelector("#js_content, #activity-name");
      return emptyContext(
        "wechat",
        blocked
          ? "这篇公众号文章被登录墙或验证页拦住了。请在微信里打开，或完成验证后再刷新。"
          : missingArticle
            ? "当前页不是可阅读的公众号文章。请打开一篇文章详情后再刷新。"
            : "没有读到公众号正文。请打开一篇可阅读的文章后再刷新。"
      );
    }
    return {
      url: location.href,
      tweetUrl: location.href,
      pageTitle: title || document.title,
      pageKind: "wechat",
      sourceKind: "wechat",
      author,
      handle: "",
      tweetText: [`来源：${title || document.title}`, author ? `作者：${author}` : "", published ? `发布时间：${published}` : "", `链接：${location.href}`, selected || body, imageAlts.length ? `配图说明：${imageAlts.join("；")}` : ""].filter(Boolean).join("\n\n"),
      pageText: body,
      selection: selected,
      published,
      replies: [],
      replyCount: 0,
      metrics: {},
      keywords: [],
      searchResults: [],
      rev: CONTENT_REV,
      capturedAt: new Date().toISOString(),
    };
  }

  async function readGithubPage() {
    const info = parseGithubLocation(location.href);
    if (!info) return emptyContext("github", "当前 GitHub 页还不能作为材料。请打开仓库首页、文件、Issue、Discussion、Release 或 PR。");
    const rawSelection = String(window.getSelection?.() || "").trim();
    const selection = rawSelection.length >= selectionMin("github") ? rawSelection : "";
    let body = "";
    let pageKind = "github";
    let title = document.title;
    if (info.kind === "file") {
      pageKind = "github-file";
      title = `${info.owner}/${info.repo}/${info.path}`;
      if (isNoisyRepoFile(info.path)) {
        return emptyContext("github-file", "这是锁文件、压缩产物或生成文件。请改开 README、Issue 或源码文件后再刷新。");
      }
      body = selection || (await readGithubFile(info));
      if (body.length > 20000) {
        return emptyContext("github-file", "这个文件太长，不适合直接当材料。请改开 README，或只选中要改写的片段。");
      }
    } else if (info.kind === "issue" || info.kind === "pr" || info.kind === "discussion") {
      const readme = await readRepoCoreReadme(info, "github");
      if (readme) {
        pageKind = "github-readme";
        title = `${info.owner}/${info.repo}`;
        body = readme;
      } else {
        pageKind = info.kind === "pr" ? "github-pr" : info.kind === "discussion" ? "github-discussion" : "github-issue";
        await waitFor(() => issueTitle() || issueBody());
        title = issueTitle() || title;
        body = selection || issueBody();
      }
    } else if (info.kind === "release") {
      pageKind = "github-release";
      await waitFor(() => releaseNotes());
      title = `${info.owner}/${info.repo} ${info.number}`;
      body = selection || releaseNotes();
    } else if (info.kind === "wiki") {
      pageKind = "github-wiki";
      await waitFor(() => readmeText());
      title = `${info.owner}/${info.repo} wiki`;
      body = selection || readmeText();
    } else if (info.kind === "readme") {
      pageKind = "github-readme";
      await waitFor(() => readmeText());
      title = `${info.owner}/${info.repo}`;
      body = selection || readmeText();
    }
    body = clip(body, MAX_GITHUB);
    if (!body) {
      return emptyContext(pageKind, info.kind === "file" ? "没有读到可用的源码正文。如果这是图片、压缩包或其他二进制文件，请改开 README、Issue 或文本文件。" : "没有读到可用的 README、Wiki、文件、Issue 或 PR 正文。请打开对应页面后再刷新。");
    }
    const header = [
      `仓库：${info.owner}/${info.repo}`,
      ...repoFacts(),
      info.path ? `文件：${info.path}` : "",
      pageKind === "github-readme" ? "" : info.number ? `编号：#${info.number}` : "",
      `链接：${pageKind === "github-readme" ? `https://github.com/${info.owner}/${info.repo}` : location.href}`,
    ]
      .filter(Boolean)
      .join("\n");
    return {
      url: location.href,
      tweetUrl: location.href,
      pageTitle: title,
      pageKind,
      sourceKind: "github",
      author: info.owner,
      handle: info.repo,
      tweetText: `${header}\n\n${title}\n\n${body}`,
      pageText: body,
      selection,
      replies: [],
      replyCount: 0,
      metrics: {},
      keywords: [],
      searchResults: [],
      sourceMeta: info,
      rev: CONTENT_REV,
      capturedAt: new Date().toISOString(),
    };
  }

  async function readGithubFile(info, sourceKind = "github") {
    const rawLink = document.querySelector('a[data-testid="raw-button"], a[href*="/raw/"], a[href*="/-/raw/"]');
    const rawUrl = rawLink?.href || repoRawUrl(info, sourceKind);
    if (rawUrl) {
      try {
        const response = await fetch(rawUrl, { credentials: "include", signal: AbortSignal.timeout(8000) });
        const type = response.headers.get("content-type") || "";
        if (response.ok && !/text\/html|image\/|audio\/|video\/|octet-stream|pdf/i.test(type)) {
          const text = await response.text();
          if (text && !/^<!DOCTYPE html/i.test(text.trim()) && !text.includes("\u0000")) return text;
        }
      } catch {
        // fall through to the visible code
      }
    }
    const area = document.querySelector('textarea[data-testid="read-only-cursor-text-area"], textarea.react-blob-textarea');
    if (area?.value) return area.value;
    const codeRoot = document.querySelector(".react-code-lines, [data-testid='code-lines-container'], table.highlight");
    if (codeRoot) {
      return [...codeRoot.querySelectorAll(".react-code-line-contents, .blob-code-inner, td.blob-code")]
        .map((node) => node.textContent || "")
        .join("\n");
    }
    return "";
  }

  function repoFacts() {
    const about = firstText([
      '[data-testid="repository-description"]',
      "p.f4.my-3",
      ".BorderGrid-cell p.f4",
      ".project-home-desc",
      ".project-desc",
    ]) || metaContent("og:description") || metaContent("description");
    const stars = repoCount("star");
    const forks = repoCount("fork");
    const language = firstText(['[itemprop="programmingLanguage"]', '[data-testid="repository-language"]', ".repository-lang-stats .lang", ".project-language"]);
    const topics = [...document.querySelectorAll("a.topic-tag, a[data-octo-click='topic_click'], .topic-tag")]
      .map((node) => String(node.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .filter((item, index, all) => all.indexOf(item) === index)
      .slice(0, 8);
    return [
      about ? `简介：${about}` : "",
      stars ? `Star：${stars}` : "",
      forks ? `Fork：${forks}` : "",
      language ? `语言：${language}` : "",
      topics.length ? `主题：${topics.join("、")}` : "",
    ].filter(Boolean);
  }

  function repoCount(kind) {
    const counter = document.querySelector(kind === "star" ? "#repo-stars-counter-star" : "#repo-network-counter");
    const titled = String(counter?.getAttribute("title") || counter?.textContent || "").replace(/\s+/g, " ").trim();
    if (titled) return titled;
    const hrefPart = kind === "star" ? "/stargazers" : "/forks";
    const link = [...document.querySelectorAll(`a[href$="${hrefPart}"], a[href*="${hrefPart}?"]`)].find((node) => node.textContent);
    const labeled = String(link?.getAttribute("aria-label") || link?.getAttribute("title") || "").replace(/\s+/g, " ").trim();
    if (labeled) return labeled;
    const text = String(link?.textContent || "").replace(/\s+/g, " ").trim();
    return text;
  }

  function readmeText() {
    return cleanNodeText(
      document.querySelector("#readme article, [data-testid='readme'] article, [data-testid='readme-content'], .readme-holder, .file-content .md, article.markdown-body")
    ) || cleanNodeText(document.querySelector("#readme .markdown-body, [data-testid='readme'] .markdown-body"));
  }

  async function readRepoCoreReadme(info, sourceKind = "github") {
    for (const url of repoReadmeRawUrls(info, sourceKind)) {
      try {
        const response = await fetch(url, { credentials: "include", signal: AbortSignal.timeout(8000) });
        const type = response.headers.get("content-type") || "";
        if (!response.ok || /text\/html|image\/|octet-stream/i.test(type)) continue;
        const text = (await response.text()).trim();
        if (text && !/^<!DOCTYPE html/i.test(text) && !text.includes("\u0000")) return text;
      } catch {
        // try the next README path
      }
    }
    return "";
  }

  function repoReadmeRawUrls(info, sourceKind = "github") {
    const names = ["README.md", "readme.md", "README.rst", "README"];
    if (sourceKind === "gitlab") {
      return names.map((name) => `https://gitlab.com/${info.owner}/${info.repo}/-/raw/HEAD/${name}`);
    }
    if (sourceKind === "gitee") {
      return names.map((name) => `https://gitee.com/${info.owner}/${info.repo}/raw/master/${name}`);
    }
    return names.map((name) => `https://github.com/${info.owner}/${info.repo}/raw/HEAD/${name}`);
  }

  function issueTitle() {
    return textOf('[data-testid="issue-title"], .js-issue-title, bdi.js-issue-title, h1');
  }

  function releaseNotes() {
    return cleanNodeText(
      document.querySelector("[data-testid='release-body'], .release-body, .markdown-body, article")
    );
  }

  function issueBody() {
    const root = document.querySelector('[data-testid="issue-body"]');
    const nested = root?.querySelector('.markdown-body, .js-comment-body, [data-testid="markdown-body"]');
    return cleanNodeText(nested || root || document.querySelector(".js-comment-body, .comment-body.markdown-body, .markdown-body"));
  }

  function emptyContext(pageKind, reason) {
    return {
      url: location.href,
      tweetUrl: location.href,
      pageTitle: document.title,
      pageKind,
      sourceKind: detectLocalSourceKind(),
      author: "",
      tweetText: "",
      pageText: "",
      selection: "",
      replies: [],
      replyCount: 0,
      metrics: {},
      keywords: [],
      searchResults: [],
      readError: reason,
      rev: CONTENT_REV,
      capturedAt: new Date().toISOString(),
    };
  }

  function parseGithubLocation(url) {
    try {
      const parsed = new URL(url);
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts.length < 2) return null;
      const [owner, repo, section, ...rest] = parts;
      if (!section) return { owner, repo, kind: "readme", ref: "", path: "", number: "" };
      if (section === "blob" || section === "blame") {
        if (rest[0] === "refs" && rest[1] === "heads" && rest[2]) {
          return { owner, repo, kind: "file", ref: rest.slice(0, 3).join("/"), path: decodePath(rest.slice(3).join("/")), number: "" };
        }
        return { owner, repo, kind: "file", ref: rest[0] || "", path: decodePath(rest.slice(1).join("/")), number: "" };
      }
      if (section === "issues" && rest[0]) return { owner, repo, kind: "issue", ref: "", path: "", number: rest[0] };
      if (section === "discussions" && rest[0]) return { owner, repo, kind: "discussion", ref: "", path: "", number: rest[0] };
      if (section === "wiki") return { owner, repo, kind: "wiki", ref: "", path: decodePath(rest.join("/")), number: "" };
      if (section === "pull" && rest[0]) return { owner, repo, kind: "pr", ref: "", path: "", number: rest[0] };
      if (section === "releases" && rest[0] === "tag" && rest[1]) {
        return { owner, repo, kind: "release", ref: "", path: "", number: decodeURIComponent(rest.slice(1).join("/")) };
      }
      if (section === "tree") return { owner, repo, kind: "readme", ref: rest[0] || "", path: "", number: "" };
      return null;
    } catch {
      return null;
    }
  }

  async function readRepoPage(sourceKind) {
    const info = parseRepoLocation(location.href);
    if (!info || info.kind === "other") {
      return emptyContext(sourceKind, "当前仓库页还不能作为材料。请打开 README、文件、Issue 或合并请求。");
    }
    const rawSelection = String(window.getSelection?.() || "").trim();
    const selection = rawSelection.length >= selectionMin(sourceKind) ? rawSelection : "";
    let body = "";
    let pageKind = sourceKind;
    let title = document.title;
    if (info.kind === "file") {
      pageKind = `${sourceKind}-file`;
      title = `${info.owner}/${info.repo}/${info.path}`;
      if (isNoisyRepoFile(info.path)) {
        return emptyContext(`${sourceKind}-file`, "这是锁文件、压缩产物或生成文件。请改开 README、Issue 或源码文件后再刷新。");
      }
      body = selection || (await readGithubFile(info, sourceKind));
    } else if (info.kind === "issue" || info.kind === "pr" || info.kind === "discussion") {
      const readme = await readRepoCoreReadme(info, sourceKind);
      if (readme) {
        pageKind = `${sourceKind}-readme`;
        title = `${info.owner}/${info.repo}`;
        body = readme;
      } else {
        pageKind = info.kind === "pr" ? `${sourceKind}-pr` : info.kind === "discussion" ? `${sourceKind}-discussion` : `${sourceKind}-issue`;
        await waitFor(() => issueTitle() || issueBody());
        title = issueTitle() || title;
        body = selection || issueBody();
      }
    } else if (info.kind === "release") {
      pageKind = `${sourceKind}-release`;
      await waitFor(() => releaseNotes());
      title = `${info.owner}/${info.repo} ${info.number}`;
      body = selection || releaseNotes();
    } else if (info.kind === "wiki") {
      pageKind = `${sourceKind}-wiki`;
      await waitFor(() => readmeText());
      title = `${info.owner}/${info.repo} wiki`;
      body = selection || readmeText();
    } else {
      pageKind = `${sourceKind}-readme`;
      await waitFor(() => readmeText());
      title = `${info.owner}/${info.repo}`;
      body = selection || readmeText();
    }
    return materialContext({
      sourceKind,
      pageKind,
      title,
      author: info.owner,
      handle: info.repo,
      body,
      selection,
      extra: [`仓库：${info.owner}/${info.repo}`, ...repoFacts(), info.path ? `文件：${info.path}` : "", String(pageKind).endsWith("-readme") ? "" : info.number ? `编号：#${info.number}` : ""],
      emptyReason: "没有读到可用的 README、文件或讨论正文。",
    });
  }

  async function readZhihuPage() {
    await waitFor(() => textOf("h1.Post-Title, h1.QuestionHeader-title, h1") || firstText([".Post-RichText", ".RichText", ".RichContent-inner"]));
    const title = textOf("h1.Post-Title, h1.QuestionHeader-title, h1") || document.title;
    const author = textOf(".AuthorInfo-name, .UserLink-link, .Post-Author .name");
    const body = firstText([".Post-RichText", ".RichContent-inner", ".RichText", "article"]);
    return materialContext({
      sourceKind: "zhihu",
      pageKind: location.pathname.includes("/p/") ? "zhihu-article" : "zhihu-answer",
      title,
      author,
      body,
      emptyReason: "没有读到知乎正文。请打开文章或回答后再刷新。",
    });
  }

  async function readArticlePage(sourceKind, label, titleSelectors, bodySelectors) {
    await waitFor(() => firstText(titleSelectors) || firstText(bodySelectors));
    const selection = String(window.getSelection?.() || "").trim();
    const selected = selection.length >= 20 ? selection : "";
    return materialContext({
      sourceKind,
      pageKind: sourceKind,
      title: firstText(titleSelectors) || metaContent("og:title") || document.title,
      author: metaContent("author") || textOf("[rel='author'], .author, .username"),
      body: selected || firstText(bodySelectors),
      selection: selected,
      emptyReason: `没有读到${label}正文。请打开具体文章后再刷新。`,
    });
  }

  async function readWeiboPage() {
    await waitFor(() => firstText([".detail_wbtext_4CRf9", "[node-type='feed_list_content']", ".weibo-text", "article"]));
    return materialContext({
      sourceKind: "weibo",
      pageKind: "weibo",
      title: document.title,
      author: textOf(".username, .head_name_24eEB, .m-text-cut"),
      body: firstText([".detail_wbtext_4CRf9", "[node-type='feed_list_content']", ".weibo-text", "article"]),
      emptyReason: "没有读到微博正文。请打开一条微博详情后再刷新。",
    });
  }

  async function readArxivPage() {
    await waitFor(() => textOf("h1.title") || textOf("blockquote.abstract"));
    const title = textOf("h1.title").replace(/^Title:\s*/i, "") || document.title;
    const authors = textOf(".authors").replace(/^Authors:\s*/i, "");
    const abstract = textOf("blockquote.abstract").replace(/^Abstract:\s*/i, "");
    const htmlBody = abstract || firstText([".ltx_abstract", "article.ltx_document", "article", "main"]);
    return materialContext({
      sourceKind: "arxiv",
      pageKind: location.pathname.includes("/html/") ? "arxiv-html" : "arxiv",
      title,
      author: authors,
      body: htmlBody,
      extra: [abstract ? "材料范围：只读取论文标题、作者和摘要。" : "材料范围：当前是 HTML 页，读取可见正文，不读取 PDF。"],
      emptyReason: "没有读到 arXiv 摘要或 HTML 正文。请打开论文摘要页后再刷新。",
    });
  }

  async function readHackerNewsPage() {
    await waitFor(() => textOf(".titleline, .title a"));
    const title = textOf(".titleline a, .title a") || document.title;
    const link = document.querySelector(".titleline a, .title a")?.href || "";
    const comments = [...document.querySelectorAll(".commtext")]
      .slice(0, 5)
      .map((node, index) => `${index + 1}. ${cleanNodeText(node)}`)
      .filter((item) => item.length > 4);
    return materialContext({
      sourceKind: "hackernews",
      pageKind: "hackernews",
      title,
      author: textOf(".hnuser"),
      body: [link ? `原文链接：${link}` : "", comments.length ? `讨论摘录：\n${comments.join("\n")}` : ""].filter(Boolean).join("\n\n"),
      emptyReason: "没有读到 Hacker News 帖子。请打开一条讨论后再刷新。",
    });
  }

  async function readVideoPage(sourceKind, label, titleSelectors, bodySelectors) {
    await waitFor(() => firstText(titleSelectors) || firstText(bodySelectors));
    const captions = joinedText([".bpx-player-subtitle-panel-text", ".ytd-transcript-segment-renderer", "#segments-container .segment-text", "#segments-container"]);
    const description = firstText(bodySelectors).replace(/^[-–—]\s*/, "").trim();
    return materialContext({
      sourceKind,
      pageKind: sourceKind,
      title: firstText(titleSelectors) || document.title,
      author: textOf(".up-name, #channel-name, ytd-channel-name"),
      body: [description, captions ? `可见字幕：\n${captions}` : "页面上没有读到字幕。以下内容只根据标题和简介，不代表已经看过视频。"].filter(Boolean).join("\n\n"),
      extra: [`材料范围：只读取${label}页面上可见的标题、简介和字幕。`],
      emptyReason: `没有读到${label}的标题或简介。`,
    });
  }

  async function readGuardedPage(sourceKind, label, titleSelectors, bodySelectors) {
    await waitFor(() => firstText(bodySelectors) || String(window.getSelection?.() || "").trim());
    const selection = String(window.getSelection?.() || "").trim();
    const selected = selection.length >= 20 ? selection : "";
    const body = selected || firstText(bodySelectors);
    if (!selected && body.length < 40) {
      return emptyContext(sourceKind, `${label}正文当前不可见。请先展开内容，或选中文字后再刷新。`);
    }
    return materialContext({
      sourceKind,
      pageKind: sourceKind,
      title: firstText(titleSelectors) || document.title,
      author: textOf(".author, .username, .update-components-actor__name"),
      body,
      selection: selected,
      emptyReason: `没有读到${label}正文。`,
    });
  }

  async function readRedditPage() {
    await waitFor(() => textOf("h1") || firstText(["[data-test-id='post-content']", ".Post", "shreddit-post"]));
    const comments = [...document.querySelectorAll("[id^='t1_'] .md, shreddit-comment")]
      .slice(0, 5)
      .map((node, index) => `${index + 1}. ${cleanNodeText(node)}`)
      .filter((item) => item.length > 4);
    return materialContext({
      sourceKind: "reddit",
      pageKind: "reddit",
      title: textOf("h1") || document.title,
      author: textOf("[data-testid='post_author_link'], .author"),
      body: [firstText(["[data-test-id='post-content']", ".Post", "article"]), comments.length ? `评论摘录：\n${comments.join("\n")}` : ""].filter(Boolean).join("\n\n"),
      emptyReason: "没有读到 Reddit 帖子正文。请打开一条帖子后再刷新。",
    });
  }

  async function readStackOverflowPage() {
    await waitFor(() => textOf("h1") || document.querySelector(".js-post-body, .s-prose"));
    const answers = [...document.querySelectorAll(".answer .js-post-body, .answer .s-prose")]
      .slice(0, 3)
      .map((node, index) => `回答 ${index + 1}：${cleanNodeText(node)}`);
    return materialContext({
      sourceKind: "stackoverflow",
      pageKind: "stackoverflow",
      title: textOf("h1") || document.title,
      author: textOf(".user-details a"),
      body: [cleanNodeText(document.querySelector(".question .js-post-body, .question .s-prose")), ...answers].filter(Boolean).join("\n\n"),
      emptyReason: "没有读到 Stack Overflow 问题正文。",
    });
  }

  async function readGenericArticle() {
    await waitFor(() => document.querySelector("article, main, [role='main']") || document.body);
    const selection = String(window.getSelection?.() || "").trim();
    const selected = selection.length >= selectionMin("web") ? selection : "";
    const body = selected || extractReadableText();
    const score = readabilityScore(body);
    if (!selected && (body.length < 80 || score < 0.35)) {
      return emptyContext("web", `没有稳定读到正文（可读性 ${Math.round(score * 100)}）。请选中要改写的文字后再刷新。`);
    }
    return materialContext({
      sourceKind: "web",
      pageKind: "web",
      title: metaContent("og:title") || textOf("h1") || document.title,
      author: metaContent("author") || metaContent("og:article:author"),
      body,
      selection: selected,
      extra: ["材料范围：通用网页读取。如果正文不准，请先选中文字再刷新。"],
      emptyReason: "没有读到网页正文。",
    });
  }

  function materialContext({ sourceKind, pageKind, title, author = "", handle = "", body = "", selection = "", extra = [], emptyReason }) {
    const picked = String(selection || window.getSelection?.() || "").trim();
    const useSelection = picked.length >= selectionMin(sourceKind);
    const text = clip(useSelection ? picked : body, 16000);
    if (!text) return emptyContext(pageKind || sourceKind, emptyReason);
    const header = [`来源：${title || document.title}`, author ? `作者：${author}` : "", `链接：${location.href}`, ...extra].filter(Boolean).join("\n");
    return {
      url: location.href,
      tweetUrl: location.href,
      pageTitle: title || document.title,
      pageKind: pageKind || sourceKind,
      sourceKind,
      author,
      handle,
      tweetText: `${header}\n\n${text}`,
      pageText: text,
      selection: useSelection ? picked : "",
      replies: [],
      replyCount: 0,
      metrics: {},
      keywords: [],
      searchResults: [],
      rev: CONTENT_REV,
      capturedAt: new Date().toISOString(),
    };
  }

  function extractReadableText() {
    const selectors = ["article", "[itemprop='articleBody']", "main", "[role='main']", ".post-content", ".article-content", ".markdown-body", "#content"];
    for (const selector of selectors) {
      let best = "";
      for (const node of document.querySelectorAll(selector)) {
        const text = cleanNodeText(node);
        if (text.length > best.length) best = text;
      }
      if (best.length >= 80) return best;
    }
    return cleanNodeText(document.body);
  }

  function pageHost() {
    const host = location.hostname.replace(/^www\./, "");
    if (host === "m.bilibili.com") return "bilibili.com";
    if (host === "m.youtube.com") return "youtube.com";
    return host;
  }

  function joinedText(selectors) {
    for (const selector of selectors) {
      const nodes = [...document.querySelectorAll(selector)];
      const text = nodes.map((node) => cleanNodeText(node)).filter(Boolean).join("\n");
      if (text) return text;
    }
    return "";
  }

  function firstText(selectors) {
    for (const selector of selectors) {
      const node = document.querySelector(selector);
      const text = cleanNodeText(node);
      if (text) return text;
    }
    return "";
  }

  function detectLocalSourceKind() {
    const host = pageHost();
    if (host === "mp.weixin.qq.com") return "wechat";
    if (host === "github.com") return "github";
    if (host === "gitlab.com") return "gitlab";
    if (host === "gitee.com") return "gitee";
    if (host === "zhihu.com" || host.endsWith(".zhihu.com")) return "zhihu";
    if (host === "juejin.cn") return "juejin";
    if (host === "segmentfault.com") return "segmentfault";
    if (host === "weibo.com" || host === "m.weibo.cn") return "weibo";
    if (host.endsWith("okjike.com")) return "jike";
    if (host === "medium.com" || host.endsWith(".medium.com")) return "medium";
    if (host.endsWith("substack.com")) return "substack";
    if (host === "arxiv.org") return "arxiv";
    if (host === "huggingface.co") return "huggingface";
    if (host === "news.ycombinator.com") return "hackernews";
    if (host === "bilibili.com") return "bilibili";
    if (host === "youtube.com" || host === "youtu.be") return "youtube";
    if (host === "xiaohongshu.com") return "xiaohongshu";
    if (host === "linkedin.com") return "linkedin";
    if (host === "reddit.com") return "reddit";
    if (host === "producthunt.com") return "producthunt";
    if (host.endsWith("csdn.net")) return "csdn";
    if (host.endsWith("cnblogs.com")) return "cnblogs";
    if (host === "stackoverflow.com") return "stackoverflow";
    if (host === "npmjs.com") return "npm";
    if (host === "pypi.org") return "pypi";
    if (host === "yuque.com" || host.endsWith(".yuque.com")) return "yuque";
    if (host === "notion.so" || host.endsWith(".notion.site")) return "notion";
    if (host.endsWith("feishu.cn") || host.endsWith("larksuite.com")) return "feishu";
    return "web";
  }

  function decodePath(value) {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  function repoRawUrl(info, sourceKind) {
    if (!info?.path) return "";
    const ref = String(info.ref || "HEAD").split("/").map(encodeURIComponent).join("/");
    const path = String(info.path).split("/").map(encodeURIComponent).join("/");
    if (sourceKind === "gitlab") return `https://gitlab.com/${info.owner}/${info.repo}/-/raw/${ref}/${path}`;
    if (sourceKind === "gitee") return `https://gitee.com/${info.owner}/${info.repo}/raw/${ref}/${path}`;
    return `https://github.com/${info.owner}/${info.repo}/raw/${ref}/${path}`;
  }

  function parseRepoLocation(url) {
    try {
      const parsed = new URL(url);
      const parts = parsed.pathname.split("/").filter(Boolean);
      let [owner, repo, section, ...rest] = parts;
      if (section === "-") {
        section = rest[0] || "";
        rest = rest.slice(1);
      }
      if (!owner || !repo) return null;
      if (!section) return { owner, repo, kind: "readme", ref: "", path: "", number: "" };
      if (["blob", "blame", "raw", "src"].includes(section)) {
        return { owner, repo, kind: "file", ref: rest[0] || "", path: decodePath(rest.slice(1).join("/")), number: "" };
      }
      if (section === "issues" && rest[0]) return { owner, repo, kind: "issue", ref: "", path: "", number: rest[0] };
      if (section === "discussions" && rest[0]) return { owner, repo, kind: "discussion", ref: "", path: "", number: rest[0] };
      if (section === "wikis" || section === "wiki") return { owner, repo, kind: "wiki", ref: "", path: decodePath(rest.join("/")), number: "" };
      if (["pull", "pulls", "merge_requests"].includes(section) && rest[0]) return { owner, repo, kind: "pr", ref: "", path: "", number: rest[0] };
      if (section === "releases" && rest[0]) return { owner, repo, kind: "release", ref: "", path: "", number: decodeURIComponent(rest[0]) };
      if (section === "tree") return { owner, repo, kind: "readme", ref: rest[0] || "", path: "", number: "" };
      return { owner, repo, kind: "other", ref: "", path: "", number: "" };
    } catch {
      return null;
    }
  }

  function cleanNodeText(node) {
    if (!node) return "";
    const clone = node.cloneNode(true);
    clone.querySelectorAll("script, style, noscript, svg, nav, footer, aside, .qr_code_pc, #js_tags_preview_toast, .recommend, .sidebar").forEach((item) => item.remove());
    return String(clone.textContent || "")
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function textOf(selector) {
    return String(document.querySelector(selector)?.textContent || "").replace(/\s+/g, " ").trim();
  }

  function metaContent(property) {
    return String(
      document.querySelector(`meta[property="${property}"], meta[name="${property}"]`)?.getAttribute("content") || ""
    ).trim();
  }

  function clip(text, max) {
    const value = String(text || "").trim();
    if (value.length <= max) return value;
    return `${value.slice(0, max).trim()}\n…（后文已截断）`;
  }

  async function waitFor(check, rounds = 20) {
    for (let i = 0; i < rounds; i += 1) {
      if (check()) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  function selectionMin(kind) {
    return ["github", "gitlab", "gitee", "github-file"].includes(kind) ? 8 : 20;
  }

  function isNoisyRepoFile(path = "") {
    return /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|composer\.lock)$/i.test(path)
      || /\.min\.(js|css)$/i.test(path)
      || /^(dist|build|node_modules)\//i.test(path);
  }

  function loginWall(kind = "") {
    const body = readableBodyFor(kind);
    if (body && body.length >= 40) return false;
    if (kind === "xiaohongshu") return Boolean(document.querySelector(".login-container, .login-modal, [class*='login']")) || /登录后查看|请登录/.test(document.body?.innerText || "");
    if (kind === "linkedin") return Boolean(document.querySelector(".authwall, .join-form, form.login__form")) || /加入领英|Sign in/.test(document.title);
    if (kind === "weibo") return Boolean(document.querySelector(".LoginCard, .woo-modal-main, [node-type='loginBtn']")) || /登录微博/.test(document.body?.innerText || "");
    return Boolean(document.querySelector("form[action*='login'], input[type='password']")) && !body;
  }

  function readableBodyFor(kind) {
    if (kind === "xiaohongshu") return firstText(["#detail-desc", ".note-text", ".desc", "article"]);
    if (kind === "linkedin") return firstText([".feed-shared-update-v2", ".update-components-text", "article"]);
    if (kind === "weibo") return firstText([".detail_wbtext_4CRf9", ".wbpro-feed-content", "article", ".weibo-text"]);
    return firstText(["article", "main"]);
  }

  function readabilityScore(text) {
    const value = String(text || "");
    if (!value) return 0;
    const sentences = value.split(/[。！？.!?]/).filter((item) => item.trim().length > 8).length;
    const density = Math.min(1, value.length / 400);
    const navPenalty = document.querySelectorAll("nav a, header a").length > 20 && value.length < 200 ? 0.3 : 0;
    return Math.max(0, Math.min(1, density * 0.6 + Math.min(1, sentences / 4) * 0.4 - navPenalty));
  }
})();

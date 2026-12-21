(() => {
  if (!isRuntimeAlive()) return;
  if (globalThis.__xopsSourceReady === chrome.runtime.id) return;
  globalThis.__xopsSourceReady = chrome.runtime.id;

  const CONTENT_REV = "0.15.0";
  const MAX_WECHAT = 16000;
  const MAX_GITHUB = 12000;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message?.type) return;
    if (message.type !== "PING" && message.type !== "GET_PAGE_CONTEXT") return;
    Promise.resolve()
      .then(() => (message.type === "PING" ? { ready: true, rev: CONTENT_REV } : collectSourceContext()))
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));
    return true;
  });

  collectSourceContext()
    .then((context) => {
      chrome.runtime.sendMessage({ type: "PAGE_CONTEXT_UPDATED", payload: context }).catch(() => {});
    })
    .catch(() => {});

  function isRuntimeAlive() {
    try {
      return Boolean(chrome.runtime?.id);
    } catch {
      return false;
    }
  }

  async function collectSourceContext() {
    const host = location.hostname.replace(/^www\./, "");
    if (host === "mp.weixin.qq.com") return readWechatArticle();
    if (host === "github.com") return readGithubPage();
    if (host === "gitlab.com" || host === "gitee.com") return readRepoPage(host === "gitlab.com" ? "gitlab" : "gitee");
    if (host === "zhihu.com" || host.endsWith(".zhihu.com")) return readZhihuPage();
    if (host === "juejin.cn") return readArticlePage("juejin", "掘金", ["h1.article-title", "h1"], [".markdown-body", "article", ".article-content"]);
    if (host === "segmentfault.com") return readArticlePage("segmentfault", "思否", ["h1"], [".article-content", "article", ".markdown-body"]);
    if (host === "weibo.com" || host === "m.weibo.cn") return readWeiboPage();
    if (host.endsWith("okjike.com")) return readArticlePage("jike", "即刻", ["h1"], ["article", ".content", "main"]);
    if (host === "medium.com" || host.endsWith(".medium.com")) return readArticlePage("medium", "Medium", ["h1"], ["article", "section"]);
    if (host.endsWith("substack.com")) return readArticlePage("substack", "Substack", ["h1"], ["article", ".available-content", ".body"]);
    if (host === "arxiv.org") return readArxivPage();
    if (host === "huggingface.co") return readArticlePage("huggingface", "Hugging Face", ["h1"], [".prose", "article", "main"]);
    if (host === "news.ycombinator.com") return readHackerNewsPage();
    if (host === "bilibili.com") return readVideoPage("bilibili", "Bilibili", ["h1.video-title", ".video-title", "h1"], [".video-desc-container .desc-info-text", ".basic-desc-info", "#v_desc", ".up-description"]);
    if (host === "youtube.com" || host === "youtu.be") return readVideoPage("youtube", "YouTube", ["h1", "h1.ytd-watch-metadata"], ["#description", "ytd-text-inline-expander", "#description-inline-expander"]);
    if (host === "xiaohongshu.com") return readGuardedPage("xiaohongshu", "小红书", ["#detail-title", "h1"], ["#detail-desc", ".note-text", ".desc"]);
    if (host === "linkedin.com") return readGuardedPage("linkedin", "LinkedIn", ["h1"], [".feed-shared-update-v2", ".update-components-text", "article"]);
    if (host === "reddit.com") return readRedditPage();
    if (host === "producthunt.com") return readArticlePage("producthunt", "Product Hunt", ["h1"], ["[data-test='header']", "main", "article"]);
    if (host === "csdn.net" || host.endsWith(".csdn.net")) return readArticlePage("csdn", "CSDN", ["h1.title-article", "h1"], ["#content_views", "article", ".blog-content-box"]);
    if (host === "cnblogs.com" || host.endsWith(".cnblogs.com")) return readArticlePage("cnblogs", "博客园", ["#cb_post_title_url", "h1"], ["#cnblogs_post_body", "article"]);
    if (host === "stackoverflow.com") return readStackOverflowPage();
    if (host === "npmjs.com") return readArticlePage("npm", "npm", ["h1"], ["#tabpanel-readme", "article", "main"]);
    if (host === "pypi.org") return readArticlePage("pypi", "PyPI", ["h1"], [".project-description", "article", "main"]);
    if (host === "yuque.com" || host.endsWith(".yuque.com")) return readArticlePage("yuque", "语雀", ["h1"], [".ne-viewer-body", "article", ".lake-content"]);
    if (host === "notion.so" || host.endsWith(".notion.site")) return readArticlePage("notion", "Notion", ["h1"], [".notion-page-content", "main", "article"]);
    if (host === "feishu.cn" || host.endsWith(".feishu.cn") || host.endsWith(".larksuite.com")) {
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
    const selection = String(window.getSelection?.() || "").trim();
    if (!body && !selection) {
      return emptyContext("wechat", "没有读到公众号正文。请打开一篇可阅读的文章后再刷新。");
    }
    return {
      url: location.href,
      tweetUrl: location.href,
      pageTitle: title || document.title,
      pageKind: "wechat",
      sourceKind: "wechat",
      author,
      handle: "",
      tweetText: selection || [title, body].filter(Boolean).join("\n\n"),
      pageText: body,
      selection,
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
    if (!info) return emptyContext("github", "当前 GitHub 页还不能作为材料。请打开仓库首页、文件、Issue 或 PR。");
    const selection = String(window.getSelection?.() || "").trim();
    let body = "";
    let pageKind = "github";
    let title = document.title;
    if (info.kind === "file") {
      pageKind = "github-file";
      title = `${info.owner}/${info.repo}/${info.path}`;
      body = selection || (await readGithubFile(info));
    } else if (info.kind === "issue" || info.kind === "pr") {
      pageKind = info.kind === "pr" ? "github-pr" : "github-issue";
      await waitFor(() => issueTitle() || issueBody());
      title = issueTitle() || title;
      body = selection || issueBody();
    } else if (info.kind === "readme") {
      pageKind = "github-readme";
      await waitFor(() => readmeText());
      title = `${info.owner}/${info.repo}`;
      body = selection || readmeText();
    }
    body = clip(body, MAX_GITHUB);
    if (!body) {
      return emptyContext(pageKind, "没有读到可用的 README、文件、Issue 或 PR 正文。请打开对应页面后再刷新。");
    }
    const header = [
      `仓库：${info.owner}/${info.repo}`,
      info.path ? `文件：${info.path}` : "",
      info.number ? `编号：#${info.number}` : "",
      `链接：${location.href}`,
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

  async function readGithubFile(info) {
    const rawLink = document.querySelector('a[data-testid="raw-button"], a[href*="/raw/"]');
    const rawUrl = rawLink?.href || (info.path ? `https://github.com/${info.owner}/${info.repo}/raw/${info.ref}/${info.path}` : "");
    if (rawUrl) {
      try {
        const response = await fetch(rawUrl, { credentials: "include" });
        const type = response.headers.get("content-type") || "";
        if (response.ok && !/text\/html/i.test(type)) {
          const text = await response.text();
          if (text && !/^<!DOCTYPE html/i.test(text.trim())) return text;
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

  function readmeText() {
    return cleanNodeText(
      document.querySelector("#readme article, [data-testid='readme'] article, [data-testid='readme-content'], .readme-holder, .file-content .md, article.markdown-body, .markdown-body")
    );
  }

  function issueTitle() {
    return textOf('[data-testid="issue-title"], .js-issue-title, bdi.js-issue-title, h1');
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
          return { owner, repo, kind: "file", ref: rest.slice(0, 3).join("/"), path: rest.slice(3).join("/"), number: "" };
        }
        return { owner, repo, kind: "file", ref: rest[0] || "", path: rest.slice(1).join("/"), number: "" };
      }
      if (section === "issues" && rest[0]) return { owner, repo, kind: "issue", ref: "", path: "", number: rest[0] };
      if (section === "pull" && rest[0]) return { owner, repo, kind: "pr", ref: "", path: "", number: rest[0] };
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
    const selection = String(window.getSelection?.() || "").trim();
    let body = "";
    let pageKind = sourceKind;
    let title = document.title;
    if (info.kind === "file") {
      pageKind = `${sourceKind}-file`;
      title = `${info.owner}/${info.repo}/${info.path}`;
      body = selection || (await readGithubFile(info));
    } else if (info.kind === "issue" || info.kind === "pr") {
      pageKind = info.kind === "pr" ? `${sourceKind}-pr` : `${sourceKind}-issue`;
      await waitFor(() => issueTitle() || issueBody());
      title = issueTitle() || title;
      body = selection || issueBody();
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
      extra: [`仓库：${info.owner}/${info.repo}`, info.path ? `文件：${info.path}` : "", info.number ? `编号：#${info.number}` : ""],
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
    return materialContext({
      sourceKind,
      pageKind: sourceKind,
      title: firstText(titleSelectors) || metaContent("og:title") || document.title,
      author: metaContent("author") || textOf("[rel='author'], .author, .username"),
      body: firstText(bodySelectors),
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
    return materialContext({
      sourceKind: "arxiv",
      pageKind: "arxiv",
      title,
      author: authors,
      body: abstract,
      extra: ["材料范围：只读取论文标题、作者和摘要，不读取整篇 PDF。"],
      emptyReason: "没有读到 arXiv 摘要。请打开论文摘要页后再刷新。",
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
    const captions = firstText([".bpx-player-subtitle-panel-text", ".ytd-transcript-segment-renderer", "#segments-container"]);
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
    const body = selection || firstText(bodySelectors);
    if (!selection && body.length < 40) {
      return emptyContext(sourceKind, `${label}正文当前不可见。请先展开内容，或选中文字后再刷新。`);
    }
    return materialContext({
      sourceKind,
      pageKind: sourceKind,
      title: firstText(titleSelectors) || document.title,
      author: textOf(".author, .username, .update-components-actor__name"),
      body,
      selection,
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
    const body = selection || extractReadableText();
    if (!selection && body.length < 80) {
      return emptyContext("web", "没有稳定读到正文。请选中要改写的文字后再刷新。");
    }
    return materialContext({
      sourceKind: "web",
      pageKind: "web",
      title: metaContent("og:title") || textOf("h1") || document.title,
      author: metaContent("author") || metaContent("og:article:author"),
      body,
      selection,
      extra: ["材料范围：通用网页读取。如果正文不准，请先选中文字再刷新。"],
      emptyReason: "没有读到网页正文。",
    });
  }

  function materialContext({ sourceKind, pageKind, title, author = "", handle = "", body = "", selection = "", extra = [], emptyReason }) {
    const picked = String(selection || window.getSelection?.() || "").trim();
    const text = clip(picked || body, 16000);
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
      selection: picked,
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
    let best = "";
    for (const selector of selectors) {
      for (const node of document.querySelectorAll(selector)) {
        const text = cleanNodeText(node);
        if (text.length > best.length) best = text;
      }
    }
    if (best.length >= 80) return best;
    return cleanNodeText(document.body);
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
    const host = location.hostname.replace(/^www\./, "");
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
        return { owner, repo, kind: "file", ref: rest[0] || "", path: rest.slice(1).join("/"), number: "" };
      }
      if (section === "issues" && rest[0]) return { owner, repo, kind: "issue", ref: "", path: "", number: rest[0] };
      if (["pull", "pulls", "merge_requests"].includes(section) && rest[0]) return { owner, repo, kind: "pr", ref: "", path: "", number: rest[0] };
      if (section === "tree") return { owner, repo, kind: "readme", ref: rest[0] || "", path: "", number: "" };
      return { owner, repo, kind: "other", ref: "", path: "", number: "" };
    } catch {
      return null;
    }
  }

  function cleanNodeText(node) {
    if (!node) return "";
    const clone = node.cloneNode(true);
    clone.querySelectorAll("script, style, noscript, svg, .qr_code_pc, #js_tags_preview_toast").forEach((item) => item.remove());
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
    return String(document.querySelector(`meta[property="${property}"]`)?.getAttribute("content") || "").trim();
  }

  function clip(text, max) {
    const value = String(text || "").trim();
    if (value.length <= max) return value;
    return `${value.slice(0, max).trim()}\n…（后文已截断）`;
  }

  async function waitFor(check) {
    for (let i = 0; i < 20; i += 1) {
      if (check()) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
})();

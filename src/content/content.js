(() => {
  if (!isRuntimeAlive()) return;
  if (isSameLiveSession()) return;
  teardownPreviousSession();

  const CONTENT_REV = "0.29.1";
  const CONTENT_MESSAGE_TYPES = new Set([
    "PING",
    "GET_PAGE_CONTEXT",
    "GET_SEARCH_RESULTS",
    "FILL_COMPOSER",
    "SUBMIT_COMPOSER",
    "BOOKMARK_TWEET",
    "UNBOOKMARK_TWEET",
    "LIKE_TWEET",
    "UNLIKE_TWEET",
    "REPOST_TWEET",
    "UNREPOST_TWEET",
    "REPLY_TO_TWEET",
    "OPEN_QUOTE",
    "SUBMIT_QUOTE",
    "ATTACH_IMAGES",
    "VERIFY_COMPOSER",
  ]);
  const TRACK_DEBOUNCE_MS = 400;
  let lastSignature = "";
  let trackTimer = 0;
  let hrefTimer = 0;
  let pinnedArticle = null;
  let trackingObserver = null;
  let composerBusy = false;

  try {
    bindContent();
    markLiveSession();
  } catch (error) {
    teardownPreviousSession();
    throw error;
  }

function isRuntimeAlive() {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

function isSameLiveSession() {
  try {
    return globalThis.__xopsRuntimeMarker?.id === chrome.runtime.id && globalThis.__xopsContentReady;
  } catch {
    return false;
  }
}

function markLiveSession() {
  globalThis.__xopsRuntimeMarker = chrome.runtime;
  globalThis.__xopsContentReady = true;
}

function teardownPreviousSession() {
  try {
    globalThis.__xopsCleanup?.();
  } catch {
    // previous session may already be invalid
  }
  globalThis.__xopsCleanup = null;
  globalThis.__xopsContentReady = false;
}

function replyToSender(sendResponse, payload) {
  try {
    sendResponse(payload);
  } catch {
    // the message channel may already be closed
  }
}

function bindContent() {
  const onMouseOver = (event) => {
    const article = event.target?.closest?.('article[data-testid="tweet"], article');
    if (article) pinnedArticle = article;
  };
  const onMessage = (message, sender, sendResponse) => {
    if (sender?.id && sender.id !== chrome.runtime.id) return;
    if (!CONTENT_MESSAGE_TYPES.has(message?.type)) return;
    handleMessage(message)
      .then((result) => replyToSender(sendResponse, { ok: true, result }))
      .catch((error) => replyToSender(sendResponse, { ok: false, error: error.message || String(error) }));
    return true;
  };
  document.addEventListener("mouseover", onMouseOver, true);
  chrome.runtime.onMessage.addListener(onMessage);
  startTracking();
  globalThis.__xopsCleanup = () => {
    document.removeEventListener("mouseover", onMouseOver, true);
    try {
      chrome.runtime.onMessage.removeListener(onMessage);
    } catch {
      // runtime may already be gone
    }
    trackingObserver?.disconnect();
    window.removeEventListener("popstate", scheduleTrack);
    clearTimeout(trackTimer);
    clearInterval(hrefTimer);
  };
}

function collectContext() {
  const selection = String(window.getSelection?.() || "").trim();
  const articles = listTweets();
  const pageKind = detectPageKind();
  const primary = findPrimaryTweet(articles);
  const tweet = readTweet(primary);
  const articleDoc = readArticleDocument();
  const tweetText =
    (pageKind === "article" ? articleDoc.text || tweet.text : tweet.text || articleDoc.text) ||
    (pageKind === "article" || pageKind === "status" ? readArticleFallbackText() : "");
  const replies =
    pageKind === "status" || pageKind === "article" || pageKind === "notifications" || pageKind === "bookmarks"
      ? articles
          .filter((node) => node !== primary)
          .map((node) => decorateReply(readTweet(node), tweet, node))
          .filter((item) => item.text)
          .slice(0, 40)
      : [];
  const visiblePosts = ["home", "bookmarks", "notifications", "lists", "search", "media", "profile", "communities"].includes(pageKind)
    ? articles
        .map(readTweet)
        .filter((item) => item.text)
        .slice(0, 20)
    : [];
  const pageText = tweetText ? "" : clip(document.body?.innerText || "", 1800);
  const profile = pageKind === "profile" ? readProfile() : {};
  const metrics = tweet.metrics && Object.keys(tweet.metrics).length ? tweet.metrics : readPageMetrics();

  return {
    url: location.href,
    pageTitle: document.title,
    pageKind,
    sourceKind: "x",
    author: tweet.author || articleDoc.author || profile.author || "",
    handle: tweet.handle || articleDoc.handle || profile.handle || "",
    tweetText,
    tweetUrl: tweet.url || articleDoc.url || (pageKind === "status" || pageKind === "article" ? location.href : ""),
    metrics,
    bookmarked: tweet.bookmarked || pageActionDone("bookmark"),
    liked: tweet.liked || pageActionDone("like"),
    reposted: tweet.reposted || pageActionDone("retweet"),
    time: tweet.time,
    mediaCount: tweet.mediaCount,
    mediaAlt: tweet.mediaAlt,
    mediaKinds: tweet.mediaKinds,
    quoteText: tweet.quoteText,
    quoteUrl: tweet.quoteUrl,
    pollOptions: tweet.pollOptions,
    communityNote: tweet.communityNote,
    conversationId: currentStatusId(),
    cardTitle: tweet.cardTitle,
    cardDesc: tweet.cardDesc,
    sensitive: tweet.sensitive,
    photoCount: tweet.photoCount,
    nativeVideo: tweet.nativeVideo,
    externalVideo: tweet.externalVideo,
    pollRemain: tweet.pollRemain,
    socialContext: tweet.socialContext,
    misleading: tweet.misleading,
    promoted: tweet.promoted,
    verified: tweet.verified || profile.verified || false,
    pinned: tweet.pinned,
    profile,
    replies,
    replyCount: replies.length,
    selection,
    pageText: pageKind === "messages" ? "" : pageText,
    query: readSearchQuery(),
    searchResults: pageKind === "search" ? collectSearchResults() : [],
    visiblePosts,
    timelineTab: readTimelineTab(),
    notificationKind: pageKind === "notifications" ? readNotificationKind(primary) : "",
    chatShell: pageKind === "messages" ? readChatShell() : "",
    keywords: [],
    capturedAt: new Date().toISOString(),
    rev: CONTENT_REV,
  };
}

async function collectContextWhenReady() {
  for (let i = 0; i < 12; i += 1) {
    const context = collectContext();
    if (context.tweetText || !["status", "article"].includes(context.pageKind)) {
      if (["status", "article"].includes(context.pageKind) && context.replies.length < 3) {
        await sleep(400);
        return collectContext();
      }
      return context;
    }
    await sleep(250);
  }
  const fallback = collectContext();
  if (!fallback.tweetText && ["status", "article"].includes(fallback.pageKind)) {
    fallback.readError = "没有读到当前帖正文。请确认打开的是这条帖的详情页，刷新后再试，或先选中文字。";
  }
  return fallback;
}

function collectSearchResults() {
  if (detectPageKind() !== "search") {
    throw new Error("当前页不是搜索结果。请先搜索，或打开 X 的搜索页。");
  }
  return listTweets()
    .map(readTweet)
    .filter((item) => item.text)
    .slice(0, 20);
}

function listTweets() {
  const tagged = [...document.querySelectorAll('article[data-testid="tweet"]')];
  if (tagged.length) return tagged;
  const fallback = [...document.querySelectorAll("article, [data-testid='cellInnerDiv'] article")].filter(
    (node) => !node.parentElement?.closest("article")
  );
  return fallback;
}

function findPrimaryTweet(articles = listTweets()) {
  if (!articles.length) return null;
  const pageKind = detectPageKind();
  if (pageKind === "status" || pageKind === "article") {
    const statusId = currentStatusId();
    const matched = statusId
      ? articles.find((node) => tweetUrlOf(node).includes(statusId) || readTweet(node).url.includes(statusId))
      : null;
    return matched || null;
  }
  if (pinnedArticle && articles.includes(pinnedArticle)) return pinnedArticle;
  const focused = articles.find((node) => node.matches(":hover"));
  if (focused) return focused;
  if (["search", "notifications", "bookmarks", "lists", "profile", "communities", "home", "media"].includes(pageKind)) {
    return pinnedArticle && articles.includes(pinnedArticle) ? pinnedArticle : null;
  }
  return null;
}

function currentStatusId() {
  return location.pathname.match(/\/(?:status|article)\/(\d+)/)?.[1] || "";
}

function decorateReply(item, primary, node) {
  const primaryHandle = String(primary?.handle || "").replace(/^@/, "");
  const replyHandle = String(item.handle || "").replace(/^@/, "");
  return {
    ...item,
    nested: Boolean(node?.parentElement?.closest("article")),
    authorReplied: Boolean(primaryHandle && replyHandle && primaryHandle === replyHandle),
    replyToAuthor: Boolean(primaryHandle && String(item.text || "").includes(`@${primaryHandle}`)),
  };
}

function readTimelineTab() {
  const selected = document.querySelector('[role="tab"][aria-selected="true"]');
  return textOf(selected);
}

function readNotificationKind(article) {
  const text = `${document.title} ${article?.innerText || ""} ${location.pathname}`;
  if (/回复|replied/i.test(text)) return "回复";
  if (/提及|mentioned/i.test(text) || location.pathname.includes("/mentions")) return "提及";
  return "通知";
}

function readChatShell() {
  return location.pathname.startsWith("/i/chat") ? "XChat" : "Messages";
}

function tweetTextNode(article) {
  return textBlocks(article)[0] || null;
}

function textBlocks(root) {
  if (!root) return [];
  const owns = (node) => {
    const host = node.closest("article");
    return !host || host === root;
  };
  const classic = [...root.querySelectorAll('[data-testid="tweetText"]')].filter(owns);
  if (classic.length) return classic;
  const dataText = [...root.querySelectorAll('span[data-text="true"]')].filter(
    (node) => owns(node) && !node.querySelector('span[data-text="true"]')
  );
  if (dataText.length) return dataText;
  return [...root.querySelectorAll("div[lang]")].filter((node) => owns(node) && !node.parentElement?.closest("div[lang]"));
}

function readTweetText(root) {
  const joined = textBlocks(root)
    .map((node) => textOf(node))
    .filter(Boolean)
    .join("\n\n");
  if (joined) return joined;
  return fallbackTweetText(root);
}

function fallbackTweetText(article) {
  if (!article) return "";
  const articleBody = article.querySelector('[data-article-part="body"]');
  if (articleBody) {
    const title = textOf(article.querySelector('[data-article-part="title"]') || document.querySelector('[data-article-part="title"]'));
    return [title, textOf(articleBody)].filter(Boolean).join("\n\n");
  }
  const lines = String(article.innerText || "")
    .split("\n")
    .map((line) => line.trim());
  const handleIndex = lines.findIndex((line) => /^@[A-Za-z0-9_]+$/.test(line));
  const start = handleIndex >= 0 ? handleIndex + 1 : 0;
  const body = [];
  for (const line of lines.slice(start)) {
    if (/^(Show translation|翻译帖子|显示翻译|Show more|显示更多|Translate post)$/i.test(line)) continue;
    if (/^\d{1,2}:\d{2}/.test(line) || (/(Views|查看)/i.test(line) && /\d/.test(line))) break;
    if (/^(Reply|Repost|Like|Bookmark|Share|回复|转发|喜欢|收藏|分享)$/i.test(line)) break;
    body.push(line);
  }
  return body.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function tweetUrlOf(article) {
  if (!article) return "";
  const timeLink = article.querySelector("time")?.closest("a");
  if (timeLink?.href) return timeLink.href;
  const statusId = currentStatusId();
  const links = [...article.querySelectorAll('a[href*="/status/"], a[href*="/article/"]')].filter(
    (node) => node.closest("article") === article && !/\/media\//.test(node.href)
  );
  const ownStatus = statusId ? links.find((node) => node.href.includes(`/status/${statusId}`)) : null;
  const own = ownStatus || (statusId ? links.find((node) => node.href.includes(statusId)) : null);
  return (own || links[0])?.href || "";
}

function readViews(root) {
  if (!root) return "";
  const analytics = textOf(root.querySelector('a[href*="/analytics"]'));
  if (analytics) return analytics.replace(/\s*(Views|查看).*$/i, "").trim() || analytics;
  const labeled = [...root.querySelectorAll("a, span")].find((node) => /(Views|查看)/i.test(node.innerText || ""));
  const labeledMatch = labeled?.innerText.match(/([\d.,]+[万亿KMB]?)/);
  if (labeledMatch) return labeledMatch[1];
  return (String(root.innerText || "").match(/([\d.,]+[万亿KMB]?)\s*(Views|查看)/i) || [])[1] || "";
}

function authorOf(article) {
  if (!article) return { author: "", handle: "" };
  const user = textOf(article.querySelector('[data-testid="User-Name"]'));
  const handleMatch = user.match(/@[\w]+/) || article.innerText.match(/@[A-Za-z0-9_]+/);
  const handle = handleMatch ? handleMatch[0] : "";
  if (user) return { author: user, handle };
  const lines = String(article.innerText || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const name = lines.find((line) => line !== handle && !/^@/.test(line)) || "";
  return { author: [name, handle].filter(Boolean).join(" "), handle };
}

function metricFromControl(root, action, oldTestId) {
  const node =
    root.querySelector(`[data-testid="${oldTestId}"]`) ||
    root.querySelector(`[data-engagement-action="${action}"]`) ||
    [...root.querySelectorAll("button, a")].find((item) =>
      new RegExp(action === "retweet" ? "repost|retweet|转发" : action === "like" ? "like|喜欢" : action === "reply" ? "repl|回复" : "bookmark|收藏", "i").test(
        item.getAttribute("aria-label") || ""
      )
    );
  return textOf(node) || "0";
}

function pageActionDone(action) {
  const node = document.querySelector(`[data-engagement-action="${action}"]`);
  const label = `${node?.getAttribute("aria-label") || ""} ${node?.innerText || ""}`;
  if (action === "like") return /Liked|Unlike|已喜欢|取消喜欢/i.test(label);
  if (action === "retweet") return /Undo repost|Reposted|已转发|取消转发/i.test(label);
  if (action === "bookmark") return /Remove Bookmark|Bookmarked|已收藏|取消收藏/i.test(label);
  return false;
}

function readPageMetrics() {
  return {
    replies: metricFromControl(document, "reply", "reply"),
    reposts: metricFromControl(document, "retweet", "retweet"),
    likes: metricFromControl(document, "like", "like"),
    views: readViews(document),
    quotes: textOf(document.querySelector('a[href*="/quotes"]')) || "0",
    bookmarks: metricFromControl(document, "bookmark", "bookmark"),
  };
}

function readArticleDocument() {
  const titleNode =
    document.querySelector('[data-article-part="title"]') ||
    document.querySelector('[data-testid="twitter-article-title"]') ||
    document.querySelector('[data-testid="twitterArticleTitle"]');
  const bodyNode =
    document.querySelector('[data-article-part="body"]') ||
    document.querySelector('[data-testid="twitterArticleRichTextView"]') ||
    document.querySelector('[data-testid="longformRichTextComponent"]') ||
    document.querySelector('[data-testid="twitterArticleReadView"]');
  const onArticlePage = detectPageKind() === "article" || Boolean(titleNode || bodyNode);
  if (!onArticlePage) return { title: "", text: "", author: "", handle: "", url: "" };
  const title = textOf(titleNode) || textOf(document.querySelector("h1"));
  const body = textOf(bodyNode) || textOf(bodyNode?.parentElement);
  const identity = articleIdentity();
  const text = [title, body].filter(Boolean).join("\n\n") || readArticleFallbackText();
  return { title, text, author: identity.author, handle: identity.handle, url: location.href };
}

function readArticleFallbackText() {
  const root =
    document.querySelector('[data-article-part="body"]') ||
    document.querySelector("main") ||
    document.querySelector('[data-testid="primaryColumn"]') ||
    document.body;
  const raw = textOf(root);
  if (!raw) return "";
  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !/^(文章|Get Comments|搜索|Search|Show more|显示更多)$/i.test(line));
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function articleIdentity() {
  const links = [...document.querySelectorAll("a[href]")];
  const handleLink = links.find((node) => {
    const href = node.getAttribute("href") || "";
    return /^@[A-Za-z0-9_]+$/.test(textOf(node)) && /^\/[A-Za-z0-9_]+\/?$/.test(href);
  });
  const handle = handleLink ? textOf(handleLink) : "";
  const nameLink = handleLink
    ? links.find((node) => node.getAttribute("href") === handleLink.getAttribute("href") && textOf(node) && !textOf(node).startsWith("@"))
    : null;
  return { author: [textOf(nameLink), handle].filter(Boolean).join(" "), handle };
}

function readTweet(article) {
  if (!article) {
    return {
      author: "",
      handle: "",
      text: "",
      url: "",
      metrics: {},
      bookmarked: false,
      liked: false,
      reposted: false,
      time: "",
      mediaCount: 0,
      mediaAlt: [],
      mediaKinds: [],
      quoteText: "",
      quoteUrl: "",
      pollOptions: [],
      communityNote: "",
      cardTitle: "",
      cardDesc: "",
      sensitive: false,
      promoted: false,
      verified: false,
      pinned: false,
    };
  }
  const identity = authorOf(article);
  const photos = [...article.querySelectorAll('[data-testid="tweetPhoto"] img, img[src*="pbs.twimg.com/media/"]')];
  const quoteRoot =
    article.querySelector('[data-testid="quoteTweet"]') ||
    article.querySelector('[data-slot="embedded-tweet-frame"]') ||
    [...article.querySelectorAll("article")].find((node) => node !== article);
  const pollOptions = [...article.querySelectorAll('[data-testid="pollOption"], [role="radio"]')]
    .map((node) => textOf(node))
    .filter(Boolean)
    .slice(0, 4);
  const noteNode =
    article.querySelector('[data-testid="birdwatch-pivot"]') ||
    article.querySelector('[data-testid="communityNotes"]');
  const likeLabel = article.querySelector('[data-engagement-action="like"]')?.getAttribute("aria-label") || "";
  const repostLabel = article.querySelector('[data-engagement-action="retweet"]')?.getAttribute("aria-label") || "";
  const bookmarkLabel = article.querySelector('[data-engagement-action="bookmark"]')?.getAttribute("aria-label") || "";
  return {
    author: identity.author,
    handle: identity.handle,
    text: readTweetText(article),
    url: tweetUrlOf(article),
    time: article.querySelector("time")?.getAttribute("datetime") || "",
    mediaCount: article.querySelectorAll('[data-testid="tweetPhoto"], video, [data-testid="videoPlayer"], img[src*="pbs.twimg.com/media/"]').length,
    mediaAlt: photos.map((img) => img.getAttribute("alt") || "").filter((alt) => alt && alt !== "Image"),
    mediaKinds: [
      article.querySelector('[data-testid="tweetPhoto"], img[src*="pbs.twimg.com/media/"]') ? "image" : "",
      article.querySelector("video, [data-testid='videoPlayer']") ? "video" : "",
      article.querySelector('[data-testid="videoComponent"] [aria-label*="GIF" i], img[src*="tweet_video"]') || /GIF/.test(article.innerText || "")
        ? "gif"
        : "",
    ].filter(Boolean),
    cardTitle: textOf(article.querySelector('[data-testid="card.layoutLarge.media"] + div, [data-testid="card.wrapper"] [dir="auto"]')),
    cardDesc: textOf(article.querySelector('[data-testid="card.wrapper"]')),
    sensitive: Boolean(article.querySelector('[data-testid="sensitiveMediaWarning"], [aria-label*="Sensitive" i], [aria-label*="敏感"]')),
    photoCount: photos.length,
    nativeVideo: Boolean(article.querySelector('video, [data-testid="videoPlayer"]')),
    externalVideo: Boolean(article.querySelector('a[href*="youtube.com"], a[href*="youtu.be"], a[href*="vimeo.com"]')),
    pollRemain: textOf([...article.querySelectorAll("span, div")].find((node) => /left|剩余|小时|分钟|days?/i.test(node.innerText || "") && /\d/.test(node.innerText || ""))),
    socialContext: textOf(article.querySelector('[data-testid="socialContext"]')),
    misleading: /Misleading|操纵媒体|误导|Manipulated/i.test(article.innerText || ""),
    quoteText: quoteRoot ? readTweetText(quoteRoot) : "",
    quoteUrl: quoteRoot ? tweetUrlOf(quoteRoot) : "",
    pollOptions,
    communityNote: clip(textOf(noteNode), 280),
    promoted: /Promoted|推广|广告/.test(article.innerText || ""),
    verified: Boolean(article.querySelector('[data-testid="icon-verified"], svg[aria-label*="Verified" i], svg[aria-label*="认证"]')),
    pinned: /Pinned|置顶/.test(article.innerText || ""),
    metrics: {
      replies: metricFromControl(article, "reply", "reply"),
      reposts: metricFromControl(article, "retweet", "retweet") || metricOf(article, "unretweet"),
      likes: metricFromControl(article, "like", "like") || metricOf(article, "unlike"),
      views: readViews(article),
      quotes: textOf(article.querySelector('a[href*="/quotes"]')) || "0",
      bookmarks: metricFromControl(article, "bookmark", "bookmark") || metricOf(article, "removeBookmark"),
    },
    bookmarked: Boolean(article.querySelector('[data-testid="removeBookmark"]')) || /Remove Bookmark|Bookmarked|已收藏|取消收藏/i.test(bookmarkLabel),
    liked: Boolean(article.querySelector('[data-testid="unlike"]')) || /Liked|Unlike|已喜欢|取消喜欢/i.test(likeLabel),
    reposted: Boolean(article.querySelector('[data-testid="unretweet"]')) || /Undo repost|Reposted|已转发|取消转发/i.test(repostLabel),
  };
}

function readProfile() {
  const handleMatch = location.pathname.match(/^\/([A-Za-z0-9_]+)/);
  return {
    author: textOf(document.querySelector('[data-testid="UserName"]')),
    handle: handleMatch ? `@${handleMatch[1]}` : "",
    bio: textOf(document.querySelector('[data-testid="UserDescription"]')),
    verified: Boolean(document.querySelector('[data-testid="UserName"] [data-testid="icon-verified"]')),
    followers: textOf(document.querySelector('a[href$="/verified_followers"], a[href$="/followers"]')),
    following: textOf(document.querySelector('a[href$="/following"]')),
  };
}

function metricOf(article, testid) {
  const node = article.querySelector(`[data-testid="${testid}"]`);
  return textOf(node) || "0";
}

function detectPageKind() {
  const path = location.pathname;
  const articleDom = Boolean(
    document.querySelector('[data-article-part="body"], [data-article-part="title"], [data-testid="twitterArticleReadView"], [data-testid="twitterArticleTitle"]')
  );
  if (path.includes("/article/") || path.startsWith("/i/article") || articleDom) return "article";
  if (path.includes("/status/")) return "status";
  if (path.startsWith("/search")) return "search";
  if (path === "/home" || path === "/") return "home";
  if (path.startsWith("/notifications")) return "notifications";
  if (path.includes("/bookmarks")) return "bookmarks";
  if (/\/media\/?$/.test(path) || path.includes("/photo/") || path.includes("/video/")) return "media";
  if (path.includes("/lists") || path.startsWith("/i/lists")) return "lists";
  if (path.includes("/communities")) return "communities";
  if (path.includes("/spaces") || path.startsWith("/i/spaces")) return "spaces";
  if (path.includes("/broadcasts") || path.includes("/live")) return "live";
  if (path.startsWith("/messages") || path.startsWith("/i/chat")) return "messages";
  if (path.startsWith("/explore")) return "explore";
  if (path.includes("analytics")) return "analytics";
  if (path.startsWith("/settings")) return "settings";
  if (path.startsWith("/compose")) return "compose";
  if (/^\/[A-Za-z0-9_]+\/?$/.test(path) && !["home", "explore", "notifications", "messages", "settings", "compose", "search", "i"].includes(path.slice(1))) {
    return "profile";
  }
  return "page";
}

function readSearchQuery() {
  const input =
    document.querySelector('input[data-testid="SearchBox_Search_Input"]') ||
    document.querySelector('input[aria-label*="Search" i], input[placeholder*="Search" i], input[placeholder*="搜索"]');
  if (input?.value) return input.value.trim();
  return new URLSearchParams(location.search).get("q") || "";
}

function textOf(node) {
  return node ? node.innerText.trim() : "";
}

function clip(text, max) {
  const value = String(text || "").replace(/\s+\n/g, "\n").trim();
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(selector, timeout = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const node = document.querySelector(selector);
    if (node) return node;
    await sleep(120);
  }
  return null;
}

function isVisible(node) {
  return Boolean(node && (node.offsetWidth || node.offsetHeight || node.getClientRects().length));
}

function listEditors() {
  return [
    ...document.querySelectorAll('[data-testid^="tweetTextarea_"][role="textbox"]'),
    ...document.querySelectorAll('[role="dialog"] textarea'),
    ...document.querySelectorAll('[role="dialog"] [role="textbox"]'),
    ...document.querySelectorAll('[role="textbox"][contenteditable="true"]'),
    ...document.querySelectorAll('textarea[aria-label*="新鲜事"], textarea[aria-label*="happening" i]'),
  ].filter((node, index, list) => list.indexOf(node) === index && isVisible(node));
}

function composerMode(box) {
  if (!box) return "";
  const dialog = box.closest('[role="dialog"]');
  const label = document.querySelector('[data-testid="tweetTextarea_0_label"]');
  const blob = [
    dialog?.innerText || "",
    dialog ? "" : label?.innerText || "",
    box.getAttribute("aria-label") || "",
    box.getAttribute("placeholder") || "",
  ].join(" ");
  if (/发布你的回复|回复给|Post your reply|Tweet your reply|Replying to/.test(blob)) return "reply";
  if (dialog) return "post";
  if (detectPageKind() === "compose") return "post";
  if (["status", "article", "notifications"].includes(detectPageKind())) return "reply";
  if (/有什么新鲜事|发生什么新鲜事|What.?s happening/i.test(blob)) return "post";
  return "";
}

function findPostComposer() {
  return listEditors().find((box) => composerMode(box) === "post") || null;
}

function findReplyComposer() {
  return listEditors().find((box) => composerMode(box) === "reply") || null;
}

function findQuoteComposer() {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].find((node) => /引用|Quote/.test(node.innerText || ""));
  if (dialog) {
    const box = listEditors().find((editor) => dialog.contains(editor));
    if (box) return box;
  }
  return findPostComposer();
}

function findComposerByMode(mode) {
  if (mode === "reply") return findReplyComposer();
  if (mode === "quote") return findQuoteComposer();
  return findPostComposer();
}

function findComposeTrigger() {
  return (
    document.querySelector('[data-testid="SideNav_NewTweet_Button"]') ||
    document.querySelector('a[href="/compose/post"]') ||
    document.querySelector('a[href="/compose/tweet"]') ||
    document.querySelector('[aria-label="发帖"]') ||
    document.querySelector('[aria-label="Post"]') ||
    document.querySelector('a[href="/compose/post"]')
  );
}

function editorText(box) {
  return String(box.value || box.innerText || "")
    .replace(/\u00a0/g, " ")
    .trim();
}

function normalizeComposerText(value) {
  return String(value || "")
    .replace(/\u00a0/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function composerHasFullText(actual, expected) {
  const source = normalizeComposerText(actual);
  const target = normalizeComposerText(expected);
  if (!target) return true;
  if (!source) return false;
  if (source === target) return true;
  const lines = target.split("\n").map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return true;
  let cursor = 0;
  for (const line of lines) {
    const index = source.indexOf(line, cursor);
    if (index < 0) return false;
    cursor = index + line.length;
  }
  if (lines.length >= 2) {
    const actualLines = source.split("\n").map((line) => line.trim()).filter(Boolean);
    if (actualLines.length < 2) return false;
  }
  return source.includes(lines[lines.length - 1]);
}

function selectEditorContents(box) {
  box.focus();
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(box);
  selection.removeAllRanges();
  selection.addRange(range);
}

function pastePlainText(box, text) {
  selectEditorContents(box);
  const transfer = new DataTransfer();
  transfer.setData("text/plain", text);
  let event;
  try {
    event = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer });
  } catch {
    event = new Event("paste", { bubbles: true, cancelable: true });
  }
  if (!event.clipboardData) {
    Object.defineProperty(event, "clipboardData", { value: transfer });
  }
  box.dispatchEvent(event);
}

function insertMultilineText(box, text) {
  selectEditorContents(box);
  document.execCommand("selectAll", false);
  document.execCommand("delete", false);
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  lines.forEach((line, index) => {
    if (index > 0) {
      const broke = document.execCommand("insertLineBreak", false) || document.execCommand("insertParagraph", false);
      if (!broke) document.execCommand("insertText", false, "\n");
    }
    if (line) document.execCommand("insertText", false, line);
  });
}

function fillBox(box, text) {
  const target = String(text || "");
  box.focus();
  if (box instanceof HTMLTextAreaElement || box instanceof HTMLInputElement) {
    box.value = target;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.dispatchEvent(new Event("change", { bubbles: true }));
    return composerHasFullText(box.value, target);
  }
  pastePlainText(box, target);
  if (composerHasFullText(editorText(box), target)) return true;
  selectEditorContents(box);
  document.execCommand("selectAll", false);
  document.execCommand("delete", false);
  document.execCommand("insertText", false, target);
  if (composerHasFullText(editorText(box), target)) return true;
  insertMultilineText(box, target);
  if (composerHasFullText(editorText(box), target)) return true;
  box.innerText = target;
  box.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: target }));
  return composerHasFullText(editorText(box), target);
}

async function fillComposer(text, mode = "post", images = [], alt = "", overwrite = false) {
  const box = mode === "reply" ? await openReplyComposer() : await openPostComposer();
  if (!box) {
    return {
      filled: false,
      step: mode === "reply" ? "open-reply" : "open-composer",
      reason:
        mode === "reply"
          ? "当前页没有找到回复入口。请先打开一条帖子详情。"
          : "没有打开发帖弹窗，草稿没有写入评论框。请再试一次，或先点左侧「发帖」。",
    };
  }
  const existing = normalizeComposerText(editorText(box));
  const target = normalizeComposerText(text);
  if (existing && target && existing !== target && !overwrite) {
    return {
      filled: false,
      mode,
      step: "confirm-overwrite",
      reason: "输入框里已有未发送内容。确认后才会覆盖。",
      attached: 0,
      altWrote: false,
      mediaReason: "",
    };
  }
  let wrote = fillBox(box, text);
  if (!wrote) {
    await sleep(120);
    wrote = fillBox(box, text);
  }
  if (!wrote || !composerHasFullText(editorText(box), text)) {
    return {
      filled: false,
      mode,
      step: "write-text",
      reason: "发帖框没有写入完整草稿。请再试一次，或把草稿复制后手动粘贴。",
      attached: 0,
      altWrote: false,
      mediaReason: "",
    };
  }
  const media = mode === "reply" ? { attached: 0 } : await attachComposerImages(box, await resolvePublishImages(images));
  const altResult = mode === "reply" ? { wrote: false } : await writeComposerAlt(box, alt);
  return {
    filled: true,
    mode,
    step: media.attached || !images.length ? "filled" : "images",
    target: mode === "reply" ? "reply" : "post-dialog",
    attached: media.attached || 0,
    altWrote: Boolean(altResult.wrote),
    mediaReason: media.reason || "",
  };
}

async function writeComposerAlt(box, alt) {
  const text = String(alt || "").trim();
  if (!text) return { wrote: false };
  const root = composerRoot(box);
  const trigger =
    root.querySelector('[aria-label*="Add description"], [aria-label*="添加描述"], [aria-label*="替代文本"], [data-testid="altTextButton"]');
  if (!(trigger instanceof HTMLElement)) return { wrote: false };
  trigger.click();
  await sleep(200);
  const field = document.querySelector('textarea[placeholder*="description"], textarea[placeholder*="描述"], [data-testid="altTextInput"]');
  if (!(field instanceof HTMLElement)) return { wrote: false };
  fillBox(field, text);
  const save = [...document.querySelectorAll("button")].find((button) => /^(Save|保存|Done|完成)$/.test((button.innerText || "").trim()));
  if (save instanceof HTMLElement) save.click();
  await sleep(150);
  const written = field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement
    ? String(field.value || "")
    : String(field.innerText || "");
  return { wrote: written.includes(text.slice(0, Math.min(12, text.length))) };
}

function composerRoot(box) {
  return box?.closest('[role="dialog"]') || box?.closest('[data-testid="primaryColumn"]') || document;
}

function findMediaInput(box) {
  const roots = [composerRoot(box), document];
  for (const root of roots) {
    const input =
      root.querySelector('input[data-testid="fileInput"]') ||
      root.querySelector('input[type="file"][accept*="image"]') ||
      root.querySelector('input[type="file"]');
    if (input instanceof HTMLInputElement) return input;
  }
  return null;
}

async function waitForMediaInput(box, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const input = findMediaInput(box);
    if (input) return input;
    await sleep(120);
  }
  return findMediaInput(box);
}

function countComposerMedia(box) {
  const root = composerRoot(box);
  return root.querySelectorAll(
    [
      '[data-testid="attachments"] img',
      '[data-testid="attachments"] video',
      '[data-testid="tweetPhoto"]',
      'img[src^="blob:"]',
      '[aria-label="Remove media"]',
      '[aria-label="删除媒体"]',
      '[aria-label*="移除媒体"]',
      '[aria-label*="Edit media"]',
      '[aria-label*="编辑媒体"]',
      '[data-testid="removeMedia"]',
    ].join(", ")
  ).length;
}

async function resolvePublishImages(images = []) {
  const direct = (Array.isArray(images) ? images : []).filter((item) => item?.src || typeof item === "string");
  if (direct.length) return direct.slice(0, 4);
  try {
    const stored = await chrome.storage.session.get("xops.pendingImages");
    const pending = stored?.["xops.pendingImages"];
    const pendingImages = Array.isArray(pending) ? pending : Array.isArray(pending?.images) ? pending.images : [];
    const savedAt = Number(pending?.savedAt || 0);
    if (!savedAt || Date.now() - savedAt > 10 * 60 * 1000) {
      await clearPublishImages();
      return [];
    }
    return pendingImages.filter((item) => item?.src || typeof item === "string").slice(0, 4);
  } catch {
    return [];
  }
}

async function clearPublishImages() {
  try {
    await chrome.storage.session.remove("xops.pendingImages");
  } catch {
    // session storage may be unavailable in some extension reloads
  }
}

async function rasterizeImage(blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  const png = await new Promise((resolve, reject) => {
    canvas.toBlob((next) => (next ? resolve(next) : reject(new Error("配图转码失败。"))), "image/png");
  });
  return png;
}

async function imageToFile(image, index) {
  const src = String(image?.src || image || "");
  if (!src) throw new Error("配图地址是空的。");
  const response = await fetch(src);
  if (!response.ok) throw new Error("配图读取失败。");
  let blob = await response.blob();
  let type = blob.type && blob.type.startsWith("image/") ? blob.type : "image/jpeg";
  if (!/image\/(jpeg|png|webp|gif)/i.test(type)) {
    blob = await rasterizeImage(blob);
    type = "image/png";
  }
  const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("gif") ? "gif" : "jpg";
  return new File([blob], `xops-recreate-${index + 1}.${ext}`, { type });
}

function fileTransfer(files) {
  const transfer = new DataTransfer();
  files.forEach((file) => transfer.items.add(file));
  return transfer;
}

function pasteFilesIntoComposer(box, files) {
  const transfer = fileTransfer(files);
  box.focus();
  let event;
  try {
    event = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer });
  } catch {
    event = new Event("paste", { bubbles: true, cancelable: true });
  }
  if (!event.clipboardData) {
    Object.defineProperty(event, "clipboardData", { value: transfer });
  }
  box.dispatchEvent(event);
}

function dropFilesIntoComposer(box, files) {
  const transfer = fileTransfer(files);
  box.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  box.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  box.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
}

function assignFilesToInput(input, files) {
  const transfer = fileTransfer(files);
  input.files = transfer.files;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function waitForMediaCount(box, minimum, timeout = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (countComposerMedia(box) >= minimum) return true;
    await sleep(150);
  }
  return countComposerMedia(box) >= minimum;
}

async function attachComposerImages(box, images = []) {
  const list = (Array.isArray(images) ? images : []).filter((item) => item?.src || typeof item === "string").slice(0, 4);
  if (!list.length) return { attached: 0 };
  const before = countComposerMedia(box);
  const files = [];
  for (const [index, image] of list.entries()) files.push(await imageToFile(image, index));
  const target = before + files.length;

  pasteFilesIntoComposer(box, files);
  await waitForMediaCount(box, target, 2500);
  let attached = Math.max(0, countComposerMedia(box) - before);
  if (attached >= files.length) {
    await clearPublishImages();
    return { attached: files.length };
  }

  const input = attached ? null : await waitForMediaInput(box);
  if (input) {
    assignFilesToInput(input, files);
    await waitForMediaCount(box, target, 4000);
    attached = Math.max(0, countComposerMedia(box) - before);
    if (attached >= files.length) {
      await clearPublishImages();
      return { attached: files.length };
    }
  }

  if (!attached) {
    dropFilesIntoComposer(composerRoot(box), files);
    dropFilesIntoComposer(box, files);
    await waitForMediaCount(box, target, 2500);
    attached = Math.max(0, countComposerMedia(box) - before);
  }
  if (attached >= files.length) {
    await clearPublishImages();
    return { attached: files.length };
  }

  return {
    attached,
    reason: attached
      ? ""
      : input
        ? "配图没有出现在发帖框里。请确认 X 仍打开着发帖弹窗，或手动添加图片。"
        : "发帖框没有找到图片上传入口。文字已填入，配图请手动添加。",
  };
}

async function openPostComposer() {
  const existing = findPostComposer();
  if (existing) return existing;
  const trigger = findComposeTrigger();
  if (!(trigger instanceof HTMLElement)) return null;
  trigger.click();
  const start = Date.now();
  while (Date.now() - start < 6000) {
    const box = findPostComposer();
    if (box) return box;
    await sleep(120);
  }
  return null;
}

async function openReplyComposer() {
  const existing = findReplyComposer();
  if (existing) return existing;
  if (!canActOnTweet() && detectPageKind() !== "status") return null;
  const article = findPrimaryTweet();
  const reply =
    article?.querySelector?.('[data-testid="reply"]') ||
    article?.querySelector?.('[data-engagement-action="reply"]') ||
    document.querySelector('[data-engagement-action="reply"]');
  if (reply instanceof HTMLElement) reply.click();
  const start = Date.now();
  while (Date.now() - start < 4000) {
    const box = findReplyComposer();
    if (box) return box;
    await sleep(120);
  }
  return null;
}

function findSubmitButton(mode, box) {
  const root = box?.closest('[role="dialog"]') || document;
  if (mode === "post") {
    return (
      root.querySelector('[data-testid="tweetButton"]') ||
      [...root.querySelectorAll("button")].find((button) => /^(发帖|Post|发布|Reply|回复)$/.test((button.innerText || "").trim())) ||
      null
    );
  }
  return (
    document.querySelector('[data-testid="tweetButtonInline"]') ||
    root.querySelector('[data-testid="tweetButton"]') ||
    [...root.querySelectorAll("button")].find((button) => /^(回复|Reply)$/.test((button.innerText || "").trim())) ||
    null
  );
}

async function submitComposer(text, mode = "post", images = [], alt = "") {
  const filled = await fillComposer(text, mode, images, alt, true);
  if (!filled.filled) return filled;
  if (mode !== "reply" && images.length && !filled.attached) {
    return {
      ...filled,
      submitted: false,
      reason: filled.mediaReason || "文字已填入，但配图没有插入发帖框。请手动添加图片后再发送。",
    };
  }
  await sleep(250);
  const box = mode === "reply" ? findReplyComposer() : findPostComposer();
  const button = findSubmitButton(mode, box);
  if (!button || button.getAttribute("aria-disabled") === "true" || button.disabled) {
    return { ...filled, submitted: false, reason: "已填入输入框，但 X 还不允许发送。请按页面上的推文规则改完后手动发送。" };
  }
  button.click();
  await sleep(700);
  const after = mode === "reply" ? findReplyComposer() : findPostComposer();
  const remaining = after ? normalizeComposerText(editorText(after)) : "";
  const verified = !after || !remaining || remaining !== normalizeComposerText(text);
  return { ...filled, submitted: true, verified, mode };
}

async function submitQuote(text, images = [], alt = "", overwrite = false) {
  let box = findQuoteComposer();
  if (!box) box = await openQuoteComposer();
  if (!box) return { filled: false, submitted: false, reason: "没有打开引用撰写框。" };
  const existing = normalizeComposerText(editorText(box));
  const target = normalizeComposerText(text);
  if (text && existing && existing !== target && !overwrite) {
    return { filled: false, submitted: false, step: "confirm-overwrite", reason: "引用框里已有未发送内容。确认后才会覆盖。" };
  }
  if (text && existing !== target) {
    const wrote = fillBox(box, text) && composerHasFullText(editorText(box), text);
    if (!wrote) return { filled: false, submitted: false, reason: "引用框没有写入完整草稿。请再试一次，或手动粘贴。" };
  }
  const media = await attachComposerImages(box, await resolvePublishImages(images));
  const altResult = await writeComposerAlt(box, alt);
  if (images.length && !media.attached) {
    return {
      filled: true,
      submitted: false,
      attached: 0,
      altWrote: Boolean(altResult.wrote),
      reason: media.reason || "文字已填入，但配图没有插入引用框。请手动添加图片后再发送。",
    };
  }
  await sleep(250);
  const button = findSubmitButton("post", box);
  if (!button || button.getAttribute("aria-disabled") === "true" || button.disabled) {
    return { filled: true, submitted: false, attached: media.attached || 0, altWrote: Boolean(altResult.wrote), reason: "引用已填入，但 X 还不允许发送。请按页面规则改完后手动发送。" };
  }
  button.click();
  await sleep(700);
  const after = findQuoteComposer();
  const remaining = after ? normalizeComposerText(editorText(after)) : "";
  const verified = !after || !remaining || remaining !== normalizeComposerText(text);
  return { filled: true, submitted: true, verified, attached: media.attached || 0, altWrote: Boolean(altResult.wrote), mode: "quote" };
}

function actionRoot() {
  return findPrimaryTweet() || (detectPageKind() === "article" ? document : null);
}

function findActionButton(root, testid, action) {
  if (!root) return null;
  return (
    root.querySelector(`[data-testid="${testid}"]`) ||
    (action ? root.querySelector(`[data-engagement-action="${action}"]`) : null)
  );
}

function clickTweetAction(testid, alreadyTestid, doneLabel) {
  if (!canActOnTweet()) {
    return { done: false, reason: "请先打开一条帖子详情，或把鼠标停在要处理的帖子上。" };
  }
  const root = actionRoot();
  if (!root) return { done: false, reason: "当前页没有找到帖子。" };
  if (alreadyTestid && root.querySelector(`[data-testid="${alreadyTestid}"]`)) {
    return { done: true, already: true };
  }
  const action = { like: "like", unlike: "like", retweet: "retweet", unretweet: "retweet", bookmark: "bookmark", removeBookmark: "bookmark" }[testid];
  const button = findActionButton(root, testid, action);
  if (!button) return { done: false, reason: `当前帖没有找到${doneLabel}按钮。` };
  button.click();
  return { done: true, already: false, pendingVerify: alreadyTestid || testid };
}

async function verifyTweetAction(alreadyTestid) {
  if (!alreadyTestid) return true;
  for (let i = 0; i < 6; i += 1) {
    await sleep(250);
    const root = actionRoot();
    if (root?.querySelector(`[data-testid="${alreadyTestid}"]`)) return true;
  }
  return false;
}

async function confirmTweetAction(testid, alreadyTestid, doneLabel) {
  const result = clickTweetAction(testid, alreadyTestid, doneLabel);
  if (!result.done || result.already) return result;
  const verified = await verifyTweetAction(alreadyTestid);
  if (!verified) return { done: false, reason: `${doneLabel}已点击，但页面状态没有变成已${doneLabel.replace("取消", "")}。请在 X 上确认。` };
  return result;
}

function canActOnTweet() {
  const kind = detectPageKind();
  return ["status", "article", "notifications", "bookmarks", "lists", "profile"].includes(kind) || Boolean(pinnedArticle);
}

function findTweetByUrl(url) {
  const id = String(url || "").match(/\/status\/(\d+)/)?.[1];
  if (!id) return null;
  return listTweets().find((node) => readTweet(node).url.includes(`/status/${id}`)) || null;
}

async function replyToTweet(url) {
  const article = findTweetByUrl(url) || findPrimaryTweet();
  if (!article) return { filled: false, reason: "没有找到要回复的评论。" };
  pinnedArticle = article;
  article.scrollIntoView({ block: "center" });
  const reply = article.querySelector('[data-testid="reply"]');
  if (reply instanceof HTMLElement) reply.click();
  const start = Date.now();
  while (Date.now() - start < 4000) {
    const box = findReplyComposer();
    if (box) return { ready: true, url: readTweet(article).url };
    await sleep(120);
  }
  return { ready: false, reason: "已点开回复，但还没有找到回复框。" };
}

async function openQuoteComposer() {
  const article = findPrimaryTweet();
  if (!article) return null;
  const repost = article.querySelector('[data-testid="retweet"], [data-testid="unretweet"]');
  if (repost instanceof HTMLElement) repost.click();
  const start = Date.now();
  while (Date.now() - start < 4000) {
    const quote = [...document.querySelectorAll('[role="menuitem"], a, div[role="button"]')].find((node) =>
      /引用|Quote/.test((node.innerText || node.getAttribute("aria-label") || "").trim())
    );
    if (quote instanceof HTMLElement) {
      quote.click();
      break;
    }
    await sleep(120);
  }
  const waitStart = Date.now();
  while (Date.now() - waitStart < 4000) {
    const box = findPostComposer() || listEditors()[0];
    if (box) return box;
    await sleep(120);
  }
  return null;
}

function bookmarkCurrent() {
  if (!canActOnTweet()) {
    return { bookmarked: false, reason: "请先打开一条帖子详情，或把鼠标停在要收藏的帖子上。" };
  }
  const root = actionRoot();
  if (!root) return { bookmarked: false, reason: "当前页没有找到帖子。" };
  if (root.querySelector('[data-testid="removeBookmark"]') || pageActionDone("bookmark")) {
    return { bookmarked: true, already: true };
  }
  const button = findActionButton(root, "bookmark", "bookmark");
  if (!button) return { bookmarked: false, reason: "当前帖没有找到收藏按钮。" };
  button.click();
  return { bookmarked: true, already: false };
}

function unbookmarkCurrent() {
  if (!canActOnTweet()) {
    return { bookmarked: true, reason: "请先打开一条帖子详情，或把鼠标停在要处理的帖子上。" };
  }
  const root = actionRoot();
  if (!root) return { bookmarked: true, reason: "当前页没有找到帖子。" };
  if (!root.querySelector('[data-testid="removeBookmark"]') && !pageActionDone("bookmark")) {
    return { bookmarked: false, already: true };
  }
  const button = findActionButton(root, "removeBookmark", "bookmark");
  if (!button) return { bookmarked: true, reason: "当前帖没有找到取消收藏按钮。" };
  button.click();
  return { bookmarked: false, already: false };
}

function signatureOf(context) {
  return [context.url, context.tweetText, context.replyCount, context.query, context.searchResults.length].join("|");
}

function emitContext() {
  if (!isRuntimeAlive()) {
    teardownPreviousSession();
    return;
  }
  const context = collectContext();
  const signature = signatureOf(context);
  if (signature === lastSignature) return;
  lastSignature = signature;
  try {
    chrome.runtime.sendMessage({ type: "PAGE_CONTEXT_UPDATED", payload: context }).catch(() => {});
  } catch {
    teardownPreviousSession();
  }
}

function scheduleTrack() {
  clearTimeout(trackTimer);
  trackTimer = setTimeout(emitContext, TRACK_DEBOUNCE_MS);
}

function startTracking() {
  trackingObserver = new MutationObserver(scheduleTrack);
  trackingObserver.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) trackingObserver?.disconnect();
    else trackingObserver?.observe(document.documentElement, { childList: true, subtree: true });
  });
  window.addEventListener("popstate", scheduleTrack);
  let lastHref = location.href;
  hrefTimer = setInterval(() => {
    if (location.href === lastHref) return;
    lastHref = location.href;
    scheduleTrack();
  }, 800);
  scheduleTrack();
}

async function withComposerLock(task) {
  if (composerBusy) throw new Error("正在写入输入框，请稍后再试。");
  composerBusy = true;
  try {
    return await task();
  } finally {
    composerBusy = false;
  }
}

async function handleMessage(message) {
  switch (message?.type) {
    case "PING":
      return { ready: true, rev: CONTENT_REV };
    case "GET_PAGE_CONTEXT":
      return collectContextWhenReady();
    case "GET_SEARCH_RESULTS":
      return collectSearchResults();
    case "FILL_COMPOSER":
      return withComposerLock(() =>
        fillComposer(
          String(message.payload?.text || ""),
          message.payload?.mode || "post",
          message.payload?.images || [],
          message.payload?.alt || "",
          Boolean(message.payload?.overwrite)
        )
      );
    case "SUBMIT_COMPOSER":
      return withComposerLock(() =>
        submitComposer(
          String(message.payload?.text || ""),
          message.payload?.mode || "post",
          message.payload?.images || [],
          message.payload?.alt || ""
        )
      );
    case "BOOKMARK_TWEET":
      return bookmarkCurrent();
    case "UNBOOKMARK_TWEET":
      return unbookmarkCurrent();
    case "LIKE_TWEET":
      return confirmTweetAction("like", "unlike", "喜欢");
    case "UNLIKE_TWEET":
      return confirmTweetAction("unlike", "like", "取消喜欢");
    case "REPOST_TWEET":
      return confirmTweetAction("retweet", "unretweet", "转发");
    case "UNREPOST_TWEET":
      return confirmTweetAction("unretweet", "retweet", "取消转发");
    case "REPLY_TO_TWEET":
      return replyToTweet(String(message.payload?.url || ""));
    case "OPEN_QUOTE":
      return withComposerLock(async () => {
        const box = await openQuoteComposer();
        if (!box) return { opened: false, reason: "没有打开引用撰写框。" };
        const text = String(message.payload?.text || "");
        const existing = normalizeComposerText(editorText(box));
        const target = normalizeComposerText(text);
        if (text && existing && existing !== target && !message.payload?.overwrite) {
          return { opened: true, filled: false, step: "confirm-overwrite", attached: 0, mediaReason: "", reason: "引用框里已有未发送内容。确认后才会覆盖。" };
        }
        const wrote = text ? fillBox(box, text) && composerHasFullText(editorText(box), text) : true;
        if (text && !wrote) {
          return { opened: true, filled: false, attached: 0, mediaReason: "", reason: "引用框没有写入完整草稿。请再试一次，或手动粘贴。" };
        }
        const media = await attachComposerImages(box, await resolvePublishImages(message.payload?.images || []));
        const altResult = await writeComposerAlt(box, message.payload?.alt || "");
        return { opened: true, filled: Boolean(text), attached: media.attached || 0, altWrote: Boolean(altResult.wrote), mediaReason: media.reason || "" };
      });
    case "SUBMIT_QUOTE":
      return withComposerLock(() =>
        submitQuote(
          String(message.payload?.text || ""),
          message.payload?.images || [],
          message.payload?.alt || "",
          Boolean(message.payload?.overwrite)
        )
      );
    case "ATTACH_IMAGES":
      return withComposerLock(async () => {
        const mode = message.payload?.mode || "post";
        const box = findComposerByMode(mode);
        if (!box) return { attached: 0, reason: "没有找到可插入配图的输入框。" };
        const media = await attachComposerImages(box, await resolvePublishImages(message.payload?.images || []));
        const altResult = await writeComposerAlt(box, message.payload?.alt || "");
        return { attached: media.attached || 0, altWrote: Boolean(altResult.wrote), reason: media.reason || "" };
      });
    case "VERIFY_COMPOSER": {
      const mode = message.payload?.mode || "post";
      const box = findComposerByMode(mode);
      const remaining = box ? normalizeComposerText(editorText(box)) : "";
      return { open: Boolean(box), empty: !remaining, remaining };
    }
    default:
      throw new Error("未知页面请求");
  }
}
})();

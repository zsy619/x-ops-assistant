import { xWeightedLength } from "./drafts.js";

const ABSOLUTE_WORDS = ["一定", "绝对", "必须", "永远", "百分之百", "史上最", "毫无疑问", "all", "never", "always"];
const CTA_WORDS = ["关注", "转发", "点赞", "评论", "私信", "链接", "订阅"];
const PHISHING_HINTS = ["空投", "领取奖励", "验证钱包", "客服私信", "稳赚", "内幕"];

export const PAGE_KIND_LABEL = {
  status: "帖子详情",
  article: "文章",
  search: "搜索页",
  home: "首页",
  profile: "主页",
  notifications: "通知",
  bookmarks: "收藏",
  media: "媒体",
  lists: "列表",
  communities: "社区",
  spaces: "Spaces",
  live: "直播",
  messages: "私信",
  explore: "探索",
  analytics: "分析",
  settings: "设置",
  compose: "发帖",
  page: "页面",
};

export const X_SURFACES = {
  home: "https://x.com/home",
  notifications: "https://x.com/notifications",
  mentions: "https://x.com/notifications/mentions",
  bookmarks: "https://x.com/i/bookmarks",
  lists: "https://x.com/i/lists",
  communities: "https://x.com/i/communities",
  messages: "https://x.com/messages",
  explore: "https://x.com/explore",
  analytics: "https://x.com/i/account_analytics",
  advancedSearch: "https://x.com/search-advanced",
  settings: "https://x.com/settings",
  premium: "https://x.com/i/premium",
  grok: "https://x.com/i/grok",
};

export function parseMetric(value) {
  const raw = String(value || "0").trim().replaceAll(",", "");
  if (!raw) return 0;
  const match = raw.match(/^([\d.]+)\s*([万亿kKmMbB万亿]?)/);
  if (!match) {
    const digits = Number(raw.replace(/[^\d.]/g, ""));
    return Number.isFinite(digits) ? digits : 0;
  }
  const amount = Number(match[1]);
  const unit = match[2];
  if (!Number.isFinite(amount)) return 0;
  if (unit === "万") return Math.round(amount * 10000);
  if (unit === "亿") return Math.round(amount * 100000000);
  if (/k/i.test(unit)) return Math.round(amount * 1000);
  if (/m/i.test(unit)) return Math.round(amount * 1000000);
  if (/b/i.test(unit)) return Math.round(amount * 1000000000);
  return amount;
}

export function engagementSnapshot(metrics = {}) {
  const replies = parseMetric(metrics.replies);
  const reposts = parseMetric(metrics.reposts);
  const likes = parseMetric(metrics.likes);
  const views = parseMetric(metrics.views);
  const quotes = parseMetric(metrics.quotes);
  const bookmarks = parseMetric(metrics.bookmarks);
  const interactions = replies + reposts + likes;
  const rate = views > 0 ? interactions / views : 0;
  return {
    replies,
    reposts,
    likes,
    views,
    quotes,
    bookmarks,
    interactions,
    rate,
    replyShare: interactions ? replies / interactions : 0,
    repostShare: interactions ? reposts / interactions : 0,
    likeShare: interactions ? likes / interactions : 0,
    rateLabel: views > 0 ? `${(rate * 100).toFixed(2)}%` : "暂无查看数",
  };
}

export function extractEntities(text) {
  const source = String(text || "");
  return {
    urls: unique(source.match(/https?:\/\/\S+/g) || []),
    mentions: unique(source.match(/@[\w]+/g) || []),
    hashtags: unique(source.match(/#[\p{L}\p{N}_]+/gu) || []),
  };
}

export function mentionAfterLimit(text, limit = 280) {
  const source = String(text || "");
  const hits = [];
  const pattern = /@[\w]+/g;
  let match = pattern.exec(source);
  while (match) {
    const prefix = source.slice(0, match.index);
    if (xWeightedLength(prefix) >= limit) hits.push(match[0]);
    match = pattern.exec(source);
  }
  return hits;
}

export function draftLengthAdvice(text, postLimit = 280) {
  const weighted = xWeightedLength(text);
  const limit = Number(postLimit) === 25000 ? 25000 : 280;
  const parts = String(text || "").trim() ? String(text).split(/(?:^|\n)\s*\d+\s*[\/\.、\)]\s*/).filter((part) => part.trim()) : [];
  const isThread = parts.length >= 2;
  const lateMentions = mentionAfterLimit(text, 280);
  const advice = [];
  if (!isThread && weighted > 280 && limit === 280) {
    advice.push("免费额度按 280 加权字符计，超长请拆成线程。");
  }
  if (!isThread && weighted > 280 && limit === 25000) {
    advice.push("已超过 280。长帖能发，但前 280 字决定是否展开；需要中途提及通知时仍建议线程。");
  }
  if (weighted > 4000) advice.push("超过 4000 加权字符后可读性下降，可考虑 Article 或线程。");
  if (weighted > limit) advice.push(`当前加权长度 ${weighted}，超过所选额度 ${limit}。`);
  if (lateMentions.length) {
    advice.push(`这些提及出现在 280 之后，对方可能收不到通知：${lateMentions.join(" ")}`);
  }
  return { weighted, limit, isThread, lateMentions, advice };
}

export function localPublishCheck(text, context = {}) {
  const draft = String(text || "").trim();
  const issues = [];
  const entities = extractEntities(draft);
  const length = draftLengthAdvice(draft, context.postLimit);
  if (!draft) issues.push("草稿是空的。");
  if (draft && draft.length < 8) issues.push("正文过短，信息量可能不够。");
  if (ABSOLUTE_WORDS.some((word) => draft.toLowerCase().includes(word))) {
    issues.push("出现绝对化措辞，建议改成可核实的判断。");
  }
  if (context.tweetText && overlapRatio(draft, context.tweetText) > 0.72) {
    issues.push("和当前帖高度重复，发出去会像复读。");
  }
  const replyHit = (context.replies || []).find((item) => overlapRatio(draft, item.text) > 0.72);
  if (replyHit) issues.push("和已有评论高度重复。");
  if (entities.urls.length > 2) issues.push("链接偏多，可能影响阅读。");
  if (entities.mentions.length > 4) issues.push("提及账号偏多。");
  if (entities.hashtags.length > 3) issues.push("话题偏多，搜索噪音会变大。");
  if (PHISHING_HINTS.some((word) => draft.includes(word))) {
    issues.push("出现常见诱导话术，发布前请再核对是否会被当成诈骗。");
  }
  if (context.mediaCount && !(context.mediaAlt || []).some(Boolean)) {
    issues.push("当前帖有媒体，但没有读到替代文本。自己发图时请补图片说明。");
  }
  issues.push(...length.advice);
  if (!CTA_WORDS.some((word) => draft.includes(word)) && draft.length > 40) {
    issues.push("没有明确下一步，读者可能不知道看完做什么。");
  }
  return {
    ok: issues.length === 0,
    issues,
    entities,
    length,
  };
}

export function overlapRatio(a, b) {
  const left = normalizeText(a);
  const right = normalizeText(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const grams = new Set(ngrams(left, 2));
  const other = ngrams(right, 2);
  if (!grams.size || !other.length) return 0;
  const hit = other.filter((item) => grams.has(item)).length;
  return hit / Math.max(other.length, 1);
}

export function splitThread(text) {
  const source = String(text || "").trim();
  if (!source) return [];
  const numbered = source
    .split(/(?:^|\n)\s*\d+\s*[\/\.、\)]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (numbered.length >= 2) return numbered;
  return source
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function filterReplies(replies, query) {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return [...(replies || [])];
  return (replies || []).filter((item) =>
    `${item.author || ""} ${item.handle || ""} ${item.text || ""}`.toLowerCase().includes(needle)
  );
}

export function sortReplies(replies, mode = "default") {
  const list = [...(replies || [])];
  if (mode === "likes") {
    return list.sort((a, b) => parseMetric(b.metrics?.likes) - parseMetric(a.metrics?.likes));
  }
  if (mode === "length") {
    return list.sort((a, b) => String(b.text || "").length - String(a.text || "").length);
  }
  if (mode === "time") {
    return list.sort((a, b) => String(b.time || "").localeCompare(String(a.time || "")));
  }
  return list;
}

export function watchDiff(previous, next) {
  const before = previous || {};
  const after = next || {};
  const replyDelta = (after.replyCount || 0) - (before.replyCount || 0);
  const likeDelta = parseMetric(after.metrics?.likes) - parseMetric(before.metrics?.likes);
  const repostDelta = parseMetric(after.metrics?.reposts) - parseMetric(before.metrics?.reposts);
  const viewDelta = parseMetric(after.metrics?.views) - parseMetric(before.metrics?.views);
  const quoteDelta = parseMetric(after.metrics?.quotes) - parseMetric(before.metrics?.quotes);
  const bookmarkDelta = parseMetric(after.metrics?.bookmarks) - parseMetric(before.metrics?.bookmarks);
  return {
    replyDelta,
    likeDelta,
    repostDelta,
    viewDelta,
    quoteDelta,
    bookmarkDelta,
    changed:
      replyDelta !== 0 ||
      likeDelta !== 0 ||
      repostDelta !== 0 ||
      viewDelta !== 0 ||
      quoteDelta !== 0 ||
      bookmarkDelta !== 0 ||
      (before.tweetText || "") !== (after.tweetText || ""),
  };
}

export function statusIdFromUrl(url) {
  const match = String(url || "").match(/\/status\/(\d+)/);
  return match ? match[1] : "";
}

export function conversationSearchQuery(url) {
  const id = statusIdFromUrl(url);
  return id ? `conversation_id:${id}` : "";
}

export function quoteSearchQuery(url) {
  const id = statusIdFromUrl(url);
  return id ? `quoted_tweet_id:${id}` : String(url || "").trim();
}

export function buildSearchQueryWithOps({
  base,
  exclude,
  fromHandle,
  toHandle,
  lang,
  since,
  until,
  withinTime,
  minFaves,
  minRetweets,
  minReplies,
  replies,
  media,
  extra = [],
} = {}) {
  const parts = [String(base || "").trim()];
  const blocked = String(exclude || "")
    .split(/[\s,，]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => (item.startsWith("-") ? item : `-${item}`));
  if (fromHandle) parts.push(`from:${String(fromHandle).replace(/^@/, "")}`);
  if (toHandle) parts.push(`to:${String(toHandle).replace(/^@/, "")}`);
  if (lang) parts.push(`lang:${String(lang).replace(/^lang:/, "")}`);
  if (since) parts.push(`since:${since}`);
  if (until) parts.push(`until:${until}`);
  if (withinTime) parts.push(`within_time:${withinTime}`);
  if (minFaves) parts.push(`min_faves:${minFaves}`);
  if (minRetweets) parts.push(`min_retweets:${minRetweets}`);
  if (minReplies) parts.push(`min_replies:${minReplies}`);
  if (replies === "only") parts.push("filter:replies");
  if (replies === "exclude") parts.push("-filter:replies");
  if (media === "images") parts.push("filter:images");
  if (media === "videos") parts.push("filter:videos");
  if (media === "links") parts.push("filter:links");
  if (media === "quotes") parts.push("filter:quote");
  parts.push(...blocked, ...extra.filter(Boolean));
  return parts.filter(Boolean).join(" ");
}

export function authorProfileUrl(handleOrAuthor) {
  const handle = String(handleOrAuthor || "").match(/@[\w]+/);
  return handle ? `https://x.com/${handle[0].slice(1)}` : "";
}

function unique(items) {
  return [...new Set(items.filter(Boolean))];
}

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, "")
    .trim();
}

function ngrams(text, size) {
  if (text.length <= size) return [text];
  const grams = [];
  for (let i = 0; i <= text.length - size; i += 1) grams.push(text.slice(i, i + size));
  return grams;
}

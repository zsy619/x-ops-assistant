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
  privacy: "https://x.com/settings/privacy_and_safety",
  security: "https://x.com/settings/security",
  notifications: "https://x.com/notifications",
  trends: "https://x.com/explore/tabs/trending",
  messagesSettings: "https://x.com/settings/direct_messages",
  notificationSettings: "https://x.com/settings/notifications",
  creatorStudio: "https://x.com/i/account_analytics",
  monetization: "https://x.com/settings/monetization",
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
  if (/假客服|官方客服私信|招聘日结|稳赚不赔/.test(draft)) {
    issues.push("出现假客服、假招聘或收益保证话术，发布前请删掉。");
  }
  if (entities.urls.some((url) => /bit\.ly|t\.cn|tinyurl|cutt\.ly|shorturl/i.test(url))) {
    issues.push("草稿含短链，读者看不出最终去向，建议换成完整链接。");
  }
  for (const url of entities.urls) {
    if (/[?&]utm_/i.test(url) && !inspectUtm(url).ok) {
      issues.push(`UTM 不完整：${url}`);
    }
  }
  if (/优惠|折扣|购买|下单|联盟|推广码/.test(draft) && !/广告|合作|推广|利益|赞助/.test(draft)) {
    issues.push("草稿像带货或合作内容，请补利益披露。");
  }
  if (entities.urls.length && draft.length > 40) {
    issues.push("正文外链可能打断阅读，长链接可放到回复里。");
  }
  if (context.mediaCount && !(context.mediaAlt || []).some(Boolean)) {
    issues.push("当前帖有媒体，但没有读到替代文本。自己发图时请补图片说明。");
  }
  const shortAlt = (context.mediaAlt || []).find((alt) => alt && alt.length < 8);
  if (shortAlt) issues.push("替代文本过短，建议写成能独立说明画面的句子。");
  const stuffedAlt = (context.mediaAlt || []).find((alt) => (alt.match(/#/g) || []).length >= 3);
  if (stuffedAlt) issues.push("替代文本话题过多，不要把图片说明写成关键词堆砌。");
  if (context.communityNote) {
    issues.push("当前帖有社区笔记。笔记是补充材料，发出前仍要核对其来源。");
  }
  if ((context.replies || []).length && overlapRatio(draft, context.tweetText || "") < 0.2) {
    const added = extractEntities(draft);
    const source = extractEntities(`${context.tweetText || ""}\n${(context.replies || []).map((item) => item.text).join("\n")}`);
    const fresh = [...added.urls, ...added.hashtags, ...added.mentions].filter(
      (item) => ![...source.urls, ...source.hashtags, ...source.mentions].includes(item)
    );
    if (!fresh.length && draft.length < 24) {
      issues.push("评论草稿信息增量偏低，建议补一个新事实、问题或经验。");
    }
  }
  issues.push(...length.advice);
  if (!CTA_WORDS.some((word) => draft.includes(word)) && draft.length > 40) {
    issues.push("没有明确下一步，读者可能不知道看完做什么。");
  }
  if (context.sensitive) issues.push("当前帖有敏感媒体标记，评论或引用前先确认是否适合公开讨论。");
  if (context.misleading) issues.push("当前帖有误导或操纵媒体提示，先核对来源。");
  if (/模板|感谢关注|欢迎交流/.test(draft) && draft.length < 30) {
    issues.push("回复偏模板腔，建议针对对方原话补一句具体信息。");
  }
  if (/\d{2,}/.test(draft) || /https?:\/\//.test(draft)) {
    issues.push("草稿含数字或链接，发出前请再核对来源。");
  }
  issues.push(...moneyScan(draft).filter((item) => !item.includes("展示数不是收入")));
  if (Number(context.postLimit) === 25000 && length.weighted > 280) {
    issues.push(...premiumNotes(context.postLimit).slice(1, 3));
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
  list,
  urlHost,
  mention,
  verified,
  follows,
  hasEngagement,
  safe,
  question,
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
  if (media === "gifs") parts.push("filter:twimg");
  if (media === "spaces") parts.push("filter:spaces");
  if (list) parts.push(`list:${String(list).replace(/^list:/, "")}`);
  if (urlHost) parts.push(`url:${String(urlHost).replace(/^url:/, "")}`);
  if (mention) parts.push(`@${String(mention).replace(/^@/, "")}`);
  if (verified) parts.push("filter:verified");
  if (follows) parts.push("filter:follows");
  if (hasEngagement) parts.push("filter:has_engagement");
  if (safe) parts.push("filter:safe");
  if (question) parts.push("?");
  parts.push(...blocked, ...extra.filter(Boolean));
  return parts.filter(Boolean).join(" ");
}

export function normalizeThreadNumbers(text) {
  const parts = splitThread(text);
  if (parts.length < 2) return String(text || "").trim();
  return parts.map((part, index) => `${index + 1}/ ${part}`).join("\n\n");
}

export function shareLabel(part, total) {
  if (!total) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

export function bookmarkTopics(items = []) {
  const counts = new Map();
  for (const item of items) {
    const entities = extractEntities(`${item.tweetText || ""} ${item.tag || ""} ${item.note || ""}`);
    for (const tag of [...entities.hashtags, ...entities.mentions]) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    const words = String(item.tweetText || "")
      .split(/[\s,，。！？、]+/)
      .map((word) => word.trim())
      .filter((word) => word.length >= 2 && word.length <= 12);
    for (const word of words.slice(0, 6)) counts.set(word, (counts.get(word) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name]) => name);
}

export function reusableSentences(items = []) {
  return items
    .flatMap((item) => String(item.tweetText || "").split(/(?<=[。！？.!?])\s*/))
    .map((line) => line.trim())
    .filter((line) => line.length >= 12 && line.length <= 80)
    .slice(0, 8);
}

export function classifyMention(text) {
  const source = String(text || "");
  if (/[?？]|吗|怎么|如何|为什么|能否|可以吗/.test(source)) return "提问";
  if (/投诉|骗人|差评|退款|举报|垃圾/.test(source)) return "投诉";
  if (/合作|商务|投放|报价|联名/.test(source)) return "合作";
  if (/采访|媒体|约稿|专访/.test(source)) return "采访";
  return "普通提及";
}

export function inspectUtm(url) {
  try {
    const parsed = new URL(url);
    const keys = ["utm_source", "utm_medium", "utm_campaign"];
    const missing = keys.filter((key) => !parsed.searchParams.get(key));
    return { ok: missing.length === 0, missing, href: parsed.href };
  } catch {
    return { ok: false, missing: ["有效链接"], href: String(url || "") };
  }
}

export function buildUtmUrl(url, { source = "x", medium = "social", campaign = "ops" } = {}) {
  const parsed = new URL(url);
  if (!parsed.searchParams.get("utm_source")) parsed.searchParams.set("utm_source", source);
  if (!parsed.searchParams.get("utm_medium")) parsed.searchParams.set("utm_medium", medium);
  if (!parsed.searchParams.get("utm_campaign")) parsed.searchParams.set("utm_campaign", campaign);
  return parsed.href;
}

export function observeBaseline(watchMap = {}) {
  const rows = Object.values(watchMap || {}).filter((item) => item && item.metrics);
  if (rows.length < 2) return ["现场记录还不够，先对几条帖记下现场，再看基线。"];
  const rates = rows.map((item) => engagementSnapshot(item.metrics || {}).rate).filter((rate) => rate > 0);
  if (!rates.length) return ["已有现场记录，但查看数不足，暂时算不出互动率基线。"];
  const avg = rates.reduce((sum, rate) => sum + rate, 0) / rates.length;
  const lines = [`自身互动率基线约 ${(avg * 100).toFixed(2)}%，样本 ${rates.length} 条。一次高低都不能当成规律。`];
  for (const item of rows.slice(0, 12)) {
    const rate = engagementSnapshot(item.metrics || {}).rate;
    if (!rate) continue;
    if (rate > avg * 1.5) lines.push(`高于基线：${item.tweetUrl || item.url || "未记录链接"} · ${(rate * 100).toFixed(2)}%`);
    if (rate < avg * 0.5) lines.push(`低于基线：${item.tweetUrl || item.url || "未记录链接"} · ${(rate * 100).toFixed(2)}%`);
  }
  return lines;
}

export function mediaAdvice(context = {}) {
  const notes = [];
  if (context.sensitive) notes.push("当前帖有敏感媒体遮罩，评论前先确认是否适合公开讨论。");
  if (context.misleading) notes.push("页面出现误导或操纵媒体提示，先核对来源再引用。");
  if ((context.photoCount || 0) >= 4) notes.push("这是多图拼贴，评论时按整组画面理解，不要只看第一张。");
  if (context.cardTitle) notes.push(`链接卡片标题：${context.cardTitle}`);
  if (context.cardDesc) notes.push(`链接卡片描述：${clipText(context.cardDesc, 120)}`);
  if (context.nativeVideo) notes.push("这是原生视频。先看完再评论；完播数据只能在分析后台看。");
  if (context.externalVideo) notes.push("这是外链视频，先打开来源页核对，再决定是否引用。");
  if (context.mediaKinds?.includes("video") && !(context.mediaAlt || []).length) {
    notes.push("视频没有读到说明文字，自己发视频时请补字幕或画面说明。");
  }
  if (context.pollRemain) notes.push(`投票剩余时间：${context.pollRemain}`);
  if (context.pollOptions?.length) {
    notes.push("投票时长建议 1 到 3 天，选项尽量短于 25 字。");
  }
  if (context.mediaCount) notes.push("头图和封面请用清晰原图，发布前检查尺寸和替代文本。");
  return notes.length ? notes : ["当前帖没有额外媒体风险。"];
}

export function safetyScan(context = {}, draft = "") {
  const text = `${context.tweetText || ""}\n${draft}`;
  const notes = [];
  if (context.sensitive) notes.push("识别到敏感内容遮罩。");
  if (context.misleading) notes.push("识别到误导或操纵媒体提示。");
  if (/bit\.ly|t\.cn|tinyurl|cutt\.ly/i.test(text)) notes.push("出现短链，先展开再判断去向。");
  if (/客服|验证码|钱包|空投|日结|招聘/.test(text)) notes.push("出现客服、空投或招聘话术，先核对方身份。");
  if (context.verified === false && /官方|客服|管理员/.test(context.author || "")) {
    notes.push("作者自称官方但未见认证，注意仿冒迹象。");
  }
  return notes.length ? notes : ["没有扫到明显的短链、仿冒或诱导话术。"];
}

export function moneyScan(draft = "") {
  const text = String(draft || "");
  const notes = [];
  if (/保证收益|稳赚|躺赚|收益截图/.test(text)) notes.push("草稿含收益保证或收益截图，发布前删掉。");
  if (/优惠|折扣|购买|下单|联盟/.test(text) && !/广告|合作|推广|赞助/.test(text)) {
    notes.push("带货内容请补利益披露，产品链接不要打断首句。");
  }
  if (/抽奖|开奖|转发抽/.test(text) && !/规则|截止|开奖时间/.test(text)) {
    notes.push("抽奖帖请写清规则、截止时间和开奖方式。");
  }
  notes.push("展示数不是收入，插件不承诺分成金额，付款和合同不在这里完成。");
  return notes;
}

export function grokVerifyNotes(draft = "") {
  const text = String(draft || "");
  const notes = ["模型摘要、链接和数字都要人工核对，不确定句应留在草稿里。"];
  if (/https?:\/\//.test(text)) notes.push("草稿含链接，发出前逐条打开核对。");
  if (/\d+(\.\d+)?%|\d{2,}/.test(text)) notes.push("草稿含数字，发出前对照原始来源。");
  if (/可能|不确定|待核实|据说/.test(text)) notes.push("草稿已保留不确定表述，不要改成绝对判断。");
  return notes;
}

export function premiumNotes(postLimit = 280) {
  return [
    Number(postLimit) === 25000 ? "当前按 Premium 长帖额度检查。" : "当前按免费 280 额度检查。",
    "长帖不能代替网页草稿箱，重要内容请先留在本机草稿。",
    "超过可读长度时，优先考虑 Article 或线程。",
    "权益说明只作提示，不构成开通或付费建议。",
  ];
}

export function invalidBookmarkUrls(items = []) {
  return items.filter((item) => !/\/status\/\d+/.test(item.tweetUrl || item.url || ""));
}

export function highBookmarkSignals(items = []) {
  return items
    .filter((item) => Number(String(item.metrics?.bookmarks || item.bookmarks || "0").replace(/[^\d]/g, "")) >= 20 || /选题|收藏/.test(item.tag || ""))
    .slice(0, 8)
    .map((item) => item.tweetText || item.note || item.tweetUrl);
}

function clipText(text, max) {
  const value = String(text || "").trim();
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

export function publicMetricNotes() {
  return [
    "查看数是展示次数，不是独立人数。",
    "转发数不含引用。引用要单独看。",
    "链接点击和主页点击只在作者后台可见，公开页读不到。",
    "插件只计算公开页能读到的数字，不把估算写成官方数据。",
  ];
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

import { aiFlavorHits } from "./ai-flavor.js";
import { contentBuildNotes } from "./content-build.js";
import { replyQualityNotes } from "./reply-quality.js";
import { xWeightedLength } from "./drafts.js";
import { githubOpenSourceUrl, sourceHomeUrl } from "./source.js";

const ABSOLUTE_WORDS = ["一定", "绝对", "必须", "永远", "百分之百", "史上最", "毫无疑问", "all", "never", "always"];
const CTA_WORDS = ["关注", "转发", "点赞", "评论", "私信", "链接", "订阅"];
const PHISHING_HINTS = ["空投", "领取奖励", "验证钱包", "客服私信", "稳赚", "内幕"];

export const PAGE_KIND_LABEL = {
  status: "帖子详情",
  article: "文章",
  wechat: "公众号",
  github: "GitHub",
  "github-readme": "GitHub README",
  "github-file": "GitHub 文件",
  "github-issue": "GitHub Issue",
  "github-pr": "GitHub PR",
  "github-release": "GitHub Release",
  "github-discussion": "GitHub Discussion",
  "github-wiki": "GitHub Wiki",
  zhihu: "知乎",
  "zhihu-article": "知乎文章",
  "zhihu-answer": "知乎回答",
  juejin: "掘金",
  segmentfault: "思否",
  weibo: "微博",
  jike: "即刻",
  medium: "Medium",
  substack: "Substack",
  arxiv: "arXiv",
  "arxiv-html": "arXiv HTML",
  huggingface: "Hugging Face",
  gitlab: "GitLab",
  "gitlab-readme": "GitLab README",
  "gitlab-file": "GitLab 文件",
  "gitlab-issue": "GitLab Issue",
  "gitlab-pr": "GitLab MR",
  "gitlab-release": "GitLab Release",
  "gitlab-wiki": "GitLab Wiki",
  "gitee-wiki": "Gitee Wiki",
  "gitee-release": "Gitee Release",
  gitee: "Gitee",
  "gitee-readme": "Gitee README",
  "gitee-file": "Gitee 文件",
  "gitee-issue": "Gitee Issue",
  "gitee-pr": "Gitee PR",
  hackernews: "Hacker News",
  bilibili: "Bilibili",
  youtube: "YouTube",
  xiaohongshu: "小红书",
  linkedin: "LinkedIn",
  reddit: "Reddit",
  producthunt: "Product Hunt",
  csdn: "CSDN",
  cnblogs: "博客园",
  stackoverflow: "Stack Overflow",
  npm: "npm",
  pypi: "PyPI",
  yuque: "语雀",
  notion: "Notion",
  feishu: "飞书",
  web: "网页文章",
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
  const bookmarkRate = views > 0 ? bookmarks / views : 0;
  return {
    replies,
    reposts,
    likes,
    views,
    quotes,
    bookmarks,
    interactions,
    rate,
    bookmarkRate,
    replyShare: interactions ? replies / interactions : 0,
    repostShare: interactions ? reposts / interactions : 0,
    likeShare: interactions ? likes / interactions : 0,
    rateLabel: views > 0 ? `${(rate * 100).toFixed(2)}%` : "暂无查看数",
    bookmarkRateLabel: views > 0 ? `${(bookmarkRate * 100).toFixed(2)}%` : "暂无查看数",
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

export function sourceFooterLabel(context = {}) {
  const kind = context.sourceKind || "";
  if (kind === "gitlab") return "GitLab";
  if (kind === "gitee") return "Gitee";
  if (kind === "github") return "GitHub";
  if (["npm", "pypi", "huggingface"].includes(kind)) return context.language === "en" ? "Project" : "项目地址";
  return "";
}

export function repoLinkCardKinds() {
  return ["github", "gitlab", "gitee"];
}

export function ensureGithubTweetDraft(text, context = {}) {
  return ensureSourceTweetDraft(text, context);
}

export function ensureSourceTweetDraft(text, context = {}) {
  const kind = context.sourceKind || "";
  if (kind === "wechat") return ensureWechatTweetDraft(text);
  if (!["github", "gitlab", "gitee", "npm", "pypi", "huggingface"].includes(kind)) return String(text || "").trim();
  const raw = String(context.tweetUrl || context.url || "").trim();
  const url = sourceHomeUrl(raw, kind) || raw;
  if (!url) return String(text || "").trim();
  const repoKind = ["github", "gitlab", "gitee"].includes(kind);
  const label = sourceFooterLabel(context) || (repoKind ? "GitHub" : "项目地址");
  const footer = `${label}：${url}`;
  let draft = String(text || "")
    .replace(/^```(?:[\w-]+)?\s*/, "")
    .replace(/\s*```$/, "")
    .trim();
  const kept = [];
  const bare = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  for (const line of draft.split("\n")) {
    const trimmed = line.trim().replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, "");
    if (/^(开源地址|项目地址|Source|Project|GitHub|GitLab|Gitee|链接)[:：]/.test(trimmed)) continue;
    if (trimmed === url || trimmed === `${url}/` || trimmed === bare || trimmed === `${bare}/`) continue;
    if (repoKind && /(?:github|gitlab|gitee)\.com\/\S*(?:\.\.\.|…)/i.test(trimmed)) continue;
    kept.push(line);
  }
  draft = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (repoKind) draft = sanitizeRepoTweetVoice(draft, context);
  if (!repoKind) draft = decorateListEmoji(draft, kind);
  const markedFooter = repoKind ? footer : /^🔗/.test(footer) ? footer : `🔗 ${footer}`;
  return draft ? `${draft}\n\n${markedFooter}` : markedFooter;
}

export function sanitizeRepoTweetVoice(text, context = {}) {
  const repo = String(context.handle || "").trim() || repoNameFromUrl(context.tweetUrl || context.url || "");
  const project = repo || "这个项目";
  return String(text || "")
    .replace(/材料称|材料显示|材料指出|材料提到|材料写道|根据材料[，,：:]?|据材料[，,：:]?|材料里|材料中/g, "")
    .replace(/页面显示|页面称|原文提到|原文称|README\s*写道|README\s*称/gi, "")
    .replace(/我的开源项目|本人的仓库|本人仓库|我的仓库|我做的仓库/g, project)
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[，,：:\s]+/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function repoNameFromUrl(url = "") {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    return parts[1] || "";
  } catch {
    return "";
  }
}

export function decorateListEmoji(text, sourceKind = "github") {
  if (!["github", "gitlab", "gitee"].includes(sourceKind)) return String(text || "").trim();
  let usedHook = false;
  return String(text || "")
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || /^(开源地址|项目地址|Source|Project)[:：]/.test(trimmed)) return line;
      const bullet = trimmed.match(/^[-•*]\s+(.*)$/);
      const body = (bullet ? bullet[1] : trimmed).replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, "");
      if (/^\p{Extended_Pictographic}/u.test(bullet ? bullet[1] : trimmed)) return line;
      const emoji = emojiForLine(body) || (bullet || usedHook ? "📌" : "✨");
      if (!bullet) usedHook = true;
      return bullet ? `- ${emoji} ${body}` : `${emoji} ${trimmed}`;
    })
    .join("\n");
}

function emojiForLine(text) {
  const rules = [
    [/安装|用法|使用|运行|命令|install|usage|run/i, "🛠️"],
    [/限制|注意|警告|不支持|风险|坑|limit|warning/i, "⚠️"],
    [/依赖|环境|要求|版本|require|depend/i, "📦"],
    [/示例|例子|演示|demo|example/i, "✨"],
    [/参数|配置|选项|设置|config|option/i, "⚙️"],
    [/步骤|流程|先|然后|step/i, "👉"],
    [/功能|特性|支持|能力|可以|feature/i, "✅"],
    [/性能|速度|延迟|benchmark/i, "⚡"],
    [/语音|声音|音频|模型|克隆|voice|audio|model/i, "🎙️"],
    [/文件|仓库|代码|文档|readme|github/i, "📂"],
  ];
  return rules.find(([pattern]) => pattern.test(text))?.[1] || "";
}

const WECHAT_URL = /https?:\/\/(?:mp\.)?weixin\.qq\.com\/\S+/gi;
const WECHAT_EMOJI_FALLBACK = ["✨", "📌", "👉", "✅", "💡", "🧩", "📝", "🔍"];

export function stripWechatArticleUrls(text) {
  return String(text || "")
    .replace(WECHAT_URL, "")
    .replace(/^[ \t]*(?:原文地址|原文链接|原文|来源链接|来源|链接)[:：]\s*$/gm, "")
    .replace(/(?:原文地址|原文链接|原文|来源链接)[:：]\s*$/gm, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function ensureWechatTweetDraft(text) {
  return decorateWechatEmoji(stripWechatArticleUrls(text));
}

export function decorateWechatEmoji(text) {
  let fallbackIndex = 0;
  return String(text || "")
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return "";
      if (/^\d+\s*\/\s*$/.test(trimmed)) return trimmed;
      const thread = trimmed.match(/^(\d+\s*\/\s*)(.+)$/);
      const bullet = trimmed.match(/^[-•*]\s+(.*)$/);
      const raw = thread ? thread[2] : bullet ? bullet[1] : trimmed;
      if (/^\p{Extended_Pictographic}/u.test(raw)) {
        return thread ? `${thread[1]}${raw}` : bullet ? `- ${raw}` : raw;
      }
      if (/^https?:\/\//i.test(raw)) {
        const marked = `🔗 ${raw}`;
        return thread ? `${thread[1]}${marked}` : marked;
      }
      const emoji = wechatEmojiForLine(raw) || WECHAT_EMOJI_FALLBACK[fallbackIndex % WECHAT_EMOJI_FALLBACK.length];
      fallbackIndex += 1;
      if (thread) return `${thread[1]}${emoji} ${raw}`;
      if (bullet) return `- ${emoji} ${raw}`;
      return `${emoji} ${raw}`;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function wechatEmojiForLine(text) {
  const rules = [
    [/打印|套打|模板|票据|pdf|svg/i, "🖨️"],
    [/订单|数据|json|csv|erp|字段/i, "📦"],
    [/限制|注意|边界|不做|免弹/i, "⚠️"],
    [/控件|功能|支持|可以|实现/i, "✅"],
    [/理解|判断|适合|场景/i, "💡"],
    [/开源|仓库|github|项目/i, "📂"],
  ];
  return rules.find(([pattern]) => pattern.test(text))?.[1] || emojiForLine(text);
}

function draftKeepsSource(draft, sourceUrl) {
  const bare = sourceUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (draft.includes(sourceUrl) || draft.includes(bare)) return true;
  try {
    const parsed = new URL(sourceUrl);
    const path = `${parsed.host}${parsed.pathname}`.replace(/\/$/, "");
    return Boolean(path && path.length > 8 && draft.includes(path));
  } catch {
    return false;
  }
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
  const flavorHits = aiFlavorHits(draft);
  if (flavorHits.length) {
    issues.push(`草稿还有 AI 套话：${flavorHits.slice(0, 3).join("、")}。`);
  }
  if (context.tweetText && overlapRatio(draft, context.tweetText) > 0.72) {
    issues.push(context.sourceKind && context.sourceKind !== "x" ? "和原材料高度重复，发出去会像洗稿。" : "和当前帖高度重复，发出去会像复读。");
  }
  const sourceUrl = String(context.tweetUrl || context.url || "").trim();
  const repoKinds = ["github", "gitlab", "gitee"];
  const packageKinds = ["npm", "pypi", "huggingface"];
  const footerKinds = [...repoKinds, ...packageKinds];
  const homeUrl = footerKinds.includes(context.sourceKind) ? sourceHomeUrl(sourceUrl, context.sourceKind) || sourceUrl : "";
  if (draft && footerKinds.includes(context.sourceKind)) {
    const last = draft.split("\n").map((line) => line.trim()).filter(Boolean).at(-1) || "";
    const label = repoKinds.includes(context.sourceKind) ? sourceFooterLabel(context) || "GitHub" : "项目地址";
    if (repoKinds.includes(context.sourceKind)) {
      if (homeUrl && !draftKeepsSource(draft, homeUrl)) {
        issues.push(`${({ github: "GitHub", gitlab: "GitLab", gitee: "Gitee" }[context.sourceKind] || "当前")}草稿需要保留完整仓库链接，X 会据此自动解析出仓库卡片。`);
      } else if (
        !/^(?:GitHub|GitLab|Gitee|开源地址|链接)[:：]\s*https?:\/\/\S+/i.test(last)
        && !(homeUrl && draftKeepsSource(last, homeUrl))
        && !(homeUrl && draftKeepsSource(draft, homeUrl) && /^#[\p{L}\p{N}_]+(?:\s+#[\p{L}\p{N}_]+)*$/u.test(last))
      ) {
        issues.push(`${({ github: "GitHub", gitlab: "GitLab", gitee: "Gitee" }[context.sourceKind] || "当前")}草稿最后一行应写成「${label}：」加完整仓库链接，方便 X 解析出仓库卡片。`);
      }
      if (/(?:github|gitlab|gitee)\.com\/\S*(?:\.\.\.|…)/i.test(draft)) {
        issues.push("仓库链接被截断了。请写成完整地址，X 才能解析出仓库卡片。");
      }
      if (/材料称|材料显示|根据材料|我的仓库|我的开源项目/.test(draft)) {
        issues.push("仓库推文里还有「材料称」「我的仓库」这类转述，建议改成直接陈述项目。");
      }
      if (/\bIssues?\b|议题|合并请求|Discussion|讨论区/.test(draft) && !/issue tracker|议题追踪/i.test(context.tweetText || "")) {
        issues.push("仓库推文写到了 Issue 或讨论，建议只保留项目本身的核心内容。");
      }
    } else if (!/^(?:\p{Extended_Pictographic}\uFE0F?\s*)?(?:开源地址|项目地址|Source|Project)[:：]\s*\S+/u.test(last) || (homeUrl && !draftKeepsSource(last, homeUrl))) {
      issues.push(`${({ npm: "npm", pypi: "PyPI", huggingface: "Hugging Face" }[context.sourceKind] || "当前")}草稿最后一行必须写成「${label}：」加来源链接。`);
    }
  } else if (draft && context.sourceKind === "wechat") {
    if (/mp\.weixin\.qq\.com/i.test(draft)) {
      issues.push("公众号草稿尽量不要带原文地址。");
    }
  } else if (draft && context.sourceKind && context.sourceKind !== "x" && sourceUrl && !draftKeepsSource(draft, sourceUrl)) {
    issues.push("外部材料改写后应保留来源链接，方便读者核对。");
  }
  const replyHit = (context.replies || []).find((item) => overlapRatio(draft, item.text) > 0.72);
  if (replyHit) issues.push("和已有评论高度重复。");
  if (entities.urls.length > 2) issues.push("链接偏多，可能影响阅读。");
  if (entities.mentions.length > 4) issues.push("提及账号偏多。");
  if (entities.hashtags.length > 4) issues.push("话题偏多，搜索噪音会变大。");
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
  const sourceFooterOnly = footerKinds.includes(context.sourceKind)
    && /(?:^|\n)\s*(?:\p{Extended_Pictographic}\uFE0F?\s*)?(?:开源地址|项目地址|GitHub|GitLab|Gitee|Source|Project|链接)[:：]\s*\S+\s*$/u.test(draft)
    && entities.urls.length <= 1;
  const keepsRequiredSource = context.sourceKind && context.sourceKind !== "x" && sourceUrl && draftKeepsSource(draft, homeUrl || sourceUrl);
  if (entities.urls.length && draft.length > 40 && !sourceFooterOnly && !keepsRequiredSource) {
    issues.push("正文外链可能打断阅读。可用「拆到一楼」生成主帖和一楼草稿。");
  }
  if (draft) {
    const listDraft = /(?:^|\n)\s*[-•*]\s+\S/.test(draft);
    if (!listDraft) issues.push(...firstLineCheck(draft).notes);
    if (foldPreview(draft).mobileFold) {
      issues.push("手机折叠线大约在第 5 行。请确认工具、问题和判断出现在折叠前。");
    }
  }
  if (draft) {
    issues.push(...contentBuildNotes(draft, context).slice(0, 4));
  }
  if (draft.length > 80) {
    const structureNotes = reusableStructureNotes(draft).filter((item) => !item.includes("已有可复用结构"));
    issues.push(...(repoKinds.includes(context.sourceKind)
      ? structureNotes.filter((item) => !item.includes("步骤、清单或对比"))
      : structureNotes));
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
  if (context.replyDraft) {
    issues.push(...replyQualityNotes(draft, context).slice(0, 3));
  }
  issues.push(...length.advice);
  if (draft.length > 120 && !/(开源地址|项目地址|GitHub|GitLab|Gitee|来源|下一步|可以先|建议先)[:：]?/.test(draft) && !CTA_WORDS.some((word) => draft.includes(word))) {
    issues.push("长草稿可以补一个可核对的下一步，例如来源或先看哪一段。");
  }
  if (context.sensitive) issues.push("当前帖有敏感媒体标记，评论或引用前先确认是否适合公开讨论。");
  if (context.misleading) issues.push("当前帖有误导或操纵媒体提示，先核对来源。");
  if (/模板|感谢关注|欢迎交流/.test(draft) && draft.length < 30) {
    issues.push("回复偏模板腔，建议针对对方原话补一句具体信息。");
  }
  if ((/\d{3,}/.test(draft) || /https?:\/\//.test(draft)) && draft.length > 80) {
    issues.push("草稿含较长数字或链接，发出前请再核对来源。");
  }
  if (context.needsRealProof) {
    issues.push("这条主张适合配真实截图或数据图。生图不能冒充证据。");
  }
  issues.push(...moneyScan(draft).filter((item) => !item.includes("展示数不是收入")));
  if (Number(context.postLimit) === 25000 && length.weighted > 280) {
    issues.push(...premiumNotes(context.postLimit).slice(1, 3));
  }
  return {
    ok: issues.length === 0,
    issues,
    fixes: issues.map((issue) => publishFixFor(issue)).filter(Boolean),
    entities,
    length,
  };
}

export function sourceCoverageIssue(draft = "", source = "") {
  const headings = String(source || "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^#{1,3}\s+\S/.test(line) && !/^#{1,3}\s+(table of contents|目录|license|许可证)$/i.test(line));
  const bullets = String(draft || "")
    .split("\n")
    .filter((line) => /^\s*[-•*]\s+\S/.test(line));
  if (headings.length >= 3 && bullets.length < headings.length) {
    return `材料有 ${headings.length} 个小节，清单只有 ${bullets.length} 条，可能有遗漏。请按原文小节补全。`;
  }
  return "";
}

export function publishFixFor(issue = "") {
  if (/公众号草稿尽量不要带原文地址/.test(issue)) return { issue, action: "strip-wechat-url" };
  if (/开源地址|项目地址|来源链接|仓库链接|仓库卡片/.test(issue)) return { issue, action: "append-source" };
  if (/清单体|可能有遗漏/.test(issue)) return { issue, action: "need-list" };
  if (/外链可能打断/.test(issue)) return { issue, action: "split-link" };
  if (/真实截图/.test(issue)) return { issue, action: "need-real-image" };
  return null;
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

export function observeBaseline(watchMap = {}, current = null) {
  const rows = Object.values(watchMap || {}).filter((item) => item && item.metrics);
  if (rows.length < 5) return ["现场记录还不够，至少记下 5 条帖后再看基线。"];
  const snaps = rows.map((item) => engagementSnapshot(item.metrics || {}));
  const rates = snaps.map((item) => item.rate).filter((rate) => rate > 0);
  const views = snaps.map((item) => item.views).filter((value) => value > 0);
  const bookmarkRates = snaps.map((item) => item.bookmarkRate).filter((rate) => rate > 0);
  if (!rates.length) return ["已有现场记录，但查看数不足，暂时算不出互动率基线。"];
  const medianRate = median(rates);
  const avg = rates.reduce((sum, rate) => sum + rate, 0) / rates.length;
  const lines = [
    `自身互动率中位数约 ${(medianRate * 100).toFixed(2)}%，均值约 ${(avg * 100).toFixed(2)}%，样本 ${rates.length} 条。一次高低都不能当成规律。`,
  ];
  if (bookmarkRates.length) {
    lines.push(`自身收藏率中位数约 ${(median(bookmarkRates) * 100).toFixed(2)}%。收藏率单独看，不并进互动率。`);
  }
  for (const item of rows.slice(0, 12)) {
    const rate = engagementSnapshot(item.metrics || {}).rate;
    if (!rate) continue;
    if (rate > medianRate * 1.5) lines.push(`高于中位数：${item.tweetUrl || item.url || "未记录链接"} · ${(rate * 100).toFixed(2)}%`);
    if (rate < medianRate * 0.5) lines.push(`低于中位数：${item.tweetUrl || item.url || "未记录链接"} · ${(rate * 100).toFixed(2)}%`);
  }
  if (current?.metrics) {
    const snap = engagementSnapshot(current.metrics);
    if (snap.views && views.length) {
      const medianViews = median(views);
      if (medianViews) lines.push(`本篇查看约为日常中位数的 ${(snap.views / medianViews).toFixed(1)} 倍。`);
    }
    if (snap.views) lines.push(`本篇收藏率 ${snap.bookmarkRateLabel}。`);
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
    "收藏率按收藏数除以查看数计算，和喜欢、转发分开看。",
  ];
}

export function authorProfileUrl(handleOrAuthor) {
  const handle = String(handleOrAuthor || "").match(/@[\w]+/);
  return handle ? `https://x.com/${handle[0].slice(1)}` : "";
}

export function firstContentLine(text) {
  return String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean) || "";
}

export function wrapDisplayLines(text, lineWeight) {
  const width = Math.max(8, Number(lineWeight) || 42);
  const lines = [];
  for (const paragraph of String(text || "").split("\n")) {
    if (!paragraph) {
      lines.push("");
      continue;
    }
    let current = "";
    let weight = 0;
    const tokens = paragraph.match(/https?:\/\/\S+|./gu) || [];
    for (const token of tokens) {
      const next = [...token].reduce((sum, char) => sum + displayWeight(char), 0);
      if (current && weight + next > width) {
        lines.push(current);
        current = token;
        weight = next;
      } else {
        current += token;
        weight += next;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export function foldPreview(text) {
  const source = String(text || "").trim();
  const mobileLines = wrapDisplayLines(source, 42);
  const desktopLines = wrapDisplayLines(source, 80);
  const weighted = xWeightedLength(source);
  const mobileFold = Boolean(source) && (mobileLines.filter(Boolean).length > 5 || weighted > 280);
  const desktopFold = Boolean(source) && (desktopLines.filter(Boolean).length > 8 || weighted > 280);
  const notes = [];
  if (!source) notes.push("草稿是空的，还不能预演折叠线。");
  else {
    notes.push(`手机约 ${mobileLines.filter(Boolean).length} 行，桌面约 ${desktopLines.filter(Boolean).length} 行。这是按字宽估算，中英文混排可能有 1 行误差，不是 X 的精确排版。`);
    if (mobileLines.filter(Boolean).length > 5) notes.push("手机时间线大约在第 5 行出现「显示更多」。");
    else if (weighted > 280) notes.push("手机端超过免费 280 加权后，通常也会出现「显示更多」。");
    if (desktopLines.filter(Boolean).length > 8) notes.push("桌面时间线大约在第 8 行出现「显示更多」。");
    else if (weighted > 280) notes.push("桌面端超过免费 280 加权后，通常也会出现「显示更多」。");
    if (!mobileFold && !desktopFold) notes.push("按当前估算，手机和桌面都能在折叠前看完。");
  }
  return {
    mobileVisible: mobileLines.slice(0, 5).join("\n"),
    mobileHidden: mobileLines.slice(5).join("\n"),
    desktopVisible: desktopLines.slice(0, 8).join("\n"),
    desktopHidden: desktopLines.slice(8).join("\n"),
    mobileLineCount: mobileLines.filter(Boolean).length,
    desktopLineCount: desktopLines.filter(Boolean).length,
    mobileFold,
    desktopFold,
    notes,
  };
}

export function firstLineCheck(text) {
  const first = firstContentLine(text);
  const notes = [];
  if (!first) return { first: "", notes: String(text || "").trim() ? [] : ["草稿是空的。"], ok: false };
  const hasNumber = /\d/.test(first);
  const hasTool = /[A-Za-z][A-Za-z0-9.+#-]{1,}|《[^》]+》/.test(first);
  const hasQuestion = /[？?]/.test(first);
  const hasJudgment = /不要|应该|其实|结论|建议|先看|只有|不是|失效|有效/.test(first);
  const hashtags = first.match(/#[\p{L}\p{N}_]+/gu) || [];
  if (/^(大家好|今天分享|最近发现|说一下|来聊聊|分享一个)/.test(first)) {
    notes.push("第一行偏寒暄，读者还看不到具体对象或判断。");
  }
  if (!hasNumber && !hasTool && !hasQuestion && !hasJudgment) {
    notes.push("第一行还没有具体工具、问题、数字或判断。");
  }
  if (hashtags.length >= 2) notes.push("第一行话题偏多，具体对象更容易被读到。");
  if ([...first].reduce((sum, char) => sum + displayWeight(char), 0) > 84) {
    notes.push("第一行偏长，手机折叠前可能只看到半句。");
  }
  return { first, hasNumber, hasTool, hasQuestion, hasJudgment, notes, ok: notes.length === 0 };
}

export function splitLinksToFirstReply(text) {
  const source = String(text || "").trim();
  const urls = extractEntities(source).urls;
  if (!urls.length) return { main: source, reply: "", urls: [] };
  let main = source;
  for (const url of urls) main = main.split(url).join("");
  main = main
    .replace(/[ \t]+\n/g, "\n")
    .replace(/(?:延伸阅读|链接|来源)[:：]\s*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  const reply = urls.length === 1 ? `延伸阅读：${urls[0]}` : `延伸阅读：\n${urls.join("\n")}`;
  return { main, reply, urls };
}

export function reusableStructureNotes(text) {
  const draft = String(text || "");
  const notes = [];
  const hasSteps = /(?:^|\n)\s*(?:\d+[\.\/、\)]|[-*•])\s+\S/.test(draft);
  const hasList = /清单|步骤|对比|模板|对照/.test(draft);
  const hasPitfall = /踩坑|不要|避免|失败|注意|边界/.test(draft);
  if (!hasSteps && !hasList) notes.push("草稿还没有步骤、清单或对比，读者较难收藏后照着做。");
  if (!hasPitfall && draft.trim().length > 40) notes.push("可以补一个踩坑或适用边界，方便别人复用。");
  if (!notes.length) notes.push("草稿已有可复用结构。");
  return notes;
}

export function angleGapNotes(posts = [], draft = "") {
  const rows = (posts || [])
    .map((item) => ({
      author: item.author || "",
      text: item.text || item.tweetText || "",
      first: firstContentLine(item.text || item.tweetText || ""),
    }))
    .filter((item) => item.text);
  if (!rows.length) return ["还没有同类帖。先搜索并读取结果，再对照切口。"];
  const tokenCount = new Map();
  for (const row of rows) {
    for (const token of angleTokens(row.first || row.text)) {
      tokenCount.set(token, (tokenCount.get(token) || 0) + 1);
    }
  }
  const saturated = [...tokenCount.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const draftTokens = new Set(angleTokens(firstContentLine(draft) || draft));
  const overlap = saturated.filter(([token]) => draftTokens.has(token));
  const lines = [`已对照 ${rows.length} 条同类帖。这是当前结果里的本地对照，不是全网结论。`];
  if (rows.length < 3) lines.push("样本量偏少，切口结论只能当参考。");
  if (saturated.length) lines.push(`反复出现的切口：${saturated.map(([token, count]) => `${token}（${count}）`).join("、")}`);
  else lines.push("当前结果里还没有明显重复的开头切口。");
  if (overlap.length) lines.push(`草稿首行和已有切口重叠：${overlap.map(([token]) => token).join("、")}。可换一个还没人写的对象、步骤或对照。`);
  else if (draft.trim()) lines.push("草稿首行和当前同类开头重叠不高，仍请人工确认有没有新信息。");
  const unusedHints = ["实测步骤", "失败对照", "成本数字", "适用边界", "和旧方案对比"];
  const unused = unusedHints.filter((hint) => !rows.some((row) => row.text.includes(hint.slice(0, 2))));
  if (unused.length) lines.push(`还可考虑的空切口：${unused.slice(0, 3).join("、")}。`);
  return lines;
}

export function hookLibrary(items = []) {
  const seen = new Set();
  const hooks = [];
  for (const item of items || []) {
    const line = firstContentLine(item.tweetText || item.text || item.note || "");
    if (line.length < 8 || seen.has(line)) continue;
    seen.add(line);
    hooks.push(line);
    if (hooks.length >= 8) break;
  }
  return hooks;
}

export function goldenWindowNotes(context = {}, now = Date.now()) {
  const posted = Date.parse(context.time || "");
  const notes = [];
  if (!posted) notes.push("没有读到发帖时间。打开帖子详情后再看黄金窗口。");
  else {
    const minutes = Math.max(0, Math.round((now - posted) / 60000));
    if (minutes <= 30) notes.push(`发布约 ${minutes} 分钟，仍在前 30 分钟窗口。优先回复有信息量的评论。`);
    else if (minutes <= 60) notes.push(`发布约 ${minutes} 分钟，仍在首小时窗口。`);
    else notes.push(`已发布约 ${Math.max(1, Math.round(minutes / 60))} 小时。首小时窗口已过，仍可回复提问和补充事实。`);
  }
  const replies = context.replies || [];
  const useful = replies.filter((item) => /[？?]|怎么|如何|数据|步骤|失败|对比/.test(item.text || "")).slice(0, 5);
  if (useful.length) {
    notes.push("建议先回这些有信息量的评论：");
    for (const item of useful) notes.push(`${item.author || "评论"}：${clipText(item.text, 80)}`);
  } else if (replies.length) {
    notes.push("当前可见评论里提问和补充还不多，先看完整评论区再决定回哪一条。");
  } else {
    notes.push("还没有读到评论。刷新后再看窗口内该回什么。");
  }
  notes.push("这里只提醒，不会自动回复。");
  return notes;
}

export function postingIntervalNotes(lastPostedAt, now = Date.now()) {
  const posted = Date.parse(lastPostedAt || "");
  if (!posted) return ["本机还没有记下上次发帖时间。发出主帖后会开始记录间隔。"];
  const hours = (now - posted) / 3600000;
  if (hours < 2) {
    return [
      `距离上次主帖约 ${Math.max(1, Math.round(hours * 60))} 分钟。相邻主帖可先隔开 2 到 4 小时，避免自己的帖互相抢推荐。这只是提示，不是平台保证。`,
    ];
  }
  if (hours < 4) return [`距离上次主帖约 ${hours.toFixed(1)} 小时，已过最短间隔，仍建议把当前这条写完整再发。`];
  return [`距离上次主帖约 ${hours.toFixed(1)} 小时。`];
}

function median(values) {
  const sorted = [...values].filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function displayWeight(char) {
  return char.codePointAt(0) > 0xff ? 2 : 1;
}

function angleTokens(text) {
  const source = String(text || "");
  const latin = source.match(/[A-Za-z][A-Za-z0-9.+#-]{2,}/g) || [];
  const cjk = source.match(/[\u4e00-\u9fff]{2,6}/g) || [];
  return unique([...latin, ...cjk]).slice(0, 8);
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

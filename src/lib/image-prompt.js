export const X_IMAGE_PROMPT_LIMIT = 1500;

const TECH_AESTHETIC =
  "One claim, one picture. High contrast, large shapes, readable in one second at phone timeline size.";

const IMAGE_EXCLUSIONS =
  "No readable text, letters, numbers, logos, watermarks, fake dashboards, fake terminals, fake chats, fake X screenshots, invented charts, neon city, glowing brain, robot handshake, or real faces.";

const IDIOM_GUARD =
  "Show the factual event only. Do not draw idiom props such as champagne, popcorn, gossip crowds, or face-slapping.";

const SHOT_VARIATIONS = [
  "same claim, opening state or first step",
  "same claim, the turning detail",
  "same claim, after state or result",
  "same claim, leftover constraint or next step",
];

const IMAGE_TYPES = {
  "before-after": {
    intent: "proof",
    label: "before / after",
    guidance: "Show a clear before-and-after of the factual result. No invented numbers or fake dashboards.",
  },
  "pipeline-diagram": {
    intent: "saves",
    label: "pipeline diagram",
    guidance: "Show a simple 3 to 5 step unlabeled pipeline of the actual method. Large shapes, one direction.",
  },
  "system-map": {
    intent: "saves",
    label: "system map",
    guidance: "Show a compact unlabeled map of the real parts and how they connect. No fake architecture labels.",
  },
  "cheat-sheet": {
    intent: "saves",
    label: "one-page cheat sheet",
    guidance: "Show a dense one-page layout of unlabeled blocks that stand for the list. No readable words.",
  },
  "old-vs-new": {
    intent: "replies",
    label: "old way vs new way",
    guidance: "Split the frame into the old habit and the new habit. No ranking labels or fake scores.",
  },
  "physical-artifact": {
    intent: "reach",
    label: "physical artifact",
    guidance: "One factual object or scene from the post, large and centered, readable in one second.",
  },
};

const GENERIC_TECH_FALLBACK =
  "Do not swap in an unrelated laptop, phone, chip, server rack, elevator, metal door, or empty lab.";

const IDIOM_PATTERNS = [
  /开香槟/g,
  /吃瓜/g,
  /打脸/g,
  /翻车/g,
  /画饼/g,
  /割韭菜/g,
  /躺平/g,
  /内卷/g,
  /破防/g,
  /真香/g,
  /爷青回/g,
  /遥遥领先/g,
];

export function xImageSpec(count = 1, context = {}) {
  const total = Math.min(4, Math.max(1, Number(count) || 1));
  const articleSource = context?.pageKind === "article" || ["wechat", "zhihu", "juejin", "medium", "substack", "cnblogs", "csdn"].includes(context?.sourceKind);
  if (total === 1) {
    return {
      count: 1,
      role: articleSource ? "article-source-post" : "post-single",
      aspectRatio: "16:9",
      width: 1600,
      height: 900,
      openAiSize: "1792x1024",
      label: articleSource
        ? "文章来源仍按帖子单图 1600×900 / 16:9 输出，落在 X 单图完整展示的 2:1 到 3:4 区间"
        : "单图 1600×900 / 16:9，落在 X 单图完整展示的 2:1 到 3:4 区间",
      crop: "Single X photo, 16:9, shown in full between 2:1 and 3:4. Keep the subject in the central 80 percent.",
    };
  }
  return {
    count: total,
    role: "post-carousel",
    aspectRatio: "1:1",
    width: 1280,
    height: 1280,
    openAiSize: "1024x1024",
    label: `${total} 图横滑轮播，单张用 1:1，主体必须居中`,
    crop: "X carousel, not a grid. Keep the subject in the central 80 percent.",
  };
}

export function articleCoverSpec() {
  return {
    role: "article-cover",
    aspectRatio: "5:2",
    width: 1600,
    height: 640,
    label: "X 文章封面按社区通行的 5:2，1600×640；官方未公布固定像素",
    crop: "Article covers are a wide 5:2 band. Keep the subject in the central 70 percent of the width and avoid the bottom-left badge zone. No text on the image.",
  };
}

export function sanitizeImagePrompt(text) {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#+\s*/gm, "")
    .replace(/["“”]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripIdioms(text) {
  let value = String(text || "");
  for (const pattern of IDIOM_PATTERNS) value = value.replace(pattern, " ");
  return value.replace(/\s+/g, " ").trim();
}

export function parseImagePlan(raw, count = 1) {
  const text = String(raw || "").trim();
  const total = Math.min(4, Math.max(1, Number(count) || 1));
  const series = matchLabeledLine(text, /^(?:总调|SERIES|Series)\s*[:：]\s*(.+)$/im);
  const type = matchLabeledLine(text, /^(?:类型|TYPE|Type)\s*[:：]\s*(.+)$/im);
  const alt = matchLabeledLine(text, /^(?:替代文本|ALT|Alt)\s*[:：]\s*(.+)$/im);
  const shots = [];
  for (let index = 1; index <= total; index += 1) {
    const shot = matchLabeledLine(
      text,
      new RegExp(`^(?:第\\s*${index}\\s*张|SHOT\\s*${index}|Shot\\s*${index})\\s*[:：]\\s*(.+)$`, "im")
    );
    if (shot) shots.push(sanitizeImagePrompt(shot));
  }
  if (!shots.length && text) {
    const cleaned = sanitizeImagePrompt(
      text.replace(/^(?:类型|总调|替代文本|TYPE|SERIES|ALT|Type|Series|Alt)\s*[:：].*$/gim, "")
    );
    if (cleaned) shots.push(cleaned);
  }
  while (shots.length && shots.length < total) {
    shots.push(varyShot(shots[0], shots.length));
  }
  return {
    series: sanitizeImagePrompt(series) || defaultSeries(),
    type: sanitizeImagePrompt(type),
    shots: shots.slice(0, total),
    alt: sanitizeImagePrompt(alt),
    raw: text,
  };
}

export function classifyImageIntent(draft = "", context = {}) {
  const text = `${draft}\n${context.tweetText || ""}\n${context.pageTitle || ""}\n${context.pageText || ""}`;
  const source = context.sourceKind || "";
  if (/对比|对照|取代|不如|旧方案|\bvs\.?\b|versus/i.test(text)) {
    return imageType("old-vs-new");
  }
  if (/之前|之后|前后|before|after/i.test(text)) {
    return imageType("before-after");
  }
  if (/数据|实测|增长|下降|benchmark|转化|浏览|证明/i.test(text) || /\d+\s*%/.test(text)) {
    return imageType("before-after");
  }
  if (/清单|对照表|cheat/i.test(text)) {
    return imageType("cheat-sheet");
  }
  if (
    /步骤|流程|怎么|如何|教程|指南|用法|安装|pipeline|workflow/i.test(text) ||
    ["github", "gitlab", "gitee", "npm", "pypi", "huggingface"].includes(source)
  ) {
    return imageType("pipeline-diagram");
  }
  if (source === "arxiv") return imageType("system-map");
  return imageType("physical-artifact");
}

export function visualAnchors(draft = "", context = {}) {
  const source = stripIdioms(`${draft}\n${context.tweetText || ""}\n${context.pageTitle || ""}`);
  const latin = [...source.matchAll(/\b[A-Za-z][A-Za-z0-9.+#-]{1,32}\b/g)].map((item) => item[0]);
  const unique = [];
  for (const item of latin) {
    if (/^(the|and|for|with|from|this|that|http|https|www|com)$/i.test(item)) continue;
    if (!unique.includes(item)) unique.push(item);
    if (unique.length >= 8) break;
  }
  return unique;
}

export function semanticBrief(draft = "", context = {}) {
  const draftText = stripIdioms(String(draft || "").replace(/\s+/g, " ").trim());
  const postText = stripIdioms(String(context.tweetText || "").replace(/\s+/g, " ").trim());
  const brief = [draftText, postText && postText !== draftText ? postText : ""].filter(Boolean).join(" | ");
  return brief.slice(0, 220);
}

export function composeXImagePrompt({ shot, series, draft, context, count, index, spec, type }) {
  const frame = spec || xImageSpec(count, context);
  const anchors = visualAnchors(draft, context);
  const pick = resolveImageType(type, draft, context);
  const parts = [
    sanitizeImagePrompt(shot),
    `Image ${Number(index) + 1}/${frame.count}. ${frame.crop} ${frame.width}x${frame.height}.`,
    `Match the image to the claim. Preferred type: ${pick.label}. ${pick.guidance}`,
    IDIOM_GUARD,
    GENERIC_TECH_FALLBACK,
    sourceSceneHint(context),
    IMAGE_EXCLUSIONS,
    sanitizeImagePrompt(series) || defaultSeries(),
    TECH_AESTHETIC,
    anchors.length ? `Unlabeled named context: ${anchors.join(", ")}.` : "",
  ].filter(Boolean);
  return clipPrompt(parts.join(" "));
}

export function clipPrompt(text, limit = X_IMAGE_PROMPT_LIMIT) {
  const value = sanitizeImagePrompt(text);
  if (value.length <= limit) return value;
  const suffix = ` ${IDIOM_GUARD} ${GENERIC_TECH_FALLBACK} ${IMAGE_EXCLUSIONS}`;
  const budget = Math.max(240, limit - suffix.length);
  const head = value.slice(0, budget).replace(/[A-Za-z0-9\u4e00-\u9fff]+$/, "").trim();
  return `${head || value.slice(0, budget).trim()}${suffix}`.slice(0, limit);
}

export function fallbackImageAlt(draft, count = 1) {
  const brief = stripIdioms(String(draft || "当前材料配图")).replace(/\s+/g, " ").slice(0, 36);
  return Number(count) > 1 ? `一组对应正文事实的配图：${brief}` : `对应正文事实的配图：${brief}`;
}

function sourceSceneHint(context = {}) {
  const source = context?.sourceKind || "";
  if (["github", "gitlab", "gitee", "npm", "pypi", "huggingface"].includes(source)) {
    return "Show the real workflow or artifact this software or model is about. Do not draw code screenshots, terminals, or generic server rooms.";
  }
  if (source === "arxiv") {
    return "Show the physical subject or a simple unlabeled system map of the paper. Do not draw equation boards or generic lab stock.";
  }
  if (["bilibili", "youtube"].includes(source)) {
    return "Show the visible subject named by the video title or description. Do not draw a generic video player.";
  }
  return "";
}

function defaultSeries() {
  return "Same lighting, color, and factual story world across the set.";
}

function varyShot(base, index) {
  return `${sanitizeImagePrompt(base)}. Same visual system, ${SHOT_VARIATIONS[index % SHOT_VARIATIONS.length]}.`;
}

function imageType(id) {
  return { id, ...IMAGE_TYPES[id] };
}

function resolveImageType(type, draft, context) {
  const needle = String(type || "").toLowerCase();
  const matched = Object.entries(IMAGE_TYPES).find(
    ([id, item]) => needle.includes(id) || needle.includes(item.label)
  );
  return matched ? imageType(matched[0]) : classifyImageIntent(draft, context);
}

function matchLabeledLine(text, pattern) {
  const match = String(text || "").match(pattern);
  return match ? match[1].trim() : "";
}

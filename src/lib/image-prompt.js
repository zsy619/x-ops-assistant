export const X_IMAGE_PROMPT_LIMIT = 1500;

const TECH_AESTHETIC = [
  "Editorial technology photograph, precise and calm.",
  "One dominant subject, clear focal point, generous negative space.",
  "Real materials such as glass, brushed metal, silicon, matte polymer, paper, or a working desk.",
  "Controlled lighting with a soft key light, subtle rim light, and natural contrast.",
  "Restrained palette of graphite, cool white, and one signal-blue accent.",
  "Sharp but natural detail, readable silhouette even as a small timeline thumbnail.",
].join(" ");

const IMAGE_EXCLUSIONS = [
  "No text, letters, numbers, captions, logos, watermarks, QR codes, UI screenshots, or labeled charts.",
  "No cyberpunk neon city, glowing brain, robot handshake, matrix rain, or generic stock handshake unless the post is literally about that.",
  "Do not invent product interfaces, fake papers, or unreadable screens.",
  "Do not depict a real person's face.",
].join(" ");

const SHOT_VARIATIONS = [
  "wide establishing view of the same technological scene",
  "closer detail of the main technological object",
  "working context around the same subject from a different camera angle",
  "supporting artifact from the same story, quieter composition",
];

export function xImageSpec(count = 1) {
  const total = Math.min(4, Math.max(1, Number(count) || 1));
  if (total === 1) {
    return {
      count: 1,
      aspectRatio: "16:9",
      width: 1536,
      height: 864,
      openAiSize: "1792x1024",
      label: "单图 16:9，落在 X 单图完整展示的 2:1 到 3:4 区间",
      crop: "A single X image is shown in full when the ratio stays between 2:1 and 3:4. Keep the subject inside the central 80 percent.",
    };
  }
  return {
    count: total,
    aspectRatio: "1:1",
    width: 1280,
    height: 1280,
    openAiSize: "1024x1024",
    label: `${total} 图宫格，X 会裁切预览，主体必须居中`,
    crop: "X crops each tile in a multi-image grid toward a square. Keep the subject in the central 70 percent.",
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

export function parseImagePlan(raw, count = 1) {
  const text = String(raw || "").trim();
  const total = Math.min(4, Math.max(1, Number(count) || 1));
  const series = matchLabeledLine(text, /^(?:总调|SERIES|Series)\s*[:：]\s*(.+)$/im);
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
      text.replace(/^(?:总调|替代文本|SERIES|ALT|Series|Alt)\s*[:：].*$/gim, "")
    );
    if (cleaned) shots.push(cleaned);
  }
  while (shots.length && shots.length < total) {
    shots.push(varyShot(shots[0], shots.length));
  }
  return {
    series: sanitizeImagePrompt(series) || defaultSeries(),
    shots: shots.slice(0, total),
    alt: sanitizeImagePrompt(alt),
    raw: text,
  };
}

export function visualAnchors(draft = "", context = {}) {
  const source = `${draft}\n${context.tweetText || ""}\n${context.pageTitle || ""}`;
  const latin = [...source.matchAll(/\b[A-Za-z][A-Za-z0-9.+#-]{1,32}\b/g)].map((item) => item[0]);
  const unique = [];
  for (const item of latin) {
    if (/^(the|and|for|with|from|this|that|http|https|www|com)$/i.test(item)) continue;
    if (!unique.includes(item)) unique.push(item);
    if (unique.length >= 8) break;
  }
  return unique;
}

export function composeXImagePrompt({ shot, series, draft, context, count, index, spec }) {
  const frame = spec || xImageSpec(count);
  const anchors = visualAnchors(draft, context);
  const parts = [
    sanitizeImagePrompt(shot),
    sanitizeImagePrompt(series) || defaultSeries(),
    TECH_AESTHETIC,
    `Image ${Number(index) + 1} of ${frame.count} for an X post. ${frame.crop} Aspect ratio ${frame.aspectRatio}.`,
    anchors.length ? `Stay faithful to these post anchors: ${anchors.join(", ")}.` : "",
    IMAGE_EXCLUSIONS,
  ].filter(Boolean);
  return clipPrompt(parts.join(" "));
}

export function clipPrompt(text, limit = X_IMAGE_PROMPT_LIMIT) {
  const value = sanitizeImagePrompt(text);
  if (value.length <= limit) return value;
  const suffix = ` ${IMAGE_EXCLUSIONS}`;
  const budget = Math.max(240, limit - suffix.length);
  return `${value.slice(0, budget).trim()}${suffix}`.slice(0, limit);
}

export function fallbackImageAlt(draft, count = 1) {
  const brief = String(draft || "科技主题配图").replace(/\s+/g, " ").slice(0, 36);
  return Number(count) > 1 ? `一组科技主题配图，对应：${brief}` : `科技主题配图，对应：${brief}`;
}

function defaultSeries() {
  return "Shared technology editorial look: quiet lab or product-workbench atmosphere, consistent lighting and color across the set.";
}

function varyShot(base, index) {
  return `${sanitizeImagePrompt(base)}. Same visual system, ${SHOT_VARIATIONS[index % SHOT_VARIATIONS.length]}.`;
}

function matchLabeledLine(text, pattern) {
  const match = String(text || "").match(pattern);
  return match ? match[1].trim() : "";
}

export const PROMPT_VERSION = "0.25.0";

const LOW_TEMP_ACTIONS = new Set(["check", "risk", "keywords", "facts", "digest", "faq", "dissent", "analyze"]);
const MID_TEMP_ACTIONS = new Set(["imagePrompt", "imageAlt", "translate"]);

export function readSavedTemperature(value, fallback = 0.7) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function temperatureForAction(action, base = 0.7) {
  const fallback = readSavedTemperature(base);
  if (LOW_TEMP_ACTIONS.has(action)) return Math.min(fallback, 0.3);
  if (MID_TEMP_ACTIONS.has(action)) return Math.min(fallback, 0.5);
  return fallback;
}

export function outlineSourceText(text, max = 1800) {
  const value = String(text || "").trim();
  if (value.length <= max) return value;
  const lines = value
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const heads = lines.filter((line) => /^(#+\s|[-*•]\s|\d+[\.、\/])/.test(line) || (line.length >= 4 && line.length <= 42)).slice(0, 28);
  return [`材料提纲（原文 ${value.length} 字，已先压缩）：`, ...heads, "", value.slice(0, 900), "…（后文已截断）"].join("\n");
}

export function promptSourceText(text, context = {}) {
  const value = String(text || "").trim();
  if (["github", "gitlab", "gitee"].includes(context.sourceKind)) return value;
  return outlineSourceText(value);
}

export function usageLabel(usage) {
  if (!usage) return "";
  const prompt = Number(usage.prompt_tokens || usage.input_tokens || 0);
  const completion = Number(usage.completion_tokens || usage.output_tokens || 0);
  const total = Number(usage.total_tokens || prompt + completion);
  if (!total) return "";
  return `tokens ${total}`;
}

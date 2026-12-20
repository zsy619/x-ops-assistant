const REPLY_LABELS = ["补充事实", "提问", "经验"];

export function parseReplyDrafts(text) {
  return splitReplyDrafts(text)
    .map((chunk, index) => {
      const parsed = extractReplyLabel(chunk);
      return {
        label: parsed.label || REPLY_LABELS[index] || `草稿 ${index + 1}`,
        text: parsed.text,
      };
    })
    .filter((draft) => draft.text);
}

export function splitReplyDrafts(text) {
  const normalized = String(text || "").trim();
  if (!normalized) return [];
  const numbered = normalized
    .split(/(?:^|\n)\s*\d+[\.\)、]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (numbered.length >= 2) return numbered;
  return normalized
    .split(/\n+/)
    .map((line) => line.replace(/^\s*\d+[\.\)、]\s*/, "").trim())
    .filter(Boolean);
}

export function extractReplyLabel(chunk) {
  let text = String(chunk || "").trim();
  const patterns = [
    /^【\s*(补充事实|提问|经验)\s*】\s*[:：\-]?\s*/,
    /^\[\s*(补充事实|提问|经验)\s*\]\s*[:：\-]?\s*/,
    /^[（(]\s*(补充事实|提问|经验)\s*[）)]\s*[:：\-]?\s*/,
    /^(补充事实|提问|经验)\s*[:：\-—]\s*/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      return { label: match[1], text: stripReplyLabels(text.slice(match[0].length)) };
    }
  }
  const firstLine = text.split("\n")[0].trim().replace(/^[【\[（(]\s*/, "").replace(/\s*[】\]）)]$/, "");
  if (REPLY_LABELS.includes(firstLine)) {
    const rest = text.includes("\n") ? text.slice(text.indexOf("\n") + 1) : "";
    return {
      label: firstLine,
      text: stripReplyLabels(rest),
    };
  }
  return { label: "", text: stripReplyLabels(text) };
}

export function stripReplyLabels(text) {
  return String(text || "")
    .replace(/【\s*(补充事实|提问|经验)\s*】/g, "")
    .replace(/\[\s*(补充事实|提问|经验)\s*\]/g, "")
    .replace(/[（(]\s*(补充事实|提问|经验)\s*[）)]/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function xWeightedLength(text) {
  const source = String(text || "");
  const urls = source.match(/https?:\/\/\S+/g) || [];
  let rest = source.replace(/https?:\/\/\S+/g, "");
  let length = urls.length * 23;
  for (const char of rest) {
    const code = char.codePointAt(0);
    length += isWideChar(code) ? 2 : 1;
  }
  return length;
}

function isWideChar(code) {
  return (
    code > 0x10ff ||
    (code >= 0x1100 && code <= 0x11ff) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60)
  );
}

const KEYWORD_STOP = new Set([
  "the", "and", "for", "with", "this", "that", "from", "have", "just",
  "一个", "我们", "你们", "他们", "这个", "那个", "因为", "所以", "如果", "还是", "没有", "可以",
  "我给", "看了", "通过", "以及", "或者",
]);

export function parseSearchKeywords(text) {
  const raw = String(text || "").trim();
  if (!raw) return [];
  const chunks = raw
    .split(/\n+|[,，;；|]/)
    .map((line) =>
      line
        .replace(/^\s*(?:[-*•]|\d+[\.\)、])\s*/, "")
        .replace(/^["'「『【\[]+|["'」』】\]]+$/g, "")
        .replace(/^(关键词|搜索词|标签)\s*[:：]\s*/, "")
        .trim()
    )
    .filter(Boolean);

  const seen = new Set();
  const keywords = [];
  for (const chunk of chunks) {
    const word = chunk.replace(/\s+/g, " ").trim();
    if (!isUsefulKeyword(word)) continue;
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    keywords.push(word);
    if (keywords.length >= 8) break;
  }
  return keywords;
}

function isUsefulKeyword(word) {
  if (word.length < 2 || word.length > 32) return false;
  if (/^\d+$/.test(word)) return false;
  if (KEYWORD_STOP.has(word.toLowerCase())) return false;
  if (/^(我|你|他|她|它|的|了|在|是|和|与|或)$/.test(word)) return false;
  if (/^(通过|我给|看了|准确)/.test(word)) return false;
  if (/(我的|你的|正在)/.test(word)) return false;
  return true;
}

export function quoteSearchTerm(term) {
  const value = String(term || "").trim().replaceAll('"', "");
  if (!value) return "";
  return /[\s:()]/.test(value) ? `"${value}"` : value;
}

export function buildSearchQuery(terms, mode = "and") {
  const parts = [];
  const seen = new Set();
  for (const term of terms || []) {
    const quoted = quoteSearchTerm(term);
    if (!quoted) continue;
    const key = quoted.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(quoted);
  }
  if (!parts.length) return "";
  return mode === "or" ? parts.join(" OR ") : parts.join(" ");
}

export { REPLY_LABELS };

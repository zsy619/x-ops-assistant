const NUMBERED_THREAD = /(?:^|\n)\s*\d+\s*[\/\.、\)]\s*/;

function numberedThreadParts(text) {
  const source = String(text || "").trim();
  if (!source || !NUMBERED_THREAD.test(source)) return [];
  const parts = source
    .split(/(?:^|\n)\s*\d+\s*[\/\.、\)]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length >= 2 ? parts : [];
}

export function threadFillPlan(text, index = 0) {
  const source = String(text || "").trim();
  const parts = numberedThreadParts(source);
  if (parts.length < 2) {
    return { parts: source ? [source] : [], index: 0, text: source, done: true, label: "" };
  }
  const nextIndex = Math.min(Math.max(0, Number(index) || 0), parts.length - 1);
  return {
    parts,
    index: nextIndex,
    text: parts[nextIndex],
    done: nextIndex >= parts.length - 1,
    label: `${nextIndex + 1}/${parts.length}`,
  };
}

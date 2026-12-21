import { splitThread } from "../lib/ops.js";

export function threadFillPlan(text, index = 0) {
  const parts = splitThread(text);
  if (parts.length < 2) {
    return { parts, index: 0, text: String(text || "").trim(), done: true, label: "" };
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

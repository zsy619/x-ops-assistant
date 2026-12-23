/**
 * 体例自检（风格评分器）。
 *
 * 目的不是「判断稿子好不好」——那需要人的判断。这里只做可机械验证的部分：
 * 每个风格在提示词里承诺的硬指标（钩子长度、分点、表情密度、字数、结尾形态），
 * 以及所有风格共有的底线（不诱导互动、不绝对化承诺）。
 *
 * 因此评分是**规则命中率**，不是内容质量分。用词、判断力这些不在这里伪造成分数。
 */

import { aiFlavorHits } from "./ai-flavor.js";
import { resolveStyle } from "./styles.js";

const EMOJI_RE = /\p{Extended_Pictographic}/gu;

const ENGAGEMENT_BAIT = ["点赞", "点个赞", "关注我", "求关注", "收藏", "扣1", "评论区扣", "转发抽奖", "双击"];
const ABSOLUTE_CLAIMS = ["最有效", "最好用", "必看", "百分百", "100%有效", "绝对有效", "保证有效", "万能"];
const EMPTY_CTA = ["你怎么看", "欢迎讨论", "大家觉得", "欢迎留言"];
const MODERN_SLANG = ["真的", "居然", "直接", "反正", "挺", "超", "绝了"];
const CLASSICAL_MARKERS = ["吾", "昔", "乃", "故", "然", "矣", "焉", "者"];
const CONCLUSION_MARKERS = ["结论", "判断", "我认为", "核心是", "一句话", "本质"];
const BOUNDARY_MARKERS = ["适用", "不成立", "边界", "例外", "反例", "不一定", "局限"];

function countEmoji(text) {
  return (String(text).match(EMOJI_RE) || []).length;
}

function lines(text) {
  return String(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function firstLine(text) {
  return lines(text)[0] || "";
}

function lastLine(text) {
  const all = lines(text);
  return all[all.length - 1] || "";
}

function stripEmoji(text) {
  return String(text).replace(EMOJI_RE, "").trim();
}

function charCount(text) {
  return [...String(text).replace(/\s/g, "")].length;
}

function hasAny(text, words) {
  const value = String(text);
  return words.some((word) => value.includes(word));
}

function startsWithEmoji(line) {
  const match = String(line).match(EMOJI_RE);
  if (!match) return false;
  return String(line).trimStart().startsWith(match[0]);
}

function maxEmojiRun(text) {
  const chars = [...String(text)];
  let run = 0;
  let max = 0;
  for (const char of chars) {
    if (/\p{Extended_Pictographic}/u.test(char)) {
      run += 1;
      max = Math.max(max, run);
    } else if (char.trim() === "") {
      // 空格不打断连排判断，但也不算进连排
      continue;
    } else {
      run = 0;
    }
  }
  return max;
}

function repeatedEmoji(text) {
  const counts = new Map();
  for (const char of String(text).match(EMOJI_RE) || []) {
    counts.set(char, (counts.get(char) || 0) + 1);
  }
  return [...counts.entries()].find(([, n]) => n > 2) || null;
}

function check(id, label, ok, detail = "") {
  return { id, label, ok: Boolean(ok), detail };
}

/** 所有风格共享的底线。 */
function commonChecks(text) {
  return [
    check("no-bait", "不诱导互动", !hasAny(text, ENGAGEMENT_BAIT), hasAny(text, ENGAGEMENT_BAIT) ? "出现点赞/关注/收藏类表述" : ""),
    check(
      "no-absolute",
      "无绝对化承诺",
      !hasAny(text, ABSOLUTE_CLAIMS),
      hasAny(text, ABSOLUTE_CLAIMS) ? "出现最有效/必看/百分百类措辞" : ""
    ),
    check(
      "no-ai-flavor",
      "无 AI 套话",
      aiFlavorHits(text).length === 0,
      aiFlavorHits(text).length ? `出现${aiFlavorHits(text).slice(0, 3).join("、")}` : ""
    ),
  ];
}

const STYLE_CHECKS = {
  "x-tech": (text) => [
    check("source", "保留来源或链接", /https?:\/\/|来源[:：]/.test(text), "没有链接也没有「来源：」"),
    check("no-empty-cta", "收尾不是空转提问", !hasAny(lastLine(text), EMPTY_CTA), "结尾是「你怎么看」这类空转提问"),
  ],

  "x-hook": (text) => [
    check(
      "hook-strong",
      "钩子不以弱开头起句",
      !/^(今天分享|最近发现|聊聊|分享一个|大家好)/.test(stripEmoji(firstLine(text))),
      "首行是「今天分享/最近发现」这类弱开头"
    ),
    check("hook-number", "钩子带具体数字", /\d/.test(lines(text).slice(0, 2).join(" ")), "前两行没有具体数字"),
    check("no-empty-cta", "收尾是具体问题", !hasAny(lastLine(text), EMPTY_CTA), "结尾是空转提问"),
    check("link-budget", "外链不超过一处", (text.match(/https?:\/\//g) || []).length <= 1, "正文里堆了多个外链"),
  ],

  weibo: (text) => {
    const length = charCount(text);
    return [
      check("length", "字数在 100–300", length >= 100 && length <= 300, `当前 ${length} 字`),
      check("topic-tag", "带 #话题# 标签", /#[^#\s]{1,20}#/.test(text), "没有 #话题# 标签"),
      check("emoji-budget", "表情不超过两个", countEmoji(text) <= 2, `当前 ${countEmoji(text)} 个表情`),
      check("no-link", "正文不带外链", !/https?:\/\//.test(text), "正文里有外链"),
    ];
  },

  xhs: (text) => {
    const length = charCount(text);
    const hook = stripEmoji(firstLine(text));
    return [
      check("hook-short", "钩子在 15 字以内", [...hook].length <= 15, `当前 ${[...hook].length} 字`),
      check("bullets", "至少 3 行分点", lines(text).filter((line) => [...line].length <= 40).length >= 3, "分点不足 3 行"),
      check("emoji-each", "每个要点带表情", countEmoji(text) >= 3, `当前 ${countEmoji(text)} 个表情`),
      check("length", "字数在 150–400", length >= 150 && length <= 400, `当前 ${length} 字`),
      check("ends-question", "结尾是一句提问", /[？?]\s*$/.test(lastLine(text)), "结尾不是提问"),
    ];
  },

  zhihu: (text) => {
    const length = charCount(text);
    return [
      check("conclusion-first", "开头先说结论", hasAny(lines(text).slice(0, 2).join(""), CONCLUSION_MARKERS), "开头没有结论信号"),
      check("paragraphs", "至少 3 段分层", lines(text).length >= 3, "分段不足 3 段"),
      check("length", "字数在 400–1200", length >= 400 && length <= 1200, `当前 ${length} 字`),
      check("no-emoji", "不使用表情", countEmoji(text) === 0, `当前 ${countEmoji(text)} 个表情`),
      check("ends-boundary", "结尾讲适用边界", hasAny(lastLine(text), BOUNDARY_MARKERS), "结尾没有边界或反例"),
    ];
  },

  emoji: (text) => {
    const all = lines(text);
    const withEmoji = all.filter((line) => startsWithEmoji(line)).length;
    const ratio = all.length ? withEmoji / all.length : 0;
    const repeated = repeatedEmoji(text);
    return [
      check("line-ratio", "多数行以表情开头", ratio >= 0.6, `命中 ${Math.round(ratio * 100)}%`),
      check("no-triple", "不出现连续三个表情", maxEmojiRun(text) <= 2, `最长连排 ${maxEmojiRun(text)} 个`),
      check("no-repeat", "同一表情不超过两次", !repeated, repeated ? `「${repeated[0]}」出现 ${repeated[1]} 次` : ""),
    ];
  },

  classical: (text) => [
    check("no-emoji", "不使用表情", countEmoji(text) === 0, `当前 ${countEmoji(text)} 个表情`),
    check("classical-tone", "含文言虚词", hasAny(text, CLASSICAL_MARKERS), "没有文言虚词，读起来仍是白话"),
    check("no-slang", "无现代口语词", !hasAny(text, MODERN_SLANG), "出现真的/居然/直接这类口语词"),
  ],
};

/**
 * @param {string} text 待检查的草稿
 * @param {string} styleId 风格 id
 * @returns {{styleId:string,label:string,score:number,passed:number,total:number,checks:Array}}
 */
export function auditDraft(text, styleId) {
  const style = resolveStyle(styleId);
  const body = String(text || "").trim();
  if (!body) {
    return { styleId: style.id, label: style.label, score: 0, passed: 0, total: 0, checks: [], empty: true };
  }

  const styleChecks = (STYLE_CHECKS[style.id] || STYLE_CHECKS["x-tech"])(body);
  const checks = [...styleChecks, ...commonChecks(body)];
  const passed = checks.filter((item) => item.ok).length;
  const score = checks.length ? Math.round((passed / checks.length) * 100) : 0;

  return { styleId: style.id, label: style.label, score, passed, total: checks.length, checks, empty: false };
}

/** 供 UI 直接渲染的一行摘要。 */
export function auditSummary(result) {
  if (!result || result.empty) return "还没有草稿可以自检。";
  const failed = result.checks.filter((item) => !item.ok);
  if (!failed.length) return `${result.label}：${result.passed}/${result.total} 项全部通过。`;
  return `${result.label}：${result.passed}/${result.total} 项通过，${failed.length} 项待改。`;
}

/**
 * 展示格式的二级目录。
 *
 * 一级是大类，二级是细目。文体风格仍由 styles.js 负责措辞；
 * 这里只决定这条草稿按哪种展示结构来写。
 */

import { DEFAULT_STYLE, STYLE_IDS } from "./styles.js";

export const DEFAULT_FORMAT_GROUP = "voice";
export const DEFAULT_FORMAT = DEFAULT_STYLE;

export const FORMAT_GROUPS = [
  {
    id: "voice",
    label: "文体风格",
    items: [
      { id: "x-tech", label: "X 科技号", hint: "少营销、保留术语、来源可核对", rule: "" },
      { id: "x-hook", label: "X 爆款钩子", hint: "具体结果、反差原因、可执行步骤", rule: "" },
      { id: "weibo", label: "微博短评", hint: "短句分行，结尾留一个可回应的点", rule: "" },
      { id: "xhs", label: "小红书笔记", hint: "口语分点，每段一个表情", rule: "" },
      { id: "zhihu", label: "知乎长文", hint: "先说结论，再分论点给依据", rule: "" },
      { id: "emoji", label: "多表情", hint: "每行开头一个表情，不堆叠", rule: "" },
      { id: "classical", label: "古典文风", hint: "浅文言、四字短句，不用表情", rule: "" },
    ],
  },
  {
    id: "opening",
    label: "开头展示",
    items: [
      { id: "open-value", label: "价值开头", hint: "首行先写读者能得到什么", rule: "第一行先写读者能得到什么，对象名放到第二句。" },
      { id: "open-pain", label: "痛点开头", hint: "首行写读者已经烦过的事", rule: "第一行写读者已经烦过的具体问题，再引出材料里的解法。" },
      { id: "open-persona", label: "人群问句", hint: "首行问适用的人卡在哪", rule: "第一行用适用人群的问题开头，第二行给出材料里的对应能力。" },
      { id: "open-paid", label: "付费对照", hint: "先点名正在付钱的做法", rule: "第一行点名材料里出现的付费或收费做法，第二行给出开源或免费替代。" },
      { id: "open-scene", label: "日常场景", hint: "先写天天看见的形态", rule: "第一行写读者天天看见的形态，第二行交出能做这件事的工具。" },
      { id: "open-doubt", label: "怀疑尺子", hint: "先写会做和做成的落差", rule: "第一行写会做和知道有没有做成之间的落差，第二行给出测量或拦截办法。" },
      { id: "open-capability", label: "能力一句", hint: "首行写能做成的一件事", rule: "第一行直接写材料里能做成的一件具体事。" },
      { id: "open-feat", label: "规模壮举", hint: "首行写可核对的规模", rule: "第一行写材料里可核对的规模或壮举，不补材料没有的数字。" },
      { id: "open-number", label: "数字开头", hint: "首行直接出现可核对的数字", rule: "第一行直接写出材料里的数字、金额、人数、比例或天数，再展开。" },
      { id: "open-list", label: "清单开头", hint: "首行承诺条数和对象", rule: "第一行写明条数和对象，后文按条展开。" },
      { id: "open-result", label: "结果开头", hint: "先写做成了什么", rule: "第一行先写材料里已经做成的结果，再补所费时间或条件。" },
      { id: "open-contrast", label: "反差开头", hint: "先写常见做法，再写有效的一步", rule: "第一行先写常见做法，第二行写出材料里真正有效的一步。" },
      { id: "open-story", label: "故事开头", hint: "先写结局或转折", rule: "第一行先写结局或转折，后文再补可核对的过程。" },
      { id: "open-launch", label: "发布开头", hint: "先写所成之物", rule: "第一行先写所成之物及其具体能力，不用空泛宣布。" },
      { id: "open-news", label: "新闻开头", hint: "先写新能力或新规则", rule: "第一行先写新出现的能力或规则，第二行写它对谁有用。" },
    ],
  },
  {
    id: "structure",
    label: "正文结构",
    items: [
      { id: "struct-list", label: "清单体", hint: "每条一行，句式并列", rule: "正文用清单体：每条一行，先写对象，再写一句缘由或用法。条目句式保持一致。" },
      { id: "struct-steps", label: "步骤体", hint: "按先后排列，一步一个动作", rule: "正文用步骤体：按先后排列，一步只写一个动作。" },
      { id: "struct-framework", label: "框架体", hint: "先立名目，再拆部件", rule: "正文用框架体：先立名目，再拆成几个部件，每个部件用短句说明。" },
      { id: "struct-story", label: "故事体", hint: "起因、转折、结果", rule: "正文用故事体：按起因、转折、结果推进，末尾只收一句可核对的收获。" },
      { id: "struct-compare", label: "对照体", hint: "旧法与新法对照", rule: "正文用对照体：把旧做法和新做法分开写，并写出可见差别。" },
      { id: "struct-levels", label: "等级体", hint: "先立级数，再逐级说明", rule: "正文用等级体：先写一共几级，再逐级说明，让读者能对号入座。" },
      { id: "struct-data", label: "数据体", hint: "先给数字，再给含义", rule: "正文用数据体：先给材料里的数字，再写这个数字说明什么。样本量和时间一并写出。" },
      { id: "struct-case", label: "案例体", hint: "先点名对象，再拆步骤", rule: "正文用案例体：先点名对象，再拆它做成此事的关键步骤。" },
      { id: "struct-notes", label: "笔记体", hint: "先写观察，再收成规则", rule: "正文用笔记体：先写观察，再收成一条可用的规则。" },
      { id: "struct-quote", label: "金句体", hint: "引用原句，只补一行判断", rule: "正文用金句体：引用材料中的原句，自己只补一行判断。原句保持原样。" },
      { id: "struct-template", label: "模板体", hint: "直接给出可照做的文本", rule: "正文用模板体：直接给出可照做的邮件、提示词、脚本或清单。模板正文保持原样。" },
      { id: "struct-resource", label: "资源体", hint: "列出工具并各补一句用途", rule: "正文用资源体：列出材料中的工具或资料，并各补一句用途。" },
      { id: "struct-mistake", label: "错误体", hint: "先列错误，再写改法", rule: "正文用错误体：先列材料中的错误，再写对应改法。" },
      { id: "struct-milestone", label: "里程碑体", hint: "先写数字和时日，再写步骤", rule: "正文用里程碑体：先写跨过的数字和所费时日，再写可复用的步骤。" },
    ],
  },
  {
    id: "media",
    label: "媒体展示",
    items: [
      { id: "media-text", label: "纯文本", hint: "只用文字完成判断或清单", rule: "这条按纯文本写，不要求配图，也不描述画面。" },
      { id: "media-proof", label: "证据图", hint: "只在截图能证明正文时使用", rule: "正文只陈述截图或数据图能证明的事实，并提示配真实截图。不要编造画面。" },
      { id: "media-gallery", label: "多图", hint: "两到四张，按步骤或对照排列", rule: "若配图，按两到四张安排：每张只承担一个步骤或一组对照。" },
      { id: "media-video", label: "短视频", hint: "只说明视频里看见的一件事", rule: "正文只说明演示里看见的一件事，不补写视频之外的结果。" },
      { id: "media-card", label: "链接卡片", hint: "完整链接单独成行", rule: "完整链接单独成行，交给平台解析。正文不描述解析出来的卡片。" },
    ],
  },
  {
    id: "scene",
    label: "场景写法",
    items: [
      { id: "scene-repo", label: "开源项目", hint: "痛点或能力开头，末行放仓库链接", rule: "按开源项目来写：首行写痛点、适用之人或具体能力；中间写做法、一个例子和少量要点；末行放完整仓库链接。" },
      { id: "scene-tool", label: "工具与方法", hint: "先写能做成什么，再写如何使用", rule: "按工具或方法来写：先写它能做成什么，再写接入何处、如何使用。" },
      { id: "scene-launch", label: "产品发布", hint: "先写所成之物，再写可见结果", rule: "按产品发布来写：先写所成之物，再写可见结果。有演示时只解释演示里看见的事实。" },
      { id: "scene-story", label: "个人经历", hint: "先写转折或结果，再写过程", rule: "按个人经历来写：先写转折或结果，再写可核对的过程。" },
      { id: "scene-research", label: "数据与研究", hint: "先写样本和发现", rule: "按数据或研究来写：先写样本和发现，再写这个发现适用于谁。" },
    ],
  },
  {
    id: "container",
    label: "发布容器",
    items: [
      { id: "box-single", label: "单条短帖", hint: "一条说完一个判断", rule: "写成一条短帖：只保留一个判断、一组对照或一条建议。" },
      { id: "box-long", label: "长帖", hint: "前几行先见结论", rule: "写成长帖：前几行先见结论，后文再展开方法、复盘或清单。" },
      { id: "box-thread", label: "线程", hint: "首条只承担钩子，后文编号", rule: "写成线程：首条只承担钩子和承诺，后续每条只讲一个点，并用 1/ 2/ 编号。末条回扣首条并保留来源。" },
      { id: "box-reply", label: "回复补充", hint: "补证据、补链接、补后续", rule: "写成回复：只补证据、链接或后续，不复读原帖。" },
      { id: "box-quote", label: "引用判断", hint: "原帖给事实，自己补一句判断", rule: "写成引用：原帖提供事实，自己只补一句落到具体对象的判断。" },
    ],
  },
];

export const FORMAT_GROUP_IDS = FORMAT_GROUPS.map((group) => group.id);

export function resolveFormatGroup(id) {
  return FORMAT_GROUPS.find((group) => group.id === id) || FORMAT_GROUPS[0];
}

export function formatItems(groupId) {
  return resolveFormatGroup(groupId).items;
}

export function findFormat(formatId) {
  for (const group of FORMAT_GROUPS) {
    const item = group.items.find((entry) => entry.id === formatId);
    if (item) return { group, item };
  }
  return null;
}

export function resolveFormatSelection(groupId, formatId, styleId) {
  const group = resolveFormatGroup(groupId);
  if (group.id === "voice") {
    const voice = group.items.find((item) => item.id === formatId) || group.items.find((item) => item.id === styleId) || group.items[0];
    return { groupId: "voice", formatId: voice.id, styleId: voice.id };
  }
  const item = group.items.find((entry) => entry.id === formatId) || group.items[0];
  return { groupId: group.id, formatId: item.id, styleId: styleId || "x-tech" };
}

export function migrateWritingSelection(saved = {}) {
  const style = STYLE_IDS.includes(saved.style) ? saved.style : DEFAULT_STYLE;
  const formatGroup = FORMAT_GROUP_IDS.includes(saved.formatGroup) ? saved.formatGroup : DEFAULT_FORMAT_GROUP;
  if (formatGroup === "voice") {
    const voice = STYLE_IDS.includes(saved.style)
      ? saved.style
      : formatItems("voice").some((item) => item.id === saved.format)
        ? saved.format
        : DEFAULT_STYLE;
    return { style: voice, formatGroup: "voice", format: voice };
  }
  const format = formatItems(formatGroup).some((item) => item.id === saved.format) ? saved.format : formatItems(formatGroup)[0].id;
  return { style, formatGroup, format };
}

export function formatSystemBlock(formatId, styleId) {
  const found = findFormat(formatId);
  if (!found || found.group.id === "voice" || !found.item.rule) return "";
  const classical = styleId === "classical" ? "当前文体是古典文风：这个格式仍要执行，但措辞用浅近文言，不用表情。" : "";
  return [
    `展示格式：${found.group.label} / ${found.item.label}。`,
    found.item.rule,
    classical,
    "展示格式决定这条草稿的结构；文体风格决定措辞、句长和表情。事实、来源、不诱导互动、去 AI 套话这几条底线不变。",
  ]
    .filter(Boolean)
    .join("");
}

export function formatUserDirective(formatId) {
  const found = findFormat(formatId);
  if (!found || found.group.id === "voice") return "";
  return `展示格式：${found.group.label} / ${found.item.label}。${found.item.rule}`;
}

export function formatHint(groupId, formatId, styleHintText) {
  const selection = resolveFormatSelection(groupId, formatId);
  if (selection.groupId === "voice") return styleHintText || "";
  const found = findFormat(selection.formatId);
  return found ? `${found.group.label} · ${found.item.label}：${found.item.hint}` : "";
}

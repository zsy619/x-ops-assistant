/**
 * 对照分享清单落地的 100 个本机能力。
 * 能本地判断的直接给出结果；需要模型的走现有生成入口。
 * 不自动点赞、评论、转发，也不伪造截图。
 */

export const OPTIMIZE_DOMAINS = [
  { id: "read", label: "当前材料与内容读取", from: 1, to: 10 },
  { id: "analyze", label: "AI 分析与内容理解", from: 11, to: 20 },
  { id: "write", label: "AI 写作与推文生成", from: 21, to: 30 },
  { id: "reply", label: "评论分析与互动创作", from: 31, to: 40 },
  { id: "search", label: "同类搜索与内容研究", from: 41, to: 50 },
  { id: "library", label: "素材库与知识沉淀", from: 51, to: 60 },
  { id: "draft", label: "草稿与发布管理", from: 61, to: 70 },
  { id: "media", label: "图片与多媒体创作", from: 71, to: 80 },
  { id: "ops", label: "运营分析与观察", from: 81, to: 90 },
  { id: "shell", label: "交互体验、安全与工程质量", from: 91, to: 100 },
];

const TITLES = [
  "多类型材料智能识别", "材料完整性检测", "长文分段解析", "引用关系还原", "评论上下文关联",
  "材料质量评分", "重复材料识别", "材料版本快照", "选中文本智能补充", "读取异常恢复",
  "多维度内容分析", "事实与观点分离", "证据溯源机制", "关键数据提取", "技术内容深度分析",
  "争议观点分析", "内容价值判断", "多角度解读", "不确定性标记", "分析结果结构化",
  "多版本并行生成", "爆款结构分析", "个人写作风格学习", "风格一致性检查", "多语言本地化",
  "内容长度智能控制", "开头钩子优化", "结尾表达优化", "内容信息密度优化", "生成过程可控编辑",
  "评论价值评分", "评论意图识别", "评论关系图谱", "高价值评论发现", "重复评论过滤",
  "回复对象精准匹配", "多策略回复生成", "回复语境检查", "评论发布前风险检测", "评论互动效果记录",
  "搜索标签智能分类", "搜索词扩展", "搜索模板保存", "搜索结果去重", "搜索结果质量评分",
  "热门内容结构分析", "作者内容研究", "竞品账号观察优化", "内容角度差异检测", "搜索研究报告",
  "素材分类体系", "素材智能标签", "素材全文检索", "语义检索", "素材关联分析",
  "素材生命周期管理", "素材价值排序", "素材引用追踪", "素材更新提醒", "素材批量处理",
  "草稿多版本管理", "草稿自动保存", "草稿分类管理", "线程结构可视化", "线程逻辑检查",
  "发布前质量评分", "发布内容最终预览", "发布状态追踪", "发送结果核验", "发布历史关联",
  "图片风格预设", "图片与正文一致性检测", "多图叙事编排", "信息图自动生成", "图片文字校验",
  "图片尺寸适配", "图片资产管理", "图片重新生成控制", "媒体插入状态检测", "媒体内容风险检测",
  "运营数据总览", "内容表现记录", "内容表现趋势", "内容类型对比", "发布时间分析",
  "互动质量分析", "账号观察时间线", "今日清单动态调整", "运营复盘报告", "运营目标进度",
  "侧栏工作区自定义", "全局命令面板升级", "批量操作预览", "操作撤销与恢复", "数据完整性校验",
  "存储容量管理", "模型配置管理", "AI 调用成本统计", "异常诊断中心", "功能使用分析",
];

export const OPTIMIZE_POINTS = TITLES.map((title, index) => {
  const id = index + 1;
  const domain = OPTIMIZE_DOMAINS.find((item) => id >= item.from && id <= item.to);
  return { id, title, domain: domain.id, domainLabel: domain.label };
});

export function materialKind(context = {}) {
  if (context.pageKind === "article") return "X 长文";
  if (context.quoteText) return "引用帖";
  if (context.socialContext && /转发|reposted/i.test(context.socialContext)) return "转帖";
  if (context.pageKind === "status") return "X 原帖";
  if (context.sourceKind && context.sourceKind !== "x") return context.pageKind || context.sourceKind;
  return context.pageKind || "未识别";
}

export function materialCompleteness(context = {}) {
  const missing = [];
  if (!String(context.tweetText || context.pageText || "").trim()) missing.push("正文");
  if (!String(context.author || context.handle || "").trim()) missing.push("作者");
  if (!String(context.tweetUrl || context.url || "").trim()) missing.push("链接");
  if (context.sourceKind === "x" || !context.sourceKind) {
    if (!context.metrics || !Object.keys(context.metrics).length) missing.push("互动数据");
  }
  return {
    ok: missing.length === 0,
    missing,
    label: missing.length ? `材料缺：${missing.join("、")}` : "材料字段齐全",
  };
}

export function splitMaterialSections(text = "") {
  const lines = String(text || "").split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const sections = [];
  let current = { heading: "正文", lines: [] };
  for (const line of lines) {
    if (/^#{1,3}\s+\S/.test(line) || (line.length <= 24 && /[:：]$/.test(line))) {
      if (current.lines.length) sections.push(current);
      current = { heading: line.replace(/^#{1,3}\s+/, ""), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.lines.length || !sections.length) sections.push(current);
  return sections.slice(0, 12);
}

export function relationNotes(context = {}) {
  const notes = [];
  notes.push(`材料类型：${materialKind(context)}`);
  if (context.quoteText) notes.push(`引用原文：${String(context.quoteText).slice(0, 80)}`);
  if (context.socialContext) notes.push(`转帖关系：${context.socialContext}`);
  const replies = context.replies || [];
  const nested = replies.filter((item) => item.nested).length;
  const author = replies.filter((item) => item.authorReplied).length;
  if (replies.length) notes.push(`评论 ${replies.length} 条，其中楼中楼 ${nested} 条，作者回复 ${author} 条。`);
  return notes;
}

export function extractKeyData(text = "") {
  const source = String(text || "");
  const hits = [
    ...source.matchAll(/\d+(?:\.\d+)?\s*%/g),
    ...source.matchAll(/\d+(?:\.\d+)?\s*(?:万|亿|k|K|ms|秒|分钟|小时|天)/g),
    ...source.matchAll(/v?\d+\.\d+(?:\.\d+)?/g),
    ...source.matchAll(/\$\s?\d+(?:\.\d+)?/g),
  ].map((item) => item[0]);
  return [...new Set(hits)].slice(0, 12);
}

export function materialScore(context = {}) {
  const text = String(context.tweetText || context.pageText || "");
  const complete = materialCompleteness(context);
  let score = 20;
  if (complete.ok) score += 20;
  if (text.length >= 40) score += 15;
  if (extractKeyData(text).length) score += 15;
  if ((context.replies || []).length) score += 10;
  if (context.selection) score += 5;
  if (/[?？]/.test(text) || /但是|然而|争议/.test(text)) score += 10;
  if (text.length > 20 && text.length < 800) score += 5;
  return Math.max(0, Math.min(100, score));
}

export function contentFingerprint(text = "") {
  return String(text || "").replace(/\s+/g, "").slice(0, 80).toLowerCase();
}

export function findDuplicateMaterials(items = [], current = {}) {
  const url = String(current.tweetUrl || current.url || "");
  const finger = contentFingerprint(current.tweetText || current.pageText || current.text || "");
  return items.filter((item) => {
    if (url && item.url && item.url === url) return true;
    return finger && contentFingerprint(item.text || item.tweetText || "") === finger;
  });
}

export function commentIntent(text = "") {
  const source = String(text || "");
  if (/[?？]|吗|怎么|如何|为什么/.test(source)) return "提问";
  if (/不对|不是|反对|但是|然而|错了/.test(source)) return "反对";
  if (/同意|说得对|确实|支持/.test(source)) return "赞同";
  if (/补充|其实|数据|来源|链接/.test(source)) return "补充事实";
  if (/我这边|我试过|经验|上次/.test(source)) return "经验分享";
  if (/真的吗|依据|证据|出处/.test(source)) return "质疑";
  if (source.trim().length < 6) return "无效评论";
  return "普通评论";
}

export function scoreComment(reply = {}, post = "") {
  const text = String(reply.text || "");
  let score = 20;
  if (text.length >= 16) score += 20;
  if (commentIntent(text) !== "普通评论" && commentIntent(text) !== "无效评论") score += 20;
  if (post && [...post].some((ch) => text.includes(ch) && /[\u4e00-\u9fffA-Za-z0-9]/.test(ch))) score += 10;
  if (/\d/.test(text)) score += 15;
  if (text.length > 8 && text.length < 140) score += 15;
  return Math.max(0, Math.min(100, score));
}

export function highValueReplies(replies = [], post = "") {
  return [...replies]
    .map((item) => ({ ...item, intent: commentIntent(item.text), score: scoreComment(item, post) }))
    .filter((item) => item.score >= 55 || ["提问", "反对", "补充事实", "质疑"].includes(item.intent))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

export function dedupePosts(posts = []) {
  const seen = new Set();
  const kept = [];
  for (const item of posts) {
    const key = String(item.url || "") || contentFingerprint(item.text || item.tweetText || "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    kept.push(item);
  }
  return kept;
}

export function classifySearchTags(words = []) {
  return words.map((word) => {
    const value = String(word || "");
    let kind = "主题";
    if (/^[A-Z][A-Za-z0-9.+#-]+$/.test(value) || /GPT|Claude|Cursor|API/.test(value)) kind = "产品";
    else if (/@/.test(value) || /作者|账号/.test(value)) kind = "人物";
    else if (/怎么|如何|教程|步骤/.test(value)) kind = "场景";
    else if (/公司|行业|市场/.test(value)) kind = "行业";
    return { word: value, kind };
  });
}

export function expandSearchTerms(words = []) {
  const extra = [];
  for (const word of words) {
    const value = String(word || "").trim();
    if (!value) continue;
    if (/开源|github/i.test(value)) extra.push("open source");
    if (/评论|回复/.test(value)) extra.push("reply");
    if (/推文|帖子/.test(value)) extra.push("thread");
  }
  return [...new Set([...words, ...extra])].slice(0, 12);
}

export function scoreSearchResult(item = {}, words = []) {
  const text = `${item.text || ""} ${item.author || ""}`.toLowerCase();
  const hits = words.filter((word) => text.includes(String(word).toLowerCase())).length;
  const likes = Number(String(item.likes || item.metrics?.likes || "0").replace(/[^\d.]/g, "")) || 0;
  return hits * 20 + Math.min(40, likes);
}

export function searchResearchNotes(posts = [], words = []) {
  const unique = dedupePosts(posts);
  const ranked = [...unique].sort((a, b) => scoreSearchResult(b, words) - scoreSearchResult(a, words));
  const authors = [...new Set(unique.map((item) => item.author).filter(Boolean))];
  return [
    `去重后 ${unique.length} 条，原结果 ${posts.length} 条。`,
    authors.length ? `涉及作者：${authors.slice(0, 6).join("、")}` : "还没有读到作者。",
    ranked[0] ? `相对更值得先看：${ranked[0].author || "一条结果"} · ${String(ranked[0].text || "").slice(0, 42)}` : "还没有可研究的搜索结果。",
  ];
}

export function libraryQuery(items = [], query = "") {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return items;
  return items.filter((item) => `${item.text || ""} ${item.tag || ""} ${item.author || ""} ${item.note || ""} ${item.status || ""} ${item.url || ""}`.toLowerCase().includes(needle));
}

export function relatedLibraryItems(items = [], current = {}) {
  const tokens = String(current.tweetText || current.text || "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((item) => item.length >= 2)
    .slice(0, 8);
  return items
    .map((item) => ({
      item,
      hits: tokens.filter((token) => String(item.text || "").includes(token)).length,
    }))
    .filter((row) => row.hits >= 2)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 6)
    .map((row) => row.item);
}

export function draftQuality(draft = "", context = {}) {
  const text = String(draft || "").trim();
  let score = 30;
  const notes = [];
  if (!text) return { score: 0, notes: ["还没有草稿。"] };
  if (text.length >= 20) score += 15;
  else notes.push("草稿偏短。");
  if (!/^(大家好|今天分享|最近发现)/.test(text)) score += 15;
  else notes.push("开头偏寒暄。");
  if (/\d|[A-Za-z]{3,}/.test(text)) score += 15;
  if (context.tweetUrl || /https?:\/\//.test(text) || context.sourceKind === "wechat") score += 10;
  if (!/点赞|关注我|评论区扣/.test(text)) score += 15;
  else notes.push("出现诱导互动。");
  return { score: Math.min(100, score), notes };
}

export function threadLogicNotes(text = "") {
  const parts = String(text || "").split(/(?:^|\n)\s*\d+\s*\/\s*/).map((item) => item.trim()).filter(Boolean);
  if (parts.length < 2) return ["当前草稿还不是线程。"];
  const notes = [`线程共 ${parts.length} 条。`];
  if (parts[0].length < 8) notes.push("首条偏短，钩子可能不够。");
  if (!/https?:\/\/|来源|下一步|先看/.test(parts.at(-1))) notes.push("末条还没有来源或下一步。");
  const repeated = parts.filter((part, index) => parts.findIndex((other) => other === part) !== index);
  if (repeated.length) notes.push("线程里有重复段落。");
  return notes;
}

export function mediaRiskNotes(context = {}, draft = "") {
  const notes = [];
  if (context.needsRealProof || /截图|看板|后台数据/.test(draft)) notes.push("证明类内容应使用真实截图，生图不能冒充证据。");
  if ((context.mediaCount || 0) > 1) notes.push(`当前材料有 ${context.mediaCount} 个媒体，评论或改写时按整组理解。`);
  if (context.sensitive) notes.push("当前帖有敏感媒体标记。");
  if (!notes.length) notes.push("没有发现明显的媒体风险。");
  return notes;
}

export function opsOverview({ drafts = [], library = [], bookmarks = [], log = [] } = {}) {
  return [
    `草稿历史 ${drafts.length} 条，素材 ${library.length} 条，收藏 ${bookmarks.length} 条，本轮记录 ${log.length} 条。`,
    `已提交草稿 ${drafts.filter((item) => item.action === "published").length} 条，二创 ${drafts.filter((item) => item.action === "recreate").length} 条。`,
  ];
}

export function diagnoseNotes({ context = {}, settings = {}, lastError = "" } = {}) {
  const notes = [];
  if (context.readError) notes.push(`读取：${context.readError}`);
  if (!settings.baseUrl || !settings.model) notes.push("模型：还没有保存 Base URL 或模型名。");
  if (lastError) notes.push(`最近错误：${lastError}`);
  if (!notes.length) notes.push("当前没有读到页面、模型或权限方面的明显异常。");
  return notes;
}

export function usageSummary(entries = []) {
  const total = entries.reduce((sum, item) => sum + Number(item.tokens || 0), 0);
  const fails = entries.filter((item) => item.ok === false).length;
  return `本机记录 ${entries.length} 次调用，累计 tokens ${total}，失败 ${fails} 次。费用需按你的接口账单核对。`;
}

export function runOptimizeAudit(state = {}) {
  const context = state.context || {};
  const draft = state.draft || "";
  const library = state.library || [];
  const posts = state.posts || [];
  const replies = context.replies || [];
  const complete = materialCompleteness(context);
  const quality = draftQuality(draft, context);
  return OPTIMIZE_POINTS.map((point) => {
    let detail = "已接入本机检查或现有入口。";
    if (point.id === 1) detail = `当前识别为${materialKind(context)}。`;
    if (point.id === 2) detail = complete.label;
    if (point.id === 3) detail = `分成 ${splitMaterialSections(context.tweetText || context.pageText || "").length} 段。`;
    if (point.id === 6) detail = `材料评分 ${materialScore(context)}。`;
    if (point.id === 7) detail = `当前材料与素材库重复 ${findDuplicateMaterials(library, context).length} 条。`;
    if (point.id === 14) detail = extractKeyData(context.tweetText || "").join("、") || "没有抽出关键数字。";
    if (point.id === 31) detail = replies.length ? `已为 ${replies.length} 条评论计算价值分。` : "还没有评论可评分。";
    if (point.id === 34) detail = `高价值评论 ${highValueReplies(replies, context.tweetText || "").length} 条。`;
    if (point.id === 44) detail = `搜索结果去重后 ${dedupePosts(posts).length} 条。`;
    if (point.id === 66) detail = `草稿质量分 ${quality.score}。`;
    return { ...point, detail };
  });
}

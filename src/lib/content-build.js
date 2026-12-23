/**
 * 推文内容构建的 50 条功能点。
 *
 * 这一层管「这条稿怎么搭」：钩子、角度、结构、证据、链接卡片、收尾。
 * 事实、来源、不诱导互动仍由提示词和发布检查守住。
 * 能用规则核对的条目进硬指标；只能靠生成约束落实的条目，自检里标成生成约束。
 */

const REPO_KINDS = new Set(["github", "gitlab", "gitee"]);

export const CONTENT_BUILD_POINTS = [
  { id: 1, group: "首行钩子", label: "价值先于仓名", rule: "第一行先写读者能得到什么，仓库名放到第二句。", hard: true },
  { id: 2, group: "首行钩子", label: "痛点钩子", rule: "可用读者已经烦过的事开头，例如规则写了很多仍被无视。", hard: false },
  { id: 3, group: "首行钩子", label: "人群问句", rule: "可用适用人群的问题开头，例如想做某件事却卡在某一步。", hard: false },
  { id: 4, group: "首行钩子", label: "付费对照", rule: "材料里有付费产品或收费场景时，可先点名再给出开源替代。", hard: false },
  { id: 5, group: "首行钩子", label: "日常场景再给工具", rule: "可先写读者天天看见的形态，再交出能做这件事的工具。", hard: false },
  { id: 6, group: "首行钩子", label: "怀疑再给尺子", rule: "可先写会做和知道有没有做成之间的落差，再给出测量或拦截工具。", hard: false },
  { id: 7, group: "首行钩子", label: "能力一句说完", rule: "首行可直接写这个项目能做成的一件具体事。", hard: false },
  { id: 8, group: "首行钩子", label: "规模壮举", rule: "材料写了可核对的规模时，可用这件壮举开头。", hard: false },
  { id: 9, group: "首行钩子", label: "数字锚点", rule: "页头有 Star、体积、耗时、条数时，只在这个数字本身构成判断时写进首行。", hard: false },
  { id: 10, group: "首行钩子", label: "禁寒暄开头", rule: "首行不写「今天分享」「最近发现」「GitHub 开源项目」。", hard: true },
  { id: 11, group: "角度与定位", label: "一条只讲一个判断", rule: "整条推文只回答它解决哪一件事。", hard: false },
  { id: 12, group: "角度与定位", label: "先定位再展开", rule: "用一两句说清它是什么、解决什么、适合谁。", hard: true },
  { id: 13, group: "角度与定位", label: "否定常见误解", rule: "材料写了它不是某类常见方案时，写清差在哪。", hard: false },
  { id: 14, group: "角度与定位", label: "工作对象说清", rule: "写明输入是代码、文档、PDF、规则文件还是人像。", hard: false },
  { id: 15, group: "角度与定位", label: "接入位置说清", rule: "写明接到哪类工具、本地命令还是浏览器。", hard: false },
  { id: 16, group: "角度与定位", label: "本地与免费单独成句", rule: "材料写了本地运行、无 API、可自托管时，单独成句。", hard: false },
  { id: 17, group: "角度与定位", label: "语言社群痛点", rule: "只属于某一语言或某一工具链的烦心事，按那个社群的原话来写。", hard: false },
  { id: 18, group: "角度与定位", label: "过程故事可另开角度", rule: "同一仓库可改写成协作过程，但正文仍只保留可核对事实。", hard: false },
  { id: 19, group: "正文结构", label: "痛点到链接的主链", rule: "开源项目推文按痛点、项目、做法、例子、链接推进。", hard: true },
  { id: 20, group: "正文结构", label: "机制用白话", rule: "写清触发时机、检查什么、拦住什么、改成什么。", hard: false },
  { id: 21, group: "正文结构", label: "一个前后对照例子", rule: "正文有命令、规则或输入输出时，只留一个最能说明差别的例子。", hard: false },
  { id: 22, group: "正文结构", label: "亮点 3 到 8 条", rule: "只留能让人决定要不要点开的能力，不把原文每节抄成清单。", hard: true },
  { id: 23, group: "正文结构", label: "清单句式并列", rule: "清单每条一行，先写对象，再写一句用法或缘由。", hard: false },
  { id: 24, group: "正文结构", label: "编号问题清单", rule: "适合写成常见病时，用 1. 2. 3. 列出读者认得的失败写法。", hard: false },
  { id: 25, group: "正文结构", label: "步骤体", rule: "安装或接入超过两步时，一步只写一个动作。", hard: false },
  { id: 26, group: "正文结构", label: "对照体", rule: "旧做法和新做法分开写，并写出可见差别。", hard: false },
  { id: 27, group: "正文结构", label: "短句分行", rule: "一句一行，方便手机扫读。", hard: true },
  { id: 28, group: "正文结构", label: "折叠前见对象", rule: "工具名、问题和判断出现在手机大约第 5 行之前。", hard: true },
  { id: 29, group: "正文结构", label: "单条说完一个判断", rule: "说不完再拆线程；线程首条只承担钩子。", hard: false },
  { id: 30, group: "正文结构", label: "线程末条回扣", rule: "最后一条收回判断，并保留完整来源链接。", hard: false },
  { id: 31, group: "证据与可信度", label: "只用页上数字", rule: "Star、耗时、体积、条数按页面原文写，没有就不补。", hard: true },
  { id: 32, group: "证据与可信度", label: "Star 是别人的信用", rule: "高 Star 可作旁证，不当成作者本人的成绩。", hard: false },
  { id: 33, group: "证据与可信度", label: "具体命令可引用", rule: "材料里的安装命令、规则句、输入输出可以原样引用。", hard: false },
  { id: 34, group: "证据与可信度", label: "限制写成老实话", rule: "材料写了不保证什么、不适用什么，用一句收住。", hard: false },
  { id: 35, group: "证据与可信度", label: "不编测试结果", rule: "页面没有的性能、下载量、准确率一律不写。", hard: true },
  { id: 36, group: "证据与可信度", label: "直接陈述项目", rule: "不写「材料称」「README 写道」「我的仓库」。", hard: true },
  { id: 37, group: "证据与可信度", label: "术语保持原样", rule: "产品名、文件名、协议名照抄，不改成外行说法。", hard: false },
  { id: 38, group: "证据与可信度", label: "去模型套话", rule: "删掉「值得注意的是」「综上所述」「希望对你有帮助」。", hard: true },
  { id: 39, group: "链接与扫读", label: "完整链接单独成行", rule: "仓库或项目链接写成完整 https 地址，不截成省略号。", hard: true },
  { id: 40, group: "链接与扫读", label: "链接交给平台解析", rule: "完整仓库链接单独成行后，由平台解析成预览卡片。", hard: true },
  { id: 41, group: "链接与扫读", label: "正文不描述卡片", rule: "不写「见图」「如下图仓库页」，也不另配一张仓库截图去抢卡片。", hard: true },
  { id: 42, group: "链接与扫读", label: "链接前可加短标签", rule: "可用「GitHub：」或「链接：」，后面必须跟完整地址。", hard: true },
  { id: 43, group: "链接与扫读", label: "话题标签克制", rule: "需要时在链接前放 2 到 4 个主题标签，不堆成标签墙。", hard: true },
  { id: 44, group: "链接与扫读", label: "表情可有可无", rule: "有的话每处一个；清单不强制每行贴表情。", hard: true },
  { id: 45, group: "收尾与禁区", label: "收尾给下一步", rule: "告诉读者先看哪一段、先跑哪条命令，或先核对哪条限制。", hard: false },
  { id: 46, group: "收尾与禁区", label: "可收藏结构", rule: "正文留下清单、步骤、对照或边界，方便读者以后照着做。", hard: true },
  { id: 47, group: "收尾与禁区", label: "不诱导互动", rule: "不写「先收藏」「点赞关注」「评论区扣 1」。", hard: true },
  { id: 48, group: "收尾与禁区", label: "不写绝对承诺", rule: "不写「必爆」「百分百」「史上最强」。", hard: true },
  { id: 49, group: "收尾与禁区", label: "只写项目核心", rule: "不写 Issue、PR、Discussion、贡献者名单、Actions 状态。", hard: true },
  { id: 50, group: "收尾与禁区", label: "多版本只换钩子", rule: "同一材料可出痛点版、能力版、对照版，事实和链接保持同一套。", hard: false },
];

export const HOOK_TYPES = [
  { id: "value", point: 1, label: "价值开头", hint: "先写读者能得到什么" },
  { id: "pain", point: 2, label: "痛点钩子", hint: "先写读者已经烦过的事" },
  { id: "persona", point: 3, label: "人群问句", hint: "先问适用的人卡在哪" },
  { id: "paid", point: 4, label: "付费对照", hint: "先点名正在付钱的做法" },
  { id: "scene", point: 5, label: "日常场景", hint: "先写天天看见的形态" },
  { id: "doubt", point: 6, label: "怀疑尺子", hint: "先写会做和做成之间的落差" },
  { id: "capability", point: 7, label: "能力一句", hint: "先写能做成的一件具体事" },
  { id: "feat", point: 8, label: "规模壮举", hint: "先写可核对的规模" },
  { id: "number", point: 9, label: "数字锚点", hint: "先写页上已经出现的数字" },
];

export function isRepoSource(context = {}) {
  return REPO_KINDS.has(context.sourceKind);
}

export function extractSourceSignals(text = "", context = {}) {
  const source = String(text || "");
  const stars = (source.match(/Star[：:]\s*([^\n]+)/i) || [])[1] || "";
  return {
    stars: stars.trim(),
    hasStars: Boolean(stars.trim()),
    hasPain: /烦|无视|失败|卡住|不想|仍然|还是会|写了很多/.test(source),
    hasPaid: /付费|订阅|收费|会员|credits?|ElevenLabs|按量/.test(source),
    hasLocal: /本地|无需 API|无 API|自托管|fully local|on-prem|offline/i.test(source),
    hasInstall: /\b(npm|pnpm|pip|cargo|brew)\b|安装|install/i.test(source),
    hasLimit: /不支持|限制|不保证|边界|注意|局限/.test(source),
    hasNumbers: /\d/.test(source),
    hasExample: /例如|比如|示例|example|npm |pnpm |AGENT\.md|README/i.test(source),
    hasAudience: /适合|面向|如果你|开发者|作者|口播|小红书/.test(source),
    repoName: String(context.handle || "").trim(),
  };
}

export function suggestHookTypes(text = "", context = {}) {
  const signals = extractSourceSignals(text, context);
  const picked = [];
  const add = (id) => {
    const item = HOOK_TYPES.find((hook) => hook.id === id);
    if (item && !picked.some((hook) => hook.id === id)) picked.push(item);
  };
  if (signals.hasPain) add("pain");
  if (signals.hasAudience) add("persona");
  if (signals.hasPaid) add("paid");
  if (signals.hasStars) add("number");
  add("capability");
  add("value");
  if (signals.hasLocal) add("feat");
  return picked.slice(0, 5);
}

export function variantHookPlan(text = "", context = {}) {
  const suggested = suggestHookTypes(text, context);
  const fallback = ["pain", "capability", "paid"].map((id) => HOOK_TYPES.find((item) => item.id === id));
  const plan = [...suggested, ...fallback].filter(Boolean);
  const unique = [];
  for (const item of plan) {
    if (!unique.some((hook) => hook.id === item.id)) unique.push(item);
    if (unique.length === 3) break;
  }
  return unique;
}

export function contentBuildPromptBlock(context = {}, settings = {}) {
  const source = context.tweetText || context.pageText || "";
  const hooks = suggestHookTypes(source, context);
  const variants = variantHookPlan(source, context);
  const repo = isRepoSource(context);
  return [
    "内容构建：按下面 50 条来写可发布草稿。",
    ...CONTENT_BUILD_POINTS.map((point) => `${point.id}. ${point.label}：${point.rule}`),
    hooks.length ? `当前材料更适合这些钩子：${hooks.map((item) => item.label).join("、")}。` : "",
    repo ? `多版本时分别用这些钩子，事实和链接保持同一套：${variants.map((item) => item.label).join("、")}。` : "",
    settings.language === "en" ? "Keep product names, commands, and URLs unchanged." : "产品名、命令和链接保持原样。",
  ]
    .filter(Boolean)
    .join("\n");
}

export function repoHookInstruction(context = {}) {
  const hooks = suggestHookTypes(context.tweetText || context.pageText || "", context);
  return [
    "任务：为当前仓库写 5 条可用的开头钩子。每行一条，格式为「类型：钩子」。",
    `类型从这些里选：${hooks.map((item) => item.label).join("、")}。材料撑不住的类型就换别的。`,
    "第一行先写价值、痛点、人群问题或具体能力，仓库名放到钩子后半或下一句。",
    "不要寒暄，不要写「今天分享」「最近发现」「GitHub 开源项目」。不要编号解释。",
  ].join("");
}

export function repoHeadlineInstruction(context = {}) {
  return `${repoHookInstruction(context)}这些句子要能直接当首句。`;
}

export function repoVariantInstruction(context = {}) {
  const plan = variantHookPlan(context.tweetText || context.pageText || "", context);
  return [
    "任务：给出 3 条可发布草稿。",
    `第 1 条用「${plan[0]?.label || "痛点钩子"}」，第 2 条用「${plan[1]?.label || "能力一句"}」，第 3 条用「${plan[2]?.label || "付费对照"}」。`,
    "三条共用同一套事实和同一条完整仓库链接。用 1. 2. 3. 编号，每条可直接复制。",
    "每条都按开源项目主链来写：钩子、定位、做法、一个例子、完整仓库链接。",
  ].join("");
}

function linesOf(text) {
  return String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function firstLine(text) {
  return linesOf(text)[0] || "";
}

function bodyLines(text) {
  return linesOf(text).filter((line) => !/^(?:GitHub|GitLab|Gitee|开源地址|项目地址|链接|Source|Project)[:：]/i.test(line) && !/^https?:\/\//i.test(line) && !/^#[\p{L}\p{N}_]+/u.test(line));
}

function highlightCount(text) {
  return bodyLines(text).filter((line) => /^([-•*]|\d+[\.、\)])\s+\S/.test(line) || /^[\p{Extended_Pictographic}]/u.test(line)).length;
}

function check(point, ok, detail = "", skipped = false) {
  return {
    id: point.id,
    group: point.group,
    label: point.label,
    hard: point.hard,
    ok: skipped ? true : Boolean(ok),
    skipped,
    detail,
  };
}

export function auditContentBuild(draft, context = {}) {
  const text = String(draft || "").trim();
  const source = String(context.tweetText || context.pageText || "");
  const signals = extractSourceSignals(source, context);
  const repo = isRepoSource(context);
  const first = firstLine(text);
  const body = bodyLines(text);
  const last = linesOf(text).at(-1) || "";
  const highlights = highlightCount(text);
  const longLines = body.filter((line) => [...line].length > 42).length;
  const emojiLines = body.filter((line) => /^\p{Extended_Pictographic}/u.test(line)).length;
  const hashtags = text.match(/#[\p{L}\p{N}_]+/gu) || [];
  const inventedStar = /star/i.test(text) && !signals.hasStars && !/star/i.test(source);
  const checks = CONTENT_BUILD_POINTS.map((point) => {
    if (!text) return check(point, false, "还没有草稿", false);
    switch (point.id) {
      case 1:
        return check(point, !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(first) && !/^(GitHub|GitLab|Gitee)\b/i.test(first), first ? "" : "没有首行");
      case 10:
        return check(point, !/^(大家好|今天分享|最近发现|说一下|来聊聊|分享一个|GitHub 开源项目)/.test(first), "首行仍是寒暄或空泛开场");
      case 12:
        return check(point, body.length >= 2, "定位句不够，读者还不知道它是什么");
      case 19:
        return check(point, body.length >= 3 && (!repo || /https?:\/\/(github|gitlab|gitee)\.com\//i.test(text)), "主链不完整，缺做法或链接");
      case 22: {
        if (!highlights) return check(point, body.length >= 3 && body.length <= 16, "正文还没有可扫读的要点");
        return check(point, highlights >= 3 && highlights <= 8, `当前要点 ${highlights} 条`);
      }
      case 27:
        return check(point, longLines <= Math.max(1, Math.floor(body.length / 3)), `有 ${longLines} 行偏长`);
      case 28:
        return check(point, /[A-Za-z0-9\u4e00-\u9fff]/.test(linesOf(text).slice(0, 5).join("")), "折叠前还看不到对象或判断");
      case 31:
        return check(point, !inventedStar, "草稿写了 Star，但页面材料里没有这个数字");
      case 35:
        return check(point, !/(下载量|准确率|提升了?\s*\d+%|快了?\s*\d+\s*倍)/.test(text) || /(下载量|准确率|提升|快了)/.test(source), "出现了材料里没有的效果数字");
      case 36:
        return check(point, !/材料称|材料显示|根据材料|README\s*写道|我的仓库|我的开源项目/.test(text), "还有转述腔或第一人称仓库");
      case 38:
        return check(point, !/值得注意的是|综上所述|总而言之|希望对你有帮助/.test(text), "还有模型套话");
      case 39:
        return check(point, !repo || (/https?:\/\/(github|gitlab|gitee)\.com\/[^/\s]+\/[^/\s]+/i.test(text) && !/(?:github|gitlab|gitee)\.com\/\S*(?:\.\.\.|…)/i.test(text)), "仓库链接不完整");
      case 40:
        return check(point, !repo || /https?:\/\/(github|gitlab|gitee)\.com\//i.test(text), "还没有可解析的仓库链接");
      case 41:
        return check(point, !/见图|如下图|仓库截图|卡片上的图|如下图仓库/.test(text), "正文在描述卡片或截图");
      case 42:
        return check(point, !repo || /^(?:GitHub|GitLab|Gitee|链接)[:：]\s*https?:\/\//i.test(last) || /https?:\/\/(github|gitlab|gitee)\.com\//i.test(last), "末行还不是带完整地址的链接行");
      case 43:
        return check(point, hashtags.length <= 4, `当前 ${hashtags.length} 个话题`);
      case 44:
        return check(point, body.length === 0 || emojiLines < body.length, "每一行都贴了表情");
      case 46:
        return check(point, highlights >= 2 || /步骤|对照|限制|边界|先看|先跑/.test(text), "还没有清单、步骤、对照或边界");
      case 47:
        return check(point, !/先收藏|点赞关注|评论区扣\s*1|求关注/.test(text), "出现了诱导互动");
      case 48:
        return check(point, !/必爆|百分百|史上最强|绝对有效|万能/.test(text), "出现了绝对承诺");
      case 49:
        return check(point, !repo || !/\bIssues?\b|合并请求|Discussion|贡献者名单|Actions 运行/.test(text) || /issue tracker/i.test(source), "写到了项目核心以外的仓库页信息");
      default:
        return check(point, true, "生成时约束", true);
    }
  });
  const hard = checks.filter((item) => item.hard);
  const passed = hard.filter((item) => item.ok).length;
  return {
    empty: !text,
    passed,
    total: hard.length,
    score: hard.length ? Math.round((passed / hard.length) * 100) : 0,
    checks,
    suggestedHooks: suggestHookTypes(source, context),
  };
}

export function contentBuildSummary(result) {
  if (!result || result.empty) return "还没有草稿可以做内容构建自检。";
  const failed = result.checks.filter((item) => item.hard && !item.ok);
  if (!failed.length) return `内容构建：硬指标 ${result.passed}/${result.total} 全部通过。`;
  return `内容构建：硬指标 ${result.passed}/${result.total} 通过，${failed.length} 项待改。`;
}

export function contentBuildNotes(draft, context = {}) {
  return auditContentBuild(draft, context)
    .checks.filter((item) => item.hard && !item.ok)
    .map((item) => `内容构建「${item.label}」未过：${item.detail || item.label}`);
}

import { aiFlavorPromptBlock } from "./ai-flavor.js";
import { contentBuildPromptBlock, isRepoSource, repoHeadlineInstruction, repoHookInstruction, repoVariantInstruction } from "./content-build.js";
import { replyInstruction, replyQualityPromptBlock } from "./reply-quality.js";
import { formatSystemBlock, formatUserDirective } from "./formats.js";
import { classifyImageIntent } from "./image-prompt.js";
import { styleAppliesTo, styleSystemBlock, styleUserDirective } from "./styles.js";
import { promptSourceText, PROMPT_VERSION } from "./generation.js";
import { stripWechatArticleUrls } from "./ops.js";
import { githubOpenSourceUrl, sourceHomeUrl } from "./source.js";

const TONE_HINT = {
  builder: "像一线做事的人在说话，具体、克制、有判断。",
  brief: "短、硬、信息密度高，少形容词。",
  explain: "把复杂事情讲清楚，保留必要背景。",
};

const DRAFT_ACTIONS = new Set(["post", "reply", "quote", "rewrite", "shorten", "thread", "recreate"]);
const VOICE_ACTIONS = new Set([...DRAFT_ACTIONS, "hook", "headlines", "variants", "brand", "translate"]);

export function buildMessages({ action, settings = {}, context, instruction }) {
  const language = settings.language === "en" ? "English" : "简体中文";
  const tone = TONE_HINT[settings.tone] || TONE_HINT.builder;
  const styledAction = styleAppliesTo(action);
  const styleBlock = styledAction ? styleSystemBlock(settings.style) : "";
  const formatBlock = styledAction ? formatSystemBlock(settings.format, settings.style) : "";
  const system = [
    `你是 X 账号运营写作助手。提示词版本 ${PROMPT_VERSION}。`,
    "默认口吻面向中文科技读者：少营销，保留术语，来源可核对。",
    "只根据给定材料写作或分析，不编造未出现的事实、数据和来源。",
    ["github", "gitlab", "gitee"].includes(context.sourceKind) && DRAFT_ACTIONS.has(action)
      ? "推文正文直接陈述项目本身，不要写「材料称」「材料显示」「根据材料」「页面显示」「原文提到」，也不要写「我的仓库」「我的开源项目」。"
      : "材料不足时明确写出不确定之处。",
    action === "reply"
      ? "每条草稿开头只用一个类型标签，格式为【补充事实】【提问】或【经验】，正文里不要再出现这些标签，也不要写前言或解释步骤。"
      : DRAFT_ACTIONS.has(action)
        ? "输出可直接粘贴的正文，不要加前言、标题标签或解释你的步骤。"
        : "按任务要求输出结构化结果，不要写无关客套。",
    action === "imagePrompt"
      ? `分镜和总调用英文写，替代文本用${language}。语气：${tone}`
      : `输出语言：${language}。语气：${tone}`,
    "不要诱导关注，不要写夸张营销词。",
    VOICE_ACTIONS.has(action) ? aiFlavorPromptBlock() : "",
    action === "reply" ? replyQualityPromptBlock({ ...context, instruction: instruction || context.instruction || "" }) : VOICE_ACTIONS.has(action) ? contentBuildPromptBlock(context, settings) : "",
    styleBlock,
    formatBlock,
    "不要自行截断正文。单条能说完就写一条；说不完就按推文线程来写，用 1/ 2/ 编号，每条单独成段。",
  ].join("");

  const user = [
    actionInstruction(action, context),
    instruction ? `用户补充要求：${instruction}` : "",
    styledAction ? styleUserDirective(settings.style) : "",
    styledAction ? formatUserDirective(settings.format) : "",
    formatContext(context),
  ]
    .filter(Boolean)
    .join("\n\n");

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

function actionInstruction(action, context = {}) {
  const source = context.sourceKind || "";
  if (source && source !== "x" && ["post", "rewrite", "recreate", "thread", "shorten"].includes(action)) {
    if (source === "github" || source === "gitlab" || source === "gitee") {
      return githubTweetInstruction(action, context);
    }
    if (source === "npm" || source === "pypi" || source === "huggingface") {
      const home = sourceHomeUrl(context.tweetUrl || context.url || "", source) || context.url || "";
      return `任务：把当前软件包或模型材料讲成可发布的 X 内容。说明它是什么、解决什么、怎么用、有什么限制。只根据给定页面材料，不编造测试结果、性能数据、下载量或未出现的功能。不要输出可提交的代码补丁。最后一行必须写成「项目地址：${home}」。不要按固定字数截断；一条说不完就改成线程。`;
    }
    if (source === "arxiv") {
      return context.pageKind === "arxiv-html"
        ? "任务：根据当前 arXiv HTML 页可见的标题、作者和正文，写一条可发布的 X 内容。不要补写页面上没有的实验数据。正文里保留论文链接。一条说不完就改成线程。"
        : "任务：根据当前论文的标题、作者和摘要，写一条可发布的 X 内容。不要假装读过摘要之外的实验细节。正文里保留论文链接。一条说不完就改成线程。";
    }
    if (source === "stackoverflow" || source === "hackernews" || source === "reddit") {
      return "任务：根据当前讨论页可见的问题和回答，写一条可发布的 X 内容。分清提问、已有回答和你的判断。不要编造未出现的结论或票数。正文里保留来源链接。一条说不完就改成线程。";
    }
    if (source === "wechat") {
      return "任务：把当前公众号文章整理成可发布的 X 内容。只使用给定正文和配图说明，不补写未出现的结论、数据或作者态度。草稿里不要写公众号原文地址或原文链接。文章里提到的项目地址、仓库地址可以保留。为了方便扫读，第一行钩子、线程每一条的开头，以及每一条清单和主要段落，都放一个贴切的表情符号，每处只用一个。不要连续堆三个以上表情。一条说不完就改成线程。";
    }
    if (source === "bilibili" || source === "youtube") {
      return "任务：根据当前视频页可见的标题、简介和字幕，写一条可发布的 X 内容。不要假装看过未提供的视频内容。正文里保留来源链接。一条说不完就改成线程。";
    }
    return "任务：把当前来源材料改写成可发布的 X 内容。保留可核实事实，换成适合 X 的切入角度，不要洗稿式同义替换。正文里保留原文链接。不要按固定字数截断；一条说不完就改成线程。";
  }
  if (source && source !== "x" && action === "analyze") {
    return "任务：分析当前来源材料。按下面小标题输出：主题、核心观点、关键事实、论据、结论、争议点、事实与观点分离、关键数据、证据缺口、可改写成 X 的角度、风险提示。每个判断尽量对应原文里的一句。来源不足就标明不确定。不要写成帖子，也不要写回原平台。";
  }
  switch (action) {
    case "post":
      return "任务：根据当前页面材料写一条可发布的 X 帖子。先给一句钩子，再给一个具体判断，必要时附来源链接。不要按固定字数截断；一条说不完就改成线程。";
    case "reply":
      return replyInstruction();
    case "quote":
      return "任务：写一条引用转发评语。先说明为什么值得转，再补一句你的判断。不要空转。";
    case "rewrite":
      return "任务：改写当前帖或给定文本。保留原意和事实，去掉空话。不要按固定字数截断；一条说不完就改成线程。";
    case "shorten":
      return "任务：把给定文本压缩成一条更短的 X 帖，保留核心事实和来源。";
    case "thread":
      return "任务：把材料扩成 5 到 7 条线程。第 1 条是钩子，最后一条给来源或下一步。每条单独成段，用 1/ 2/ 编号。";
    case "check":
      return "任务：做发布前检查。列出：是否缺来源、是否有绝对化断言、是否像重复空话、建议修改点。最后给一版修订稿。";
    case "analyze":
      return "任务：分析当前帖和相关评论。按下面小标题输出：主题、核心观点、关键事实、论据、结论、争议点、事实与观点分离、关键数据、证据缺口、可切入角度、风险提示。每个判断尽量对应原文里的一句。来源不足就标明不确定。不要写成帖子。";
    case "recreate":
      return "任务：基于当前帖做二次创作。保留可核实事实，换成新的切入角度和表达，写成一条可发布的新帖。不要洗稿式同义替换。";
    case "imagePrompt":
      return [
        "任务：为当前二创草稿写一套 X 配图方案。先判断这条帖的主张，再选匹配的图类型，不要按热点模板乱配。",
        "只输出下面格式，不要前言、解释或 Markdown：",
        "类型：从 before / after、pipeline diagram、system map、one-page cheat sheet、old way vs new way、physical artifact 里选一个",
        "总调：一句英文，统一这组图的光线、色板和故事现场",
        "第1张：一到三句英文画面描述，只写事实主体、场景、构图和光线",
        "第2张：……按实际张数继续写到最后一张",
        "替代文本：一句中文，说明画面里实际有什么，以及它对应哪件事实",
        "要求：",
        "1. 图必须服务主张。证明结果用前后对照，讲方法用流程图或系统图，做清单用一页结构图，做比较用左右对照，讲物件或现场用实物主体。不要默认画成无关静物摄影。",
        "2. 先把二创草稿和当前材料拆成两层：事实层是谁、什么物件、什么现场、发生了什么；修辞层是比喻、玩笑、口号和情绪词。画面只画事实层。",
        "3. 不要把成语和口头禅画成实物。开香槟、吃瓜、打脸、翻车、画饼这类说法，只能理解成态度，不能画成香槟、人群围观或动手。",
        "4. 画面主体必须来自这条材料的事实。材料谈薪酬、股权、团队、产品、论文、仓库、争议或现场时，就画对应的物件、空间、流程或动作痕迹。如果材料里有配图说明，优先按配图说明画。不要默认改成笔记本、手机、芯片、服务器、电梯、金属门或空实验室。",
        "5. 只有当前材料本身在谈芯片、模型训练、硬件或实验室时，才把这些东西当主体。科技感只体现在结构是否清楚，不靠霓虹和代码雨。",
        "6. 一张图只讲一个判断。大形状、高对比、主体居中，缩到手机时间线宽度时 1 秒内能看懂。",
        "7. 单图按 1600×900、16:9 构图，这是落在 X 单图完整展示区间 2:1 到 3:4 内的稳妥规格。主体放在画面中心 80%，边缘不放关键信息。默认优先单图。",
        "8. 2 到 4 张按 1:1 横滑轮播构图，不要再按旧的宫格来想。每张主体居中，左右留边。多张图按步骤、前后或对照推进，不要四张几乎一样。",
        "9. 如果当前材料来自 X 文章、公众号、知乎、掘金或其他长文，配图仍要能作为帖子图片发出去，所以继续用上面的帖子规格。构图按文章封面的纪律来：宽画面、主体居中、画面上不写标题。不要生成 5:2 超宽图，那种比例发到普通帖会被裁切。",
        "10. 画面里不要出现可读文字、字母、数字、logo、水印或二维码。流程图、对照图可以有色块和箭头，但不能写标签、分数或假数据。",
        "11. 不要生成假的数据看板、终端输出、聊天记录、X 帖截图、排行榜或带数字的图表。这些必须是真实截图，生图不能冒充证据。不要编造原帖没有的产品界面、论文标题和数据。",
        "12. 不要画真实人物的脸。不要默认使用赛博朋克霓虹、发光大脑、机器人握手、代码雨，除非帖子本身就在谈这些。",
        "13. 不要复述整篇帖子，不要写提示词标题以外的说明。",
      ].join("\n");
    case "imageAlt":
      return "任务：为即将配上的图片写一句中文替代文本。只输出这一句，说明画面里有什么，并点出它和当前材料的关系。不要营销语气，不要写提示词。";
    case "translate":
      return "任务：把给定草稿或当前帖翻译成目标语言。只输出译文，保留专有名词、链接、清单结构和最后一行来源地址。";
    case "hook":
      return isRepoSource(context)
        ? repoHookInstruction(context)
        : "任务：为当前材料写 5 条可用的开头钩子。每行一条，不要编号解释。";
    case "headlines":
      return isRepoSource(context)
        ? repoHeadlineInstruction(context)
        : "任务：给出 5 条可直接当首句的备选。每行一条，不要解释。";
    case "digest":
      return "任务：摘要当前帖和评论区。按：共识、分歧、待核实、可回复点 输出。";
    case "faq":
      return "任务：从评论区提取读者真正在问的问题，并各给一句可回复要点。";
    case "dissent":
      return "任务：找出评论区的反对意见和保留意见，说明它们卡在哪。";
    case "facts":
      return "任务：列出评论区补充的事实、数据和来源。没有就明确说没有。";
    case "risk":
      return "任务：做发布风险扫描。检查绝对化断言、缺来源、人身攻击、重复空话、敏感承诺。最后给修改建议。";
    case "variants":
      return isRepoSource(context)
        ? repoVariantInstruction(context)
        : "任务：给出 3 条不同角度的可发布草稿。用 1. 2. 3. 编号，每条可直接复制。";
    case "brand":
      return "任务：按用户补充的品牌口吻重写当前草稿或当前帖。保留事实，只改表达。";
    case "keywords":
      return [
        "任务：根据当前材料、当前帖和评论，动态生成 6 到 8 个适合在 X 搜索同类帖的关键词或短语。外部材料也按它的主题词来搜，不要搜平台名本身。",
        "要求：",
        "1. 输出完整可搜索的主题词、专有名词、产品名、事件名或 2 到 8 个字的短语，不要输出半句话或句子碎片。",
        "2. 优先保留原文中的专有名词，例如模型名、产品名、人名、机构名。",
        "3. 覆盖核心主题、关键对象、争议点和可延伸话题，便于找到同类讨论。",
        "4. 不要输出孤立数字、语气词、代词、连接词，也不要输出“我给”“看了一段”“通过观察”这类切片。",
        "5. 每行只写一个词或短语，不要编号，不要解释，不要加引号。",
      ].join("\n");
    default:
      return "任务：根据材料给出可用的 X 运营草稿。";
  }
}

function githubTweetInstruction(action, context = {}) {
  const repoUrl = githubRepoUrlFromContext(context);
  const hostLabel = repoHostLabel(context.sourceKind, context.language);
  const footer = repoUrl ? `${hostLabel}：${repoUrl}` : `${hostLabel}：加上当前仓库的完整链接`;
  const common = [
    "写成可直接发布的 X 推文，学开源项目博主的写法，不要写成 README 摘要、公众号长文或项目说明书。",
    "第一行只写一句钩子，优先写读者认得的痛点、适用人群的问题，或一个具体能力。不要寒暄，不要写「今天分享」「最近发现」「GitHub 开源项目」。",
    "接着点名项目，用一两句说清它是什么、解决什么。页头如果写了 Star、Fork 或简介，只能按原文使用；Star 本身能构成判断时可以写进钩子，没有就不要编。",
    "推文中间汇总这个项目的相关观点：它解决什么问题、怎么工作、适合谁、关键能力和边界。用自己的话归纳，不要逐条复述 README，也不要写成资料摘抄。",
    "再讲清做法：它怎么工作、接到哪里、和常见做法差在哪。正文里有具体命令、规则或前后对比时，用一个例子讲清楚。",
    "亮点只挑 3 到 8 条真正能让人决定要不要点开的内容。可以是短清单、短段或编号问题，不要把 README 每一节都抄成清单，也不要为了凑数删掉关键限制。",
    "只写开源项目本身的核心内容：它是什么、解决什么、怎么用、有什么边界。不要写 Issue、PR、Discussion、提交记录、贡献者名单、Projects、Actions 运行状态，也不要写仓库页面上的社交数据和无关导航。",
    "正文直接陈述项目，不要写「材料称」「材料显示」「根据材料」「页面显示」「原文提到」「README 写道」。也不要写「我的仓库」「我的开源项目」「本人仓库」。用项目名或「这个项目」来指称。",
    "正文里有限制、边界或「不保证什么」时，用一句老实话收住。不要写「先收藏」「点赞关注」「评论区扣 1」。",
    `仓库链接单独成行，写成「${footer}」。必须使用完整 https 地址，不要截成 github.com/owner/...，也不要只写仓库名。X 会自动把这个链接解析成仓库卡片，卡片上的图就是仓库预览，正文里不要描述这张卡片，也不要让读者去找截图。`,
    "需要时可以在链接前加 2 到 4 个主题标签。表情可有可无，有的话每处一个，不要每行都贴。",
    "只根据给定仓库正文写作，不编造测试结果、性能数据、Star、下载量或未出现的功能。不要输出可提交的代码补丁，不要用 Markdown 标题或代码块。",
    "短句、分行、信息密度高。不要按固定字数截断；一条说不完就改成线程，最后一条仍要保留完整仓库链接。",
    "仓库推文的结构优先于通用风格里的收尾提问；只使用材料事实、不编造、不诱导互动这三条底线不变。当前下拉选中的风格只改钩子、分段和表情，不改上面这些仓库推文要求。",
  ];
  if (action === "shorten") {
    return `任务：把当前仓库材料改写成更短的 X 推文。可以缩短措辞，但要保住钩子、做法、一个关键例子和完整仓库链接。${common.join("")}`;
  }
  if (action === "thread") {
    return `任务：把当前仓库材料写成适合 X 的线程。第 1 条是钩子，后面讲做法和亮点，最后一条收束并保留完整仓库链接。${common.join("")}`;
  }
  return `任务：基于当前仓库材料做二次创作，写成可发布的 X 推文。按痛点或能力切入，讲清做法，只保留能让人决定点开的亮点。${common.join("")}`;
}

function repoHostLabel(kind = "github", language = "zh") {
  if (kind === "gitlab") return "GitLab";
  if (kind === "gitee") return "Gitee";
  return language === "en" ? "GitHub" : "GitHub";
}

function repoSourceLabel(context = {}) {
  if (["github", "gitlab", "gitee"].includes(context.sourceKind)) return "仓库正文";
  if (context.sourceKind && context.sourceKind !== "x") return "当前材料正文";
  return "当前帖正文";
}

function githubRepoUrlFromContext(context = {}) {
  const raw = String(context.tweetUrl || context.url || "").trim();
  return sourceHomeUrl(raw, context.sourceKind || "github") || githubOpenSourceUrl(raw) || raw;
}

function formatContext(context = {}) {
  const wechat = context.sourceKind === "wechat";
  const tweetText = wechat ? stripWechatArticleUrls(context.tweetText) : context.tweetText;
  const pageText = wechat ? stripWechatArticleUrls(context.pageText) : context.pageText;
  const selection = wechat ? stripWechatArticleUrls(context.selection) : context.selection;
  const replies = Array.isArray(context.replies)
    ? context.replies
        .slice(0, 12)
        .map((item, index) => `${index + 1}. ${item.author || item.handle || "评论"}：${item.text}`)
        .join("\n")
    : "";
  const lines = [
    context.sourceKind ? `材料来源：${context.sourceKind}` : "",
    context.url && !wechat ? `页面 URL：${context.url}` : "",
    context.author ? `作者：${context.author}` : "",
    tweetText ? `${repoSourceLabel(context)}：\n${promptSourceText(tweetText, context)}` : "",
    replies ? `相关评论：\n${replies}` : "",
    selection && selection !== tweetText ? `用户选中文本：\n${selection}` : "",
    context.pageKind ? `页面类型：${context.pageKind}` : "",
    context.pageTitle ? `页面标题：${context.pageTitle}` : "",
    pageText && pageText !== tweetText && !String(tweetText || "").includes(pageText)
      ? `页面摘录：\n${pageText}`
      : "",
    context.query ? `当前搜索词：${context.query}` : "",
    context.imageCount ? `配图张数：${context.imageCount}` : "",
    context.imageSpec ? `X 配图规格：${context.imageSpec}` : "",
    context.imageCount
      ? `推荐配图类型：${classifyImageIntent(context.selection || context.tweetText || "", context).label}`
      : "",
  ].filter(Boolean);

  return lines.length ? `当前上下文：\n${lines.join("\n\n")}` : "当前上下文：无。请根据用户补充要求写作。";
}

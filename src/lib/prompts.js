const TONE_HINT = {
  builder: "像一线做事的人在说话，具体、克制、有判断。",
  brief: "短、硬、信息密度高，少形容词。",
  explain: "把复杂事情讲清楚，保留必要背景。",
};

const DRAFT_ACTIONS = new Set(["post", "reply", "quote", "rewrite", "shorten", "thread", "recreate"]);

export function buildMessages({ action, settings, context, instruction }) {
  const language = settings.language === "en" ? "English" : "简体中文";
  const tone = TONE_HINT[settings.tone] || TONE_HINT.builder;
  const system = [
    "你是 X 账号运营写作助手。",
    "只根据给定材料写作或分析，不编造未出现的事实、数据和来源。",
    "材料不足时明确写出不确定之处。",
    action === "reply"
      ? "每条草稿开头只用一个类型标签，格式为【补充事实】【提问】或【经验】，正文里不要再出现这些标签，也不要写前言或解释步骤。"
      : DRAFT_ACTIONS.has(action)
        ? "输出可直接粘贴的正文，不要加前言、标题标签或解释你的步骤。"
        : "按任务要求输出结构化结果，不要写无关客套。",
    `输出语言：${language}。语气：${tone}`,
    "不要诱导关注，不要写夸张营销词。",
    "不要自行截断正文。单条能说完就写一条；说不完就按推文线程来写，用 1/ 2/ 编号，每条单独成段。",
  ].join("");

  const user = [
    actionInstruction(action),
    instruction ? `用户补充要求：${instruction}` : "",
    formatContext(context),
  ]
    .filter(Boolean)
    .join("\n\n");

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

function actionInstruction(action) {
  switch (action) {
    case "post":
      return "任务：根据当前页面材料写一条可发布的 X 帖子。先给一句钩子，再给一个具体判断，必要时附来源链接。不要按固定字数截断；一条说不完就改成线程。";
    case "reply":
      return "任务：针对当前帖和已有评论写 3 条回复草稿。每条单独成段，用 1. 2. 3. 编号。每条开头必须且只能使用一个标签：【补充事实】【提问】【经验】。标签后直接写可发送的评论正文，正文中不要再写标签。每条都要有独立信息增量。不要复读原帖，也不要重复已有评论。";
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
      return "任务：分析当前帖和相关评论。按下面小标题输出：核心观点、证据与缺口、评论区情绪、可切入角度、风险提示。不要写成帖子。";
    case "recreate":
      return "任务：基于当前帖做二次创作。保留可核实事实，换成新的切入角度和表达，写成一条可发布的新帖。不要洗稿式同义替换。";
    case "imagePrompt":
      return "任务：根据当前二创草稿写一条配图提示词。只输出提示词本身，写清画面主体、构图和风格。这组图会生成多张，画面要适合作为同一条帖的配图。不要在画面里生成文字、水印或二维码，不要复述整篇帖子。";
    case "imageAlt":
      return "任务：为即将配上的图片写一句中文替代文本。只输出这一句，说明画面里有什么，不要营销语气。";
    case "translate":
      return "任务：把给定草稿或当前帖翻译成目标语言。只输出译文，保留专有名词和链接。";
    case "hook":
      return "任务：为当前材料写 5 条可用的开头钩子。每行一条，不要编号解释。";
    case "headlines":
      return "任务：给出 5 条可直接当首句的备选。每行一条，不要解释。";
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
      return "任务：给出 3 条不同角度的可发布草稿。用 1. 2. 3. 编号，每条可直接复制。";
    case "brand":
      return "任务：按用户补充的品牌口吻重写当前草稿或当前帖。保留事实，只改表达。";
    case "keywords":
      return [
        "任务：根据当前帖和评论，动态生成 6 到 8 个适合在 X 搜索同类帖的关键词或短语。",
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

function formatContext(context = {}) {
  const replies = Array.isArray(context.replies)
    ? context.replies
        .slice(0, 12)
        .map((item, index) => `${index + 1}. ${item.author || item.handle || "评论"}：${item.text}`)
        .join("\n")
    : "";
  const lines = [
    context.url ? `页面 URL：${context.url}` : "",
    context.author ? `作者：${context.author}` : "",
    context.tweetText ? `当前帖正文：\n${context.tweetText}` : "",
    replies ? `相关评论：\n${replies}` : "",
    context.selection ? `用户选中文本：\n${context.selection}` : "",
    context.pageTitle ? `页面标题：${context.pageTitle}` : "",
    context.pageText ? `页面摘录：\n${context.pageText}` : "",
    context.query ? `当前搜索词：${context.query}` : "",
  ].filter(Boolean);

  return lines.length ? `当前上下文：\n${lines.join("\n\n")}` : "当前上下文：无。请根据用户补充要求写作。";
}

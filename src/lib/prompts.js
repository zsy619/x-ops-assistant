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
    action === "imagePrompt"
      ? `分镜和总调用英文写，替代文本用${language}。语气：${tone}`
      : `输出语言：${language}。语气：${tone}`,
    "不要诱导关注，不要写夸张营销词。",
    "不要自行截断正文。单条能说完就写一条；说不完就按推文线程来写，用 1/ 2/ 编号，每条单独成段。",
  ].join("");

  const user = [
    actionInstruction(action, context),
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

function actionInstruction(action, context = {}) {
  const source = context.sourceKind || "";
  if (source && source !== "x" && ["post", "rewrite", "recreate", "thread", "shorten"].includes(action)) {
    if (source === "github" || source === "gitlab" || source === "gitee") {
      return "任务：把当前代码托管材料讲成可发布的 X 内容。说明它是什么、解决什么、怎么用、有什么限制。只根据给定 README、文件、Issue 或合并请求，不编造测试结果、性能数据或未出现的功能。不要输出可提交的代码补丁。正文里保留来源链接。不要按固定字数截断；一条说不完就改成线程。";
    }
    if (source === "bilibili" || source === "youtube") {
      return "任务：根据当前视频页可见的标题、简介和字幕，写一条可发布的 X 内容。不要假装看过未提供的视频内容。正文里保留来源链接。一条说不完就改成线程。";
    }
    return "任务：把当前来源材料改写成可发布的 X 内容。保留可核实事实，换成适合 X 的切入角度，不要洗稿式同义替换。正文里保留原文链接。不要按固定字数截断；一条说不完就改成线程。";
  }
  if (source && source !== "x" && action === "analyze") {
    return "任务：分析当前来源材料。按下面小标题输出：核心内容、可核对事实、证据缺口、可改写成 X 的角度、风险提示。不要写成帖子，也不要写回原平台。";
  }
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
      return [
        "任务：为当前二创草稿写一套 X 配图方案。先分清事实和修辞，再按 X 的展示规格写可拍摄画面。",
        "只输出下面格式，不要前言、解释或 Markdown：",
        "总调：一句英文，统一这组图的光线、色板和故事现场",
        "第1张：一到三句英文画面描述，只写事实主体、场景、构图和光线",
        "第2张：……按实际张数继续写到最后一张",
        "替代文本：一句中文，说明画面里实际有什么，以及它对应哪件事实",
        "要求：",
        "1. 先把二创草稿和原帖拆成两层：事实层是谁、什么物件、什么现场、发生了什么；修辞层是比喻、玩笑、口号和情绪词。画面只画事实层。",
        "2. 不要把成语和口头禅画成实物。开香槟、吃瓜、打脸、翻车、画饼这类说法，只能理解成态度，不能画成香槟、人群围观或动手。",
        "3. 画面主体必须来自这条帖的事实。帖子谈薪酬、股权、团队、产品、争议或现场时，就画对应的物件、空间和动作痕迹。不要默认改成笔记本、手机、芯片、服务器、电梯、金属门或空实验室。",
        "4. 只有帖子本身在谈芯片、模型训练、硬件或实验室时，才把这些东西当主体。科技感只体现在摄影风格、材质和光线。",
        "5. 美感按编辑摄影来写：单一主体、明确焦点、真实材质、克制配色、专业布光。缩到手机时间线宽度时，主体轮廓仍要能认出来。",
        "6. 单图按 1600×900、16:9 构图，这是落在 X 单图完整展示区间 2:1 到 3:4 内的稳妥规格。主体放在画面中心 80%，边缘不放关键信息。",
        "7. 2 到 4 张按 1:1 横滑轮播构图，不要再按旧的宫格来想。每张主体居中，左右留边，因为轮播里单张宽度可能被限制，后面的图只会露出一部分。",
        "8. 如果当前材料来自 X 文章，配图仍要能作为帖子图片发出去，所以继续用上面的帖子规格。构图按文章封面的纪律来：宽画面、主体居中、画面上不写标题。不要生成 5:2 超宽图，那种比例发到普通帖会被裁切。",
        "9. 多张图共用同一事实现场，但分别表现起因、关键物件、现场余波或对照。不要四张几乎一样，也不要四张都换成无关科技静物。",
        "10. 画面里不要出现文字、字母、数字、logo、水印、二维码、可读界面或带标注的图表。不要编造原帖没有的产品界面、论文标题和数据。",
        "11. 不要画真实人物的脸。不要默认使用赛博朋克霓虹、发光大脑、机器人握手、代码雨，除非帖子本身就在谈这些。",
        "12. 不要复述整篇帖子，不要写提示词标题以外的说明。",
      ].join("\n");
    case "imageAlt":
      return "任务：为即将配上的图片写一句中文替代文本。只输出这一句，说明画面里有什么，并点出它和当前帖的关系。不要营销语气，不要写提示词。";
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
    context.sourceKind ? `材料来源：${context.sourceKind}` : "",
    context.url ? `页面 URL：${context.url}` : "",
    context.author ? `作者：${context.author}` : "",
    context.tweetText ? `${context.sourceKind && context.sourceKind !== "x" ? "当前材料正文" : "当前帖正文"}：\n${context.tweetText}` : "",
    replies ? `相关评论：\n${replies}` : "",
    context.selection ? `用户选中文本：\n${context.selection}` : "",
    context.pageKind ? `页面类型：${context.pageKind}` : "",
    context.pageTitle ? `页面标题：${context.pageTitle}` : "",
    context.pageText ? `页面摘录：\n${context.pageText}` : "",
    context.query ? `当前搜索词：${context.query}` : "",
    context.imageCount ? `配图张数：${context.imageCount}` : "",
    context.imageSpec ? `X 配图规格：${context.imageSpec}` : "",
  ].filter(Boolean);

  return lines.length ? `当前上下文：\n${lines.join("\n\n")}` : "当前上下文：无。请根据用户补充要求写作。";
}

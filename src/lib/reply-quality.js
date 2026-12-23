/**
 * 合格评论的多维度规则。
 *
 * 评论和主帖不是同一套写法。主帖要钩子和结构；评论要对准这一条帖，
 * 补上原帖没有的信息，并让对方愿意回一句。
 */

export const REPLY_DIMENSIONS = [
  { id: "aim", label: "对准原帖" },
  { id: "delta", label: "信息增量" },
  { id: "talk", label: "对话潜力" },
  { id: "stance", label: "立场与分寸" },
  { id: "thread", label: "评论区意识" },
  { id: "voice", label: "篇幅与语气" },
  { id: "fit", label: "场景匹配" },
];

export const REPLY_QUALITY_POINTS = [
  { id: 1, dimension: "aim", label: "点名具体对象", rule: "回复里要点到原帖中的一个具体对象、数字、步骤或判断。", hard: true },
  { id: 2, dimension: "aim", label: "不能套到别的帖", rule: "这条评论只能用在当前帖下面，不能原样贴到一百条无关帖。", hard: false },
  { id: 3, dimension: "aim", label: "不复读原帖", rule: "不要把原帖换几个词再说一遍。", hard: true },
  { id: 4, dimension: "delta", label: "补上原帖没有的信息", rule: "至少补一个原帖没有的事实、条件、步骤、例子或分叉。", hard: true },
  { id: 5, dimension: "delta", label: "同意要附理由", rule: "如果同意，必须写出为什么同意，不能只写「说得对」。", hard: true },
  { id: 6, dimension: "delta", label: "补缺失条件", rule: "原帖判断依赖某个前提时，写清何时成立、何时不成立。", hard: false },
  { id: 7, dimension: "delta", label: "给一个短例子", rule: "能用一个带场景的短例子时，只给一个，并写清结果。", hard: false },
  { id: 8, dimension: "delta", label: "指出被跳过的一步", rule: "原帖给了做法时，可补上别人容易跳过的那一步。", hard: false },
  { id: 9, dimension: "talk", label: "只问一个分叉", rule: "提问时只问一个作者一句话能答的分叉。", hard: true },
  { id: 10, dimension: "talk", label: "不问空泛感想", rule: "不问「怎么看」「有何感想」「你觉得呢」。", hard: true },
  { id: 11, dimension: "talk", label: "问原帖没覆盖的维度", rule: "问题要落在原帖没写到的条件、范围或后续结果上。", hard: false },
  { id: 12, dimension: "stance", label: "反对对准主张", rule: "不同意时对准那一句主张，不对准作者本人。", hard: true },
  { id: 13, dimension: "stance", label: "反对要给替代解释", rule: "反对时补一句替代解释或反例，不停在否定。", hard: false },
  { id: 14, dimension: "stance", label: "不嘲讽不攻击", rule: "不嘲讽、不扣帽子、不把讨论写成站队。", hard: true },
  { id: 15, dimension: "thread", label: "不重复已有评论", rule: "先看已有评论，别人已经说过的事实和问题不要再写一遍。", hard: true },
  { id: 16, dimension: "thread", label: "接住对方原话", rule: "如果是回某一条评论，先接住对方原话里的具体点。", hard: false },
  { id: 17, dimension: "thread", label: "不追问已答过的点", rule: "作者已经答过的问题，不再换个说法重问。", hard: false },
  { id: 18, dimension: "voice", label: "短到对方愿意回", rule: "一条评论只做一件事，短到对方愿意回一句。", hard: true },
  { id: 19, dimension: "voice", label: "不以客套开头", rule: "不以「说得对」「学到了」「感谢分享」「好帖」开头。", hard: true },
  { id: 20, dimension: "voice", label: "不诱导互动", rule: "不写关注、点赞、互粉、评论区扣 1。", hard: true },
  { id: 21, dimension: "voice", label: "不编造经历和数据", rule: "没有材料支撑的亲身经历、数字和结果一律不写。", hard: true },
  { id: 22, dimension: "voice", label: "去掉模型套话", rule: "不写「值得注意的是」「综上所述」「希望对你有帮助」。", hard: true },
  { id: 23, dimension: "fit", label: "大号帖少用空问", rule: "面对已经很多评论的帖，优先给具体例子、条件或反例，少用空泛提问。", hard: false },
  { id: 24, dimension: "fit", label: "自己帖下先回提问", rule: "回自己帖下的评论时，优先回答提问和补充事实。", hard: false },
  { id: 25, dimension: "fit", label: "敏感帖先判断该不该回", rule: "原帖有敏感或误导标记时，先判断适不适合公开讨论。", hard: false },
];

const EMPTY_OPENERS = /^(说得对|说得好|学到了|感谢分享|好帖|支持|同意|厉害|不错|赞|mark|收藏了|已阅)[！!。.\s]*/i;
const EMPTY_QUESTIONS = /怎么看|有何感想|你觉得呢|大家怎么看|如何看待/;
const ATTACK_WORDS = /傻逼|白痴|脑残|滚|垃圾作者|你懂什么/;
const BAIT_WORDS = /关注我|互粉|点赞|评论区扣\s*1|求关注/;
const FLAVOR_WORDS = /值得注意的是|综上所述|总而言之|希望对你有帮助/;

export function replyQualityPromptBlock(context = {}) {
  const replyCount = Number(context.replyCount || (context.replies || []).length || 0);
  const target = String(context.instruction || "").includes("针对这条评论")
    ? "当前是在回某一条评论，先接住对方原话。"
    : "当前是在回原帖。";
  return [
    "合格评论：按下面维度来写，不要写成第二条主帖。",
    ...REPLY_QUALITY_POINTS.map((point) => `${point.id}. ${point.label}：${point.rule}`),
    target,
    replyCount >= 20 ? "这条帖评论已经不少，提问要更具体，优先补例子、条件或反例。" : "",
    context.sensitive || context.misleading ? "原帖有敏感或误导标记，评论前先判断适不适合公开讨论。" : "",
    "三条草稿分别承担一件事：【补充事实】补条件、例子或被跳过的一步；【提问】只问一个具体分叉；【经验】给一个可核对的做法或边界。",
  ]
    .filter(Boolean)
    .join("\n");
}

export function replyInstruction() {
  return [
    "任务：针对当前帖和已有评论写 3 条回复草稿。每条单独成段，用 1. 2. 3. 编号。",
    "每条开头必须且只能使用一个标签：【补充事实】【提问】【经验】。标签后直接写可发送的评论正文，正文中不要再写标签。",
    "【补充事实】补一个原帖没有的条件、例子、步骤或可核对事实。",
    "【提问】只问一个原帖没覆盖、作者一句话能答的分叉，不问「怎么看」。",
    "【经验】给一个具体做法或适用边界，不编造没出现过的亲身经历。",
    "每条都要点到原帖里的具体对象，并有独立信息增量。不要复读原帖，也不要重复已有评论。",
    "不要以「说得对」「感谢分享」开头，不要人身攻击，不要诱导互动。",
  ].join("");
}

function tokens(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2);
}

function overlap(a, b) {
  const left = new Set(tokens(a));
  const right = tokens(b);
  if (!left.size || !right.length) return 0;
  return right.filter((item) => left.has(item)).length / right.length;
}

function mentionsSource(draft, source) {
  const sourceTokens = [...new Set(tokens(source))].filter((item) => item.length >= 2).slice(0, 24);
  if (!sourceTokens.length) return String(draft || "").trim().length >= 8;
  return sourceTokens.some((item) => String(draft || "").toLowerCase().includes(item));
}

function check(point, ok, detail = "", skipped = false) {
  return {
    id: point.id,
    dimension: point.dimension,
    label: point.label,
    hard: point.hard,
    ok: skipped ? true : Boolean(ok),
    skipped,
    detail,
  };
}

export function auditReplyQuality(draft, context = {}) {
  const text = String(draft || "").trim();
  const post = String(context.tweetText || context.pageText || "");
  const replies = Array.isArray(context.replies) ? context.replies : [];
  const replyBlob = replies.map((item) => item.text || "").join("\n");
  if (!text) {
    return { empty: true, passed: 0, total: 0, score: 0, checks: [] };
  }
  const checks = REPLY_QUALITY_POINTS.map((point) => {
    switch (point.id) {
      case 1:
        return check(point, mentionsSource(text, post) || mentionsSource(text, replyBlob), "还没点到原帖或评论里的具体对象");
      case 3:
        return check(point, overlap(post, text) < 0.72, "和原帖太像，发出去会像复读");
      case 4:
        return check(point, text.length >= 12 && overlap(post, text) < 0.72, "信息增量不够");
      case 5:
        return check(point, !/^(说得对|同意|支持)[！!。.\s]*$/.test(text), "同意之后没有给出理由");
      case 9:
        return check(point, (text.match(/[？?]/g) || []).length <= 1, "一条评论里问了不止一个问题");
      case 10:
        return check(point, !EMPTY_QUESTIONS.test(text), "问的是空泛感想");
      case 12:
        return check(point, !ATTACK_WORDS.test(text), "反对写成了对人");
      case 14:
        return check(point, !ATTACK_WORDS.test(text), "出现了嘲讽或攻击");
      case 15:
        return check(
          point,
          !replies.some((item) => overlap(item.text || "", text) > 0.72),
          "和已有评论高度重复"
        );
      case 18:
        return check(point, [...text].length <= 140, `当前 ${[...text].length} 字，偏长`);
      case 19:
        return check(point, !EMPTY_OPENERS.test(text), "开头是客套");
      case 20:
        return check(point, !BAIT_WORDS.test(text), "出现了诱导互动");
      case 21:
        return check(point, !/(我亲自测了|亲测有效|我的账号涨了)/.test(text) || /测|账号|涨/.test(`${post}\n${replyBlob}`), "出现了材料里没有的亲身结果");
      case 22:
        return check(point, !FLAVOR_WORDS.test(text), "还有模型套话");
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
  };
}

export function replyQualitySummary(result) {
  if (!result || result.empty) return "还没有评论草稿可以自检。";
  const failed = result.checks.filter((item) => item.hard && !item.ok);
  if (!failed.length) return `评论自检：硬指标 ${result.passed}/${result.total} 全部通过。`;
  return `评论自检：硬指标 ${result.passed}/${result.total} 通过，${failed.length} 项待改。`;
}

export function replyQualityNotes(draft, context = {}) {
  return auditReplyQuality(draft, context)
    .checks.filter((item) => item.hard && !item.ok)
    .map((item) => `评论「${item.label}」未过：${item.detail || item.label}`);
}

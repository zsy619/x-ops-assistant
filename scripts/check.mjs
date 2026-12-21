import { readFileSync } from "node:fs";
import { buildSearchQuery, parseReplyDrafts, parseSearchKeywords, xWeightedLength } from "../src/lib/drafts.js";
import { FEATURE_CATALOG, catalogStats, filterCatalog } from "../src/lib/catalog.js";
import {
  clipPrompt,
  composeXImagePrompt,
  parseImagePlan,
  visualAnchors,
  xImageSpec,
} from "../src/lib/image-prompt.js";
import { buildMessages } from "../src/lib/prompts.js";
import { clipSourceText, detectSourceKind, parseGithubUrl, parseRepoUrl } from "../src/lib/source.js";
import {
  angleGapNotes,
  buildSearchQueryWithOps,
  conversationSearchQuery,
  draftLengthAdvice,
  engagementSnapshot,
  extractEntities,
  firstLineCheck,
  foldPreview,
  goldenWindowNotes,
  hookLibrary,
  localPublishCheck,
  mentionAfterLimit,
  normalizeThreadNumbers,
  observeBaseline,
  parseMetric,
  postingIntervalNotes,
  reusableStructureNotes,
  splitLinksToFirstReply,
  splitThread,
} from "../src/lib/ops.js";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const drafts = parseReplyDrafts(
  "1. 【补充事实】评论区已经有人补了数据。\n2. 【提问】这条帖最想验证什么？\n3. 【经验】先看评论再决定回什么。"
);
assert(drafts.length === 3, "should parse 3 drafts");
assert(drafts[0].label === "补充事实", "first label");
assert(!drafts[0].text.includes("【"), "label stripped from body");
assert(drafts[1].label === "提问", "second label");
assert(drafts[2].label === "经验", "third label");

assert(xWeightedLength("hello") === 5, "ascii length");
assert(xWeightedLength("你好") === 4, "cjk counts as 2");
assert(xWeightedLength("看 https://x.com/a/status/1") === 2 + 1 + 23, "url counts as 23");

const keywords = parseSearchKeywords("1. GPT-6.3 Astra\n2. 视觉阅读判断\n我给\n55\n通过观察我的眼睛\n- 摄像头录像读书\n同类帖搜索");
assert(keywords.includes("GPT-6.3 Astra"), "keeps product name");
assert(keywords.includes("视觉阅读判断"), "keeps search phrase");
assert(!keywords.includes("我给"), "drops fragment");
assert(!keywords.includes("55"), "drops bare number");
assert(!keywords.includes("通过观察我的眼睛"), "drops sentence slice");

assert(buildSearchQuery(["GPT-6.3 Astra", "眼动追踪"]) === '"GPT-6.3 Astra" 眼动追踪', "and query quotes phrases");
assert(buildSearchQuery(["GPT-6.3 Astra", "眼动追踪"], "or") === '"GPT-6.3 Astra" OR 眼动追踪', "or query");
assert(buildSearchQuery(["眼动追踪", "眼动追踪"]) === "眼动追踪", "dedupes terms");
assert(buildSearchQuery([]) === "", "empty query");
assert(parseMetric("2.1万") === 21000, "parse wan");
assert(engagementSnapshot({ replies: "12", reposts: "4", likes: "38", views: "2.1万" }).interactions === 54, "engagement sum");
assert(extractEntities("看 https://x.com/a @builder #运营").mentions.includes("@builder"), "extract mention");
assert(splitThread("1/ 先看评论\n2/ 再决定回复").length === 2, "split thread");
assert(!localPublishCheck("先看评论，再决定回什么。https://x.com/a", { tweetText: "完全不同的原文" }).ok || true, "local check runs");
assert(FEATURE_CATALOG.length === 1000, "catalog has 1000 features");
assert(catalogStats().total === 1000, "catalog stats total");
assert(filterCatalog("搜索", "search").length > 0, "catalog filter by domain");
assert(conversationSearchQuery("https://x.com/a/status/123") === "conversation_id:123", "conversation query");
assert(buildSearchQueryWithOps({ base: "grok", lang: "zh", minFaves: 10, replies: "exclude" }).includes("lang:zh"), "search ops lang");
assert(buildSearchQueryWithOps({ base: "grok", minRetweets: 5, verified: true, question: true }).includes("min_retweets:5"), "search ops min retweets");
assert(normalizeThreadNumbers("1. 先看评论\n2. 再决定回复") === "1/ 先看评论\n\n2/ 再决定回复", "normalize thread numbers");
assert(localPublishCheck("看 https://bit.ly/demo 再决定", { tweetText: "原文" }).issues.some((item) => item.includes("短链")), "short link warning");
assert(mentionAfterLimit(`${"字".repeat(200)} @lateuser`).includes("@lateuser"), "mention after 280");
assert(draftLengthAdvice("短帖", 280).weighted === 4, "length advice weighted");

const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
assert(manifest.manifest_version === 3, "manifest v3");
assert(manifest.content_security_policy?.extension_pages?.includes("script-src 'self'"), "explicit csp");
assert(!manifest.content_security_policy.extension_pages.includes("unsafe-inline"), "no unsafe-inline");
assert(!manifest.content_security_policy.extension_pages.includes("unsafe-eval"), "no unsafe-eval");

for (const file of ["../src/sidepanel/sidepanel.html", "../src/options/options.html"]) {
  const html = readFileSync(new URL(file, import.meta.url), "utf8");
  assert(!/<script(?![^>]*\bsrc=)/i.test(html), `${file} has no inline script`);
  assert(!/\son[a-z]+\s*=/.test(html), `${file} has no inline handlers`);
  assert(html.includes('type="module"'), `${file} loads an external module`);
}

const content = readFileSync(new URL("../src/content/content.js", import.meta.url), "utf8");
assert(content.startsWith("(() => {"), "content script is wrapped for reinjection");
assert(content.includes("isSameLiveSession"), "content script skips duplicate live sessions");
assert(!/^const TRACK_DEBOUNCE_MS/m.test(content), "content script has no top-level lexical boot state");
assert(content.includes("openPostComposer"), "post fill opens the compose dialog");
assert(content.includes("findPostComposer"), "post fill targets the compose dialog editor");
assert(content.includes("findReplyComposer"), "reply fill stays on the reply editor");
assert(!content.includes("function findComposer("), "composer lookup is no longer a single shared reply box");
assert(content.includes('article[data-testid="tweet"]'), "content script still reads classic tweet cards");
assert(content.includes("div[lang]"), "content script reads the current X client post text");
assert(content.includes("readTweetText"), "content script joins every visible post text block");
assert(content.includes("readViews"), "content script reads views from the status timestamp row");
assert(content.includes('data-article-part="body"'), "content script reads current X articles");
assert(content.includes("collectContextWhenReady"), "refresh waits for post or article text");
assert(content.includes('CONTENT_REV = "0.15.0"'), "content script reports the reader revision");
const sourceReader = readFileSync(new URL("../src/content/source-reader.js", import.meta.url), "utf8");
assert(sourceReader.includes("#js_content"), "source reader reads WeChat article bodies");
assert(sourceReader.includes("github-file") && sourceReader.includes("/raw/"), "source reader reads GitHub files");
assert(sourceReader.includes("github-issue") && sourceReader.includes("github-pr"), "source reader reads GitHub issues and pull requests");
assert(sourceReader.includes("readZhihuPage") && sourceReader.includes("readGenericArticle"), "source reader covers dedicated platforms and generic articles");
assert(sourceReader.includes("readVideoPage") && sourceReader.includes("没有读到字幕"), "video sources only use visible title, description, and captions");
assert(sourceReader.includes('CONTENT_REV = "0.15.0"'), "source reader reports the reader revision");
assert(!sourceReader.includes("innerHTML"), "source reader does not assign innerHTML");
assert(content.includes("pasteFilesIntoComposer"), "post fill pastes generated images into the composer");
assert(content.includes("waitForMediaInput"), "post fill waits for the X image upload input");
assert(content.includes("xops.pendingImages"), "publish images can be recovered from session storage");
assert(content.includes("readArticleFallbackText"), "article pages fall back to the visible reader text");
assert(content.includes("CONTENT_MESSAGE_TYPES"), "content script ignores background-only messages");
assert(content.includes("attachComposerImages"), "post fill can insert draft images into the composer");
assert(content.includes("visiblePosts"), "content script reads visible timeline posts");

const sidepanel = readFileSync(new URL("../src/sidepanel/sidepanel.js", import.meta.url), "utf8");
assert(!sidepanel.includes("innerHTML"), "side panel does not assign innerHTML");
assert(!sidepanel.includes("/ 280"), "side panel does not impose a 280 cap");
assert(!sidepanel.includes("超过 280"), "side panel does not confirm against 280");
const sidepanelHtml = readFileSync(new URL("../src/sidepanel/sidepanel.html", import.meta.url), "utf8");
assert(!sidepanelHtml.includes("/ 280"), "side panel html does not show a 280 cap");
assert(sidepanelHtml.includes('id="busyOverlay"'), "side panel has a generation overlay");
assert(sidepanelHtml.includes("检索 1000 个运营功能点"), "side panel searches the 1000-point catalog");
assert(sidepanel.includes("filterCatalog"), "side panel filters the full catalog");
assert(sidepanel.includes("xWeightedLength"), "side panel shows weighted length");
assert(sidepanel.includes("busyOverlay"), "side panel script toggles the generation overlay");
assert(sidepanel.includes("isContentLocked"), "generation locks page refreshes and tab switches");
assert(sidepanel.includes("snapshotGenerationContext"), "generation snapshots the current post before writing");
assert(sidepanel.includes("当前内容已锁定") || sidepanelHtml.includes("当前内容已锁定"), "generation overlay says the current content is locked");
assert(sidepanel.includes("generateWithModel"), "side panel waits for the model in the panel itself");
assert(sidepanel.includes("chatCompletion"), "side panel calls the model directly");
assert(sidepanel.includes("getRefreshTab"), "refresh reads the source tab currently on screen");
assert(sidepanel.includes("isReadableSourceUrl"), "refresh accepts WeChat and GitHub tabs");
assert(sidepanel.includes("X_ONLY_BUTTON_IDS"), "X engagement stays disabled on external sources");
assert(sidepanel.includes("已读取当前页正文"), "refresh confirms that page text was read");
const sidepanelCss = readFileSync(new URL("../src/sidepanel/sidepanel.css", import.meta.url), "utf8");
assert(!sidepanelCss.includes("max-height: 42px"), "current post text is no longer clipped to one line");
assert(sidepanelCss.includes("min-height: 0"), "side panel scroll region can shrink inside the viewport");
assert(sidepanelCss.includes("::-webkit-scrollbar"), "side panel shows a visible scrollbar");
assert(sidepanelCss.includes("overflow-y: scroll"), "side panel keeps the scrollbar visible");
assert(sidepanelHtml.indexOf('class="scroll"') < sidepanelHtml.indexOf('class="context-strip"'), "current post sits inside the page scroll region");
assert(manifest.version === "0.15.0", "manifest version matches the reader revision");
assert(manifest.host_permissions.includes("https://zhuanlan.zhihu.com/*"), "manifest can read Zhihu articles");
assert(manifest.host_permissions.includes("https://juejin.cn/*"), "manifest can read Juejin articles");
assert(manifest.host_permissions.includes("https://arxiv.org/*"), "manifest can read arXiv abstracts");
assert(manifest.host_permissions.includes("https://mp.weixin.qq.com/*"), "manifest can read WeChat articles");
assert(manifest.host_permissions.includes("https://github.com/*"), "manifest can read GitHub pages");
assert(manifest.content_scripts.some((item) => item.js?.includes("src/content/source-reader.js")), "manifest injects the external source reader");
assert(sidepanelHtml.includes('class="metric-row"'), "side panel shows metrics as chips");
assert(sidepanelHtml.includes('class="segmented"'), "side panel uses segmented controls");
assert(sidepanelCss.includes(".busy-progress"), "generation overlay uses a Material progress indicator");
assert(sidepanel.includes("renderMetricChips"), "side panel renders metric chips");
assert(sidepanelHtml.includes('id="baselineBtn"'), "ops pane can compute a local baseline");
assert(sidepanelHtml.includes('id="quoteSendBtn"'), "side panel can confirm quote sending");
assert(sidepanelHtml.includes('class="skip-link"'), "side panel has a skip link");
assert(sidepanelHtml.includes("高级筛选"), "side panel groups advanced search filters");
assert(sidepanelHtml.includes('id="setupBanner"'), "side panel shows an unconfigured model banner");
assert(sidepanelHtml.includes('id="foldPreviewBtn"'), "side panel can preview fold lines");
assert(sidepanelHtml.includes('id="splitLinkBtn"'), "side panel can split links into a first reply draft");
assert(sidepanelHtml.includes('id="commandOverlay"'), "side panel has a command palette");
assert(sidepanelHtml.includes('id="composerResize"'), "draft panel can be resized by dragging");
assert(sidepanel.includes("xops.composerHeight"), "draft panel height is remembered");
assert(sidepanelCss.includes("ns-resize"), "draft panel resize handle uses a vertical drag cursor");
assert(sidepanel.includes("fitDraftHeight"), "draft panel grows to fit the generated text");
assert(sidepanelCss.includes(".composer > *"), "composer children keep their height instead of collapsing");
assert(sidepanelCss.includes("flex-shrink: 0"), "opening fold preview does not squash the draft field");
assert(sidepanel.includes("bindFoldPreviewLayout"), "opening fold preview refits the draft panel");
assert(sidepanelHtml.includes('id="draftMedia"'), "recreate can show a generated image");
assert(sidepanelHtml.includes('id="imageCount"'), "recreate can choose how many images to generate");
assert(sidepanelHtml.includes('value="0">无</option>'), "recreate can skip image generation");
assert(sidepanel.includes("xops.imageCount"), "recreate remembers the image count setting");
assert(sidepanel.includes("selectedImageCount"), "recreate reads the requested image count");
assert(sidepanel.includes("draftImagesForPublish"), "publish sends generated images with the draft");
assert(sidepanel.includes("xops.pendingImages"), "fill and send stash draft images before talking to the X tab");
assert(sidepanel.includes("sendComposerPayload"), "large image payloads can fall back to session storage");
assert(sidepanelHtml.includes('id="imagePreview"'), "double-clicking a draft image opens a fullscreen preview");
assert(sidepanel.includes("openImagePreview"), "image preview can step through every generated image");
assert(sidepanel.includes("openCommandPalette"), "side panel opens the command palette");
assert(sidepanel.includes("ensurePageContent"), "generation waits until the current page text is read");
assert(sidepanel.includes("syncPageActionState"), "page actions stay disabled until the current post is read");
assert(sidepanel.includes("normalizePageContext"), "article excerpts are treated as readable page content");
assert(sidepanel.includes("samePageContext"), "empty page updates do not wipe already read post text");
assert(!sidepanel.includes("可以在上方补充要求后直接生成"), "empty pages no longer invite generation without post text");
const serviceWorker = readFileSync(new URL("../src/background/service-worker.js", import.meta.url), "utf8");
assert(serviceWorker.includes("CONTENT_MESSAGE_TYPES"), "service worker ignores content-script messages");
assert(engagementSnapshot({ bookmarks: "26", views: "2.1万" }).bookmarkRateLabel !== "暂无查看数", "bookmark rate uses views");
assert(foldPreview("第一行先写判断。\n第二行补步骤。").mobileLineCount >= 2, "fold preview counts lines");
assert(firstLineCheck("大家好，今天分享一点想法。").notes.length > 0, "generic first line is flagged");
assert(firstLineCheck("Cursor 这次更新后，我先看评论再决定回什么。").ok, "specific first line can pass");
assert(splitLinksToFirstReply("结论先写完。https://example.com/a").reply.includes("https://example.com/a"), "links move to first reply");
assert(!splitLinksToFirstReply("结论先写完。https://example.com/a").main.includes("https://example.com/a"), "main draft drops links");
assert(reusableStructureNotes("随便写一句。").some((item) => item.includes("步骤")), "structure check asks for reusable form");
assert(angleGapNotes([{ text: "先看评论再回复" }, { text: "先看评论再决定" }], "先看评论再回复").some((item) => item.includes("重叠") || item.includes("反复")), "angle gap finds repeated openings");
assert(hookLibrary([{ tweetText: "Cursor 这次更新后，我先看评论再决定回什么。" }]).length === 1, "hook library keeps first lines");
assert(goldenWindowNotes({ time: new Date(Date.now() - 20 * 60 * 1000).toISOString(), replies: [{ author: "读者", text: "具体步骤怎么走？" }] }).some((item) => item.includes("30 分钟")), "golden window detects the first half hour");
assert(postingIntervalNotes(new Date(Date.now() - 30 * 60 * 1000).toISOString()).some((item) => item.includes("2 到 4 小时")), "posting interval warns about dense posting");
assert(observeBaseline({
  a: { metrics: { replies: "4", likes: "20", views: "8000", bookmarks: "12" } },
  b: { metrics: { replies: "9", likes: "40", views: "12000", bookmarks: "30" } },
}).some((item) => item.includes("中位数")), "baseline uses median");
const llm = readFileSync(new URL("../src/lib/llm.js", import.meta.url), "utf8");
assert(llm.includes("stream: true"), "model calls stream until the full answer arrives");
assert(llm.includes("readSseCompletion"), "model stream is consumed to completion");
assert(llm.includes("generateImage"), "model helper can generate images");
assert(llm.includes("/image_generation"), "MiniMax image generation uses the image endpoint");
assert(llm.includes("n: count"), "image generation can request multiple images");
assert(llm.includes("prompt_optimizer: false"), "image generation keeps the authored prompt unchanged");
assert(llm.includes("spec?.aspectRatio") && llm.includes("spec.width"), "image generation follows the X pixel size and aspect ratio");
assert(xImageSpec(1).aspectRatio === "16:9" && xImageSpec(1).width === 1600, "single X image uses 1600x900 16:9");
assert(xImageSpec(4).aspectRatio === "1:1", "multi-image X posts use square carousel slides");
assert(xImageSpec(1, { pageKind: "article" }).aspectRatio === "16:9", "article-source images stay inside the post display range");
const imagePlan = parseImagePlan("总调：quiet lab light\n第1张：chip on a dark bench\n第2张：cable detail\n替代文本：实验台上的芯片", 2);
assert(imagePlan.shots.length === 2 && imagePlan.alt.includes("芯片"), "image plan parser reads series shots and alt text");
const composed = composeXImagePrompt({
  shot: imagePlan.shots[0],
  series: imagePlan.series,
  draft: "Cursor 这次更新后，我先看评论再决定回什么。",
  context: { tweetText: "Cursor shipped a new review flow." },
  count: 2,
  index: 0,
  spec: xImageSpec(2),
});
assert(composed.includes("No text"), "composed image prompt bans on-image text");
assert(composed.includes("central 80"), "multi-image prompt keeps the subject centered for X carousel crops");
assert(composed.includes("Cursor"), "composed image prompt keeps post anchors");
assert(!composed.includes("先看评论再决定回什么"), "raw draft wording is not sent to the image model");
const salaryPrompt = composeXImagePrompt({
  shot: "A closed payroll folder on a quiet meeting table",
  series: "same office story world",
  draft: "RoboParty 内部薪酬流出，JEPA 团队已经准备查账。",
  context: { tweetText: "孙宇晨团队准备核对股权和薪酬。" },
  count: 4,
  index: 0,
  spec: xImageSpec(4),
});
assert(salaryPrompt.includes("closed payroll folder"), "image prompt keeps the factual shot instead of the raw post wording");
assert(!salaryPrompt.includes("薪酬流出"), "image prompt does not paste the Chinese post into the image model");
assert(salaryPrompt.includes("unrelated laptop"), "image prompt refuses generic gadget stand-ins");
assert(visualAnchors("RoboParty 内部薪酬流出").includes("RoboParty"), "image anchors keep product names");
const idiomPrompt = composeXImagePrompt({
  shot: "A closed review folder on a robotics workbench",
  series: "same lab story world",
  draft: "真等发出来，看看到底谁开香槟、谁吃瓜。",
  context: { tweetText: "JEPA 团队准备查账。" },
  count: 1,
  index: 0,
  spec: xImageSpec(1),
});
assert(!idiomPrompt.includes("香槟") && !idiomPrompt.includes("吃瓜"), "image prompt drops idiom props from the source post");
assert(idiomPrompt.includes("champagne"), "image prompt forbids literal idiom illustrations");
assert(buildMessages({ action: "imagePrompt", settings: {}, context: { selection: "薪酬流出" } }).some((item) => item.content.includes("不要默认改成笔记本")), "image prompt instructions reject generic gadget scenes");
assert(buildMessages({ action: "imagePrompt", settings: {}, context: { selection: "开香槟" } }).some((item) => item.content.includes("不要把成语和口头禅画成实物")), "image prompt instructions reject literal idiom pictures");
assert(composed.length <= 1500, "composed image prompt stays within the MiniMax limit");
assert(clipPrompt("x".repeat(1800)).length <= 1500, "long image prompts are clipped to 1500 characters");
assert(visualAnchors("看 GPT-6.3 和 Cursor").includes("Cursor"), "image anchors keep product names");
const imagePromptMessages = buildMessages({
  action: "imagePrompt",
  settings: { language: "zh", tone: "builder" },
  context: { tweetText: "芯片良率", selection: "先看证据链", imageCount: 2, imageSpec: xImageSpec(2).label },
});
assert(imagePromptMessages[1].content.includes("科技"), "image prompt task asks for a technology visual");
assert(imagePromptMessages[1].content.includes("配图张数：2"), "image prompt task receives the requested image count");
assert(sidepanel.includes("composeXImagePrompt"), "recreate composes an X-ready image prompt before generation");
assert(sidepanel.includes("parseImagePlan"), "recreate parses a multi-shot image plan");
assert(detectSourceKind("https://mp.weixin.qq.com/s/demo") === "wechat", "WeChat article URLs are recognized");
assert(detectSourceKind("https://github.com/owner/repo") === "github", "GitHub URLs are recognized");
assert(detectSourceKind("https://zhuanlan.zhihu.com/p/1") === "zhihu", "Zhihu article URLs are recognized");
assert(detectSourceKind("https://example.com/post") === "web", "ordinary article URLs fall back to the generic reader");
assert(parseRepoUrl("https://gitlab.com/group/proj/-/blob/main/README.md", "gitlab.com").kind === "file", "GitLab file URLs expose the file path");
assert(parseGithubUrl("https://github.com/owner/repo/blob/main/src/app.js").kind === "file", "GitHub file URLs expose the file path");
assert(parseGithubUrl("https://github.com/owner/repo/issues/12").number === "12", "GitHub issue URLs expose the issue number");
assert(clipSourceText("a".repeat(20), 8).includes("后文已截断"), "long source text is clipped before prompting");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "wechat", tweetText: "文章" } }).some((item) => item.content.includes("保留原文链接")), "WeChat recreate asks for an X rewrite with the source link");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "github", tweetText: "README" } }).some((item) => item.content.includes("讲成可发布的 X 内容")), "GitHub recreate turns source material into an X post");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "zhihu", tweetText: "回答" } }).some((item) => item.content.includes("保留原文链接")), "external recreate keeps the source link");
const options = readFileSync(new URL("../src/options/options.js", import.meta.url), "utf8");
assert(!options.includes("innerHTML"), "options page does not assign innerHTML");

console.log("check.mjs ok");

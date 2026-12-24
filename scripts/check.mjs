import { readFileSync } from "node:fs";
import { buildSearchQuery, parseReplyDrafts, parseSearchKeywords, xWeightedLength } from "../src/lib/drafts.js";
import { FEATURE_CATALOG, catalogStats, filterCatalog } from "../src/lib/catalog.js";
import {
  classifyImageIntent,
  clipPrompt,
  composeXImagePrompt,
  parseImagePlan,
  visualAnchors,
  xImageSpec,
} from "../src/lib/image-prompt.js";
import { aiFlavorHits, stripAiFlavor } from "../src/lib/ai-flavor.js";
import { buildMessages } from "../src/lib/prompts.js";
import { DEFAULT_STYLE, STYLE_IDS, STYLE_PRESETS, resolveStyle, styleSystemBlock, styleUserDirective } from "../src/lib/styles.js";
import { FORMAT_GROUPS, findFormat, formatSystemBlock, migrateWritingSelection, resolveFormatSelection } from "../src/lib/formats.js";
import { auditDraft, auditSummary } from "../src/lib/style-audit.js";
import { CONTENT_BUILD_POINTS, auditContentBuild, contentBuildPromptBlock, repoVariantInstruction, suggestHookTypes } from "../src/lib/content-build.js";
import { REPLY_QUALITY_POINTS, auditReplyQuality, replyInstruction, replyQualityPromptBlock } from "../src/lib/reply-quality.js";
import { OPTIMIZE_POINTS, commentIntent, dedupePosts, materialCompleteness, materialScore, runOptimizeAudit } from "../src/lib/optimize-100.js";
import { clipSourceText, detectSourceKind, githubOpenSourceUrl, parseGithubUrl, parseRepoUrl, sourceHomeUrl } from "../src/lib/source.js";
import { outlineSourceText, promptSourceText, readSavedTemperature, temperatureForAction } from "../src/lib/generation.js";
import { requestHeaders } from "../src/lib/llm.js";
import { hasPageContent, normalizePageContext } from "../src/lib/context.js";
import { threadFillPlan } from "../src/sidepanel/thread.js";
import { backupSummary } from "../src/sidepanel/backup.js";
import {
  angleGapNotes,
  buildSearchQueryWithOps,
  conversationSearchQuery,
  draftLengthAdvice,
  engagementSnapshot,
  extractEntities,
  ensureGithubTweetDraft,
  ensureWechatTweetDraft,
  sanitizeRepoTweetVoice,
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
assert(!localPublishCheck("这篇材料值得看。", { sourceKind: "wechat", url: "https://mp.weixin.qq.com/s/demo", tweetText: "原文很长而且完全不同" }).issues.some((item) => item.includes("来源链接")), "WeChat drafts are not asked to keep the original article link");
assert(localPublishCheck("原文见 https://mp.weixin.qq.com/s/demo", { sourceKind: "wechat", url: "https://mp.weixin.qq.com/s/demo?utm_source=x", tweetText: "原文很长而且完全不同" }).issues.some((item) => item.includes("原文地址")), "WeChat drafts flag leftover original article links");
assert(localPublishCheck("这篇材料值得看。", { sourceKind: "zhihu", url: "https://zhuanlan.zhihu.com/p/demo", tweetText: "原文很长而且完全不同" }).issues.some((item) => item.includes("来源链接")), "other external drafts are still asked to keep the source link");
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
assert(content.includes('span[data-text="true"]'), "content script can read posts that only expose data-text spans");
assert(content.includes("readTweetText"), "content script joins every visible post text block");
assert(content.includes("readViews"), "content script reads views from the status timestamp row");
assert(content.includes('data-article-part="body"'), "content script reads current X articles");
assert(content.includes("collectContextWhenReady"), "refresh waits for post or article text");
assert(content.includes('CONTENT_REV = "0.30.0"'), "content script reports the reader revision");
const sourceReader = readFileSync(new URL("../src/content/source-reader.js", import.meta.url), "utf8");
assert(sourceReader.includes("#js_content"), "source reader reads WeChat article bodies");
assert(sourceReader.includes("github-file") && sourceReader.includes("/raw/"), "source reader reads GitHub files");
assert(sourceReader.includes("repoFacts") && sourceReader.includes("repo-stars-counter-star"), "source reader captures visible repo description and stars");
assert(sourceReader.includes("github-issue") && sourceReader.includes("github-pr"), "source reader reads GitHub issues and pull requests");
assert(sourceReader.includes("readRepoCoreReadme") && sourceReader.includes("repoReadmeRawUrls"), "issue, pull request, and discussion pages fall back to the repository README");
assert(sourceReader.includes("readZhihuPage") && sourceReader.includes("readGenericArticle"), "source reader covers dedicated platforms and generic articles");
assert(sourceReader.includes("readVideoPage") && sourceReader.includes("没有读到字幕"), "video sources only use visible title, description, and captions");
assert(sourceReader.includes("joinedText"), "video captions join every visible subtitle segment");
assert(sourceReader.includes('meta[name="${property}"]'), "source reader reads both Open Graph and name metadata");
assert(sourceReader.includes('CONTENT_REV = "0.30.0"'), "source reader reports the reader revision");
assert(sourceReader.includes("startTracking"), "source reader follows in-page navigation");
assert(sourceReader.includes("emitGeneration"), "source reader ignores stale page reads after navigation");
assert(sourceReader.includes("请打开一篇掘金文章后再刷新"), "source reader rejects Juejin homepages");
assert(sourceReader.includes("请打开一篇 Substack 文章后再刷新"), "source reader rejects Substack homepages");
assert(sourceReader.includes("请打开一条小红书笔记后再刷新"), "source reader rejects Xiaohongshu feeds");
assert(sourceReader.includes("请打开一条微博详情后再刷新"), "source reader rejects the Weibo home feed");
assert(sourceReader.includes("请打开一个 Product Hunt 产品页后再刷新"), "source reader rejects the Product Hunt homepage");
assert(sourceReader.includes("请打开一篇语雀文档后再刷新"), "source reader rejects Yuque homepages");
assert(sourceReader.includes("请打开一条 LinkedIn 帖子或文章后再刷新"), "source reader rejects the LinkedIn home feed");
assert(sourceReader.includes("请打开一条 Hacker News 讨论后再刷新"), "source reader rejects the Hacker News front page");
assert(sourceReader.includes("repoRawUrl") && sourceReader.includes("/-/raw/"), "GitLab file reads use the GitLab raw path");
assert(!sourceReader.includes("innerHTML"), "source reader does not assign innerHTML");
assert(content.includes("pasteFilesIntoComposer"), "post fill pastes generated images into the composer");
assert(content.includes('detectPageKind() === "compose"'), "the dedicated compose page is treated as a post composer");
assert(content.includes("waitForMediaInput"), "post fill waits for the X image upload input");
assert(content.includes("xops.pendingImages"), "publish images can be recovered from session storage");
assert(content.includes("readArticleFallbackText"), "article pages fall back to the visible reader text");
assert(content.includes("CONTENT_MESSAGE_TYPES"), "content script ignores background-only messages");
assert(content.includes("attachComposerImages"), "post fill can insert draft images into the composer");
assert(content.includes("visiblePosts"), "content script reads visible timeline posts");
assert(content.includes("composerHasFullText"), "fill verifies the composer contains the full draft");
assert(content.includes("pastePlainText"), "fill can paste the full draft into the composer");
assert(content.includes("insertMultilineText"), "fill can insert a draft line by line");
assert(content.includes("write-text"), "partial composer writes are reported as fill failures");
assert(!content.includes("box.textContent = target"), "fill no longer dumps draft text into textContent");

const sidepanel = readFileSync(new URL("../src/sidepanel/sidepanel.js", import.meta.url), "utf8");
assert(!sidepanel.includes("innerHTML"), "side panel does not assign innerHTML");
assert(!sidepanel.includes("/ 280"), "side panel does not impose a 280 cap");
assert(!sidepanel.includes("超过 280"), "side panel does not confirm against 280");
const sidepanelHtml = readFileSync(new URL("../src/sidepanel/sidepanel.html", import.meta.url), "utf8");
assert(!sidepanelHtml.includes("/ 280"), "side panel html does not show a 280 cap");
assert(sidepanelHtml.includes('id="simpleToggle"'), "side panel can switch between simple and full controls");
assert(sidepanelHtml.includes('id="quickSteps"'), "side panel shows a four-step main path");
assert(sidepanelHtml.includes('class="header-actions"'), "side panel groups header actions so the title stays aligned");
assert(sidepanelHtml.includes('data-step="1"'), "the four-step path can mark the current step");
assert(sidepanelHtml.includes("检索 1000 个运营功能点"), "side panel searches the 1000-point catalog");
assert(sidepanelHtml.includes("当前材料"), "side panel labels the workbench as current material");
assert(sidepanelHtml.includes('id="saveSourceBtn"') && sidepanel.includes("saveCurrentMaterial"), "current material can be saved into the local library");
assert(sidepanelHtml.includes('id="materialGroup"'), "current material actions use a connected button group");
assert(sidepanelHtml.indexOf('id="recreateBtn"') < sidepanelHtml.indexOf('id="bookmarkBtn"') && sidepanelHtml.indexOf('id="bookmarkBtn"') < sidepanelHtml.indexOf('id="saveSourceBtn"'), "recreate, bookmark, and save sit in the same material button group");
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
assert(sidepanel.includes("ensureSourceTweetDraft"), "GitHub drafts are normalized to keep a full repository link");
assert(sidepanel.includes("repoSourceUsesLinkCard"), "repository recreates skip auto images so X can unfurl the repo card");
assert(sidepanel.includes("X_ONLY_BUTTON_IDS"), "X engagement stays disabled on external sources");
assert(sidepanel.includes("没有打开的 X 标签页"), "publish asks for an X tab instead of writing into the source page");
assert(sidepanel.includes("ensurePublishTab") && sidepanel.includes("https://x.com/compose/post"), "fill and send open the X composer when none is already open");
assert(sidepanel.includes("context.readError"), "unreadable source pages keep their specific reason on screen");
assert(sidepanel.includes("sender.tab?.active === false"), "background source tabs do not overwrite the active material");
assert(sidepanel.includes("refreshGeneration"), "a slower page read cannot overwrite a newer refresh");
assert(sidepanel.includes("info?.tabId === searchTabId"), "opening a similar-post search does not replace the external material");
assert(sidepanel.includes("active: !keepSource"), "similar-post search stays in the background while an external source is open");
assert(sidepanel.includes("shouldPreserveSource"), "opening X to publish does not replace the external material");
assert(
  /shouldPreserveSource\(\)[\s\S]{0,320}isXUrl\(tab\.url\)\) return/.test(sidepanel),
  "while external material is preserved, X tab switches do not trigger a refresh"
);
assert(sidepanel.includes("只打开 http 或 https 链接"), "saved source links only open web URLs");
assert(sidepanel.includes("window.getSelection?.() || \"\").trim()) return"), "selecting source text does not collapse the material preview");
assert(sidepanel.includes("评论相关任务只针对 X 帖子"), "comment-only actions stay on X posts");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "wechat", tweetText: "来源：文章\\n\\n正文", pageText: "正文" } }).every((item) => !item.content.includes("页面摘录：")), "external prompts do not repeat the same source body twice");
assert(sidepanel.includes("已读取当前页正文"), "refresh confirms that page text was read");
const sidepanelCss = readFileSync(new URL("../src/sidepanel/sidepanel.css", import.meta.url), "utf8");
assert(!sidepanelCss.includes("max-height: 42px"), "current post text is no longer clipped to one line");
assert(sidepanelCss.includes("min-height: 0"), "side panel scroll region can shrink inside the viewport");
assert(sidepanelCss.includes("::-webkit-scrollbar"), "side panel shows a visible scrollbar");
assert(sidepanelCss.includes("overflow-y: scroll"), "side panel keeps the scrollbar visible");
assert(sidepanelHtml.indexOf('class="scroll"') < sidepanelHtml.indexOf('class="context-strip"'), "current post sits inside the page scroll region");
assert(manifest.version === "0.30.0", "manifest version matches the reader revision");
assert(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version === manifest.version, "package version matches the manifest");
assert(sidepanelHtml.includes(`v${manifest.version}`), "settings dialog shows the current version");
assert(sidepanel.includes(`"${manifest.version}"`), "side panel falls back to the current version");
assert(readFileSync(new URL("../src/lib/generation.js", import.meta.url), "utf8").includes(`PROMPT_VERSION = "${manifest.version}"`), "prompt version matches the manifest");
assert(readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8").includes(`## ${manifest.version}`), "changelog starts with the current version");
assert(sidepanelHtml.includes('id="analysisToDraftBtn"'), "analysis can be turned into a publishable draft");
assert(sidepanel.includes("skipProofImages"), "proof claims can skip generated images");
assert(sidepanel.includes("markLibraryPublished"), "publishing marks the matching library item as published");
assert(sidepanelHtml.includes('id="cancelGenerateBtn"'), "generation can be cancelled from the overlay");
assert(sidepanel.includes("temperatureForAction"), "generation uses per-action temperature");
assert(sidepanel.includes("EXPORT_BACKUP"), "side panel can export a full local backup");
assert(manifest.host_permissions.includes("https://zhuanlan.zhihu.com/*"), "manifest can read Zhihu articles");
assert(manifest.host_permissions.includes("https://juejin.cn/*"), "manifest can read Juejin articles");
assert(manifest.host_permissions.includes("https://arxiv.org/*"), "manifest can read arXiv abstracts");
assert(manifest.host_permissions.includes("https://mp.weixin.qq.com/*"), "manifest can read WeChat articles");
assert(manifest.host_permissions.includes("https://github.com/*"), "manifest can read GitHub pages");
assert(manifest.host_permissions.includes("https://www.github.com/*"), "manifest can read www GitHub pages");
assert(manifest.host_permissions.includes("https://youtube.com/*"), "manifest can read YouTube without the www host");
assert(manifest.host_permissions.includes("https://*.cnblogs.com/*"), "manifest can read personal Cnblogs domains");
assert(sourceReader.includes("PDF 页读不到稳定正文"), "arXiv PDF pages ask the user to open the abstract or HTML page");
assert(sourceReader.includes("pageHost") && sourceReader.includes('host === "m.weibo.cn"'), "source reader keeps Weibo mobile hosts and maps Bilibili mobile hosts");
assert(sourceReader.includes("selectionMin"), "short accidental selections do not replace the article body");
assert(sourceReader.includes("isNoisyRepoFile"), "lockfiles and generated repository files are rejected as source material");
assert(sourceReader.includes("loginWall"), "login walls on social sources are reported instead of treated as body text");
assert(sourceReader.includes("请在微信客户端打开"), "WeChat reader explains when the article body is blocked");
assert(sourceReader.includes("配图说明"), "WeChat reader keeps visible image captions for later image matching");
assert(manifest.content_scripts.some((item) => item.js?.includes("src/content/source-reader.js")), "manifest injects the external source reader");
assert(manifest.content_scripts.some((item) => item.matches?.includes("https://www.github.com/*")), "source reader injects on www GitHub");
assert(manifest.content_scripts.some((item) => item.matches?.includes("https://youtube.com/*")), "source reader injects on YouTube without www");
const sourceMatches = manifest.content_scripts.find((item) => item.js?.includes("src/content/source-reader.js"))?.matches || [];
assert(sourceMatches.every((pattern) => manifest.host_permissions.includes(pattern)), "every source reader match also has host permission");
assert(sidepanel.includes("mobile"), "side panel treats mobile X hosts as X pages");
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
assert(sidepanelHtml.includes('class="composer-scroll"'), "draft content scrolls above the pinned publish actions");
assert(sidepanelHtml.indexOf('id="composerResize"') < sidepanelHtml.indexOf('id="composer"'), "the drag handle sits on the divider above the draft panel");
assert(sidepanel.includes("xops.composerHeight"), "draft panel height is remembered");
assert(sidepanel.includes("resizingComposer"), "draft fitting does not fight an active drag");
assert(sidepanel.indexOf("let styleUiBound") < sidepanel.lastIndexOf("bindComposerResize();"), "side panel boots only after style state is initialized");
assert(sidepanel.indexOf("const SIMPLE_KEY") < sidepanel.lastIndexOf("bindComposerResize();"), "side panel boots only after simple-mode state is initialized");
assert(sidepanel.trimEnd().endsWith("init().catch((error) => setStatus(error.message, \"bad\"));\n}"), "side panel starts after every declaration so drag binding is not skipped");
assert(sidepanelCss.includes("ns-resize"), "draft panel resize handle uses a vertical drag cursor");
assert(sidepanelCss.includes("flex: 0 0 24px"), "draft panel drag handle keeps a 24dp hit target on the divider");
assert(sidepanelCss.includes("position: relative"), "draft panel drag handle stays on the divider instead of floating away");
assert(sidepanel.includes("setQuickStep"), "side panel marks the current step on the main path");
assert(sidepanel.includes("COMPOSER_KEEP_ABOVE = 280"), "draft panel leaves enough room for the workspace");
assert(sidepanelCss.includes("--inset"), "side panel titles and cards share one content inset");
assert(!sidepanelCss.includes("margin: 8px 16px 0"), "current material card no longer sits on a second indent");
assert(sidepanel.includes("fitDraftHeight"), "draft panel grows to fit the generated text");
assert(sidepanelCss.includes(".composer > *"), "composer children keep their height instead of collapsing");
assert(sidepanelCss.includes("flex-shrink: 0"), "opening fold preview does not squash the draft field");
assert(sidepanel.includes("bindFoldPreviewLayout"), "opening fold preview refits the draft panel");
assert(sidepanelHtml.includes('id="draftMedia"'), "recreate can show a generated image");
assert(sidepanelHtml.includes('id="imageActionGroup"'), "draft image actions use a connected button group");
assert(sidepanelHtml.includes('aria-label="配图生成"') && sidepanelHtml.includes('aria-label="配图导出"'), "draft image actions split generate and export groups");
assert(sidepanelHtml.includes('id="imageCount"'), "recreate can choose how many images to generate");
assert(sidepanelHtml.includes('value="0">无</option>'), "recreate can skip image generation");
assert(sidepanelHtml.includes('value="1" selected'), "recreate defaults to a single image");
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
  c: { metrics: { replies: "3", likes: "18", views: "7000", bookmarks: "9" } },
  d: { metrics: { replies: "6", likes: "22", views: "9000", bookmarks: "11" } },
  e: { metrics: { replies: "8", likes: "31", views: "11000", bookmarks: "16" } },
}).some((item) => item.includes("中位数")), "baseline uses median");
const llm = readFileSync(new URL("../src/lib/llm.js", import.meta.url), "utf8");
assert(llm.includes("stream: true"), "model calls stream until the full answer arrives");
assert(!llm.includes("请先填写 API Key"), "local model endpoints can leave the API key empty");
assert(!requestHeaders({ apiKey: "" }).Authorization, "empty API keys skip the Authorization header");
assert(requestHeaders({ apiKey: "sk-test" }).Authorization === "Bearer sk-test", "filled API keys still send a Bearer token");
assert(llm.includes("readSseCompletion"), "model stream is consumed to completion");
assert(llm.includes("generateImage"), "model helper can generate images");
assert(llm.includes("/image_generation"), "MiniMax image generation uses the image endpoint");
assert(llm.includes("n: count"), "image generation can request multiple images");
assert(llm.includes("prompt_optimizer: false"), "image generation keeps the authored prompt unchanged");
assert(llm.includes("spec?.aspectRatio") && llm.includes("spec.width"), "image generation follows the X pixel size and aspect ratio");
assert(xImageSpec(1).aspectRatio === "16:9" && xImageSpec(1).width === 1600, "single X image uses 1600x900 16:9");
assert(xImageSpec(4).aspectRatio === "1:1", "multi-image X posts use square carousel slides");
assert(xImageSpec(1, { pageKind: "article" }).aspectRatio === "16:9", "article-source images stay inside the post display range");
assert(xImageSpec(1, { sourceKind: "juejin" }).role === "article-source-post", "long-form external articles keep the post image spec");
assert(composeXImagePrompt({ shot: "A printed README on a wooden desk", series: "desk light", draft: "React", context: { sourceKind: "github" }, count: 1, index: 0 }).includes("Do not draw code screenshots"), "repository images stay on the real artifact instead of code screenshots");
assert(classifyImageIntent("一段参考音频就能克隆声音", { sourceKind: "github" }).id === "pipeline-diagram", "GitHub posts default to a pipeline diagram");
assert(classifyImageIntent("旧方案太慢，新流程三步就能跑完").id === "old-vs-new", "comparison posts use an old-way vs new-way frame");
assert(classifyImageIntent("转化率从 2% 升到 11%").id === "before-after", "result posts use a before-and-after frame");
const imagePlan = parseImagePlan("类型：pipeline diagram\n总调：quiet lab light\n第1张：chip on a dark bench\n第2张：cable detail\n替代文本：实验台上的芯片", 2);
assert(imagePlan.shots.length === 2 && imagePlan.alt.includes("芯片") && imagePlan.type.includes("pipeline"), "image plan parser reads series shots and alt text");
const composed = composeXImagePrompt({
  shot: imagePlan.shots[0],
  series: imagePlan.series,
  draft: "Cursor 这次更新后，我先看评论再决定回什么。",
  context: { tweetText: "Cursor shipped a new review flow." },
  count: 2,
  index: 0,
  spec: xImageSpec(2),
});
assert(composed.includes("No readable text"), "composed image prompt bans on-image text");
assert(composed.includes("fake dashboards"), "composed image prompt refuses fabricated proof screenshots");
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
assert(buildMessages({ action: "imagePrompt", settings: {}, context: { selection: "三步安装", imageCount: 1 } }).some((item) => item.content.includes("图必须服务主张") && item.content.includes("推荐配图类型：pipeline diagram")), "image prompt matches the picture type to the post claim");
assert(buildMessages({ action: "imagePrompt", settings: {}, context: { selection: "先看证据链" } }).some((item) => item.content.includes("不要生成假的数据看板")), "image prompt instructions refuse fake proof screenshots");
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
assert(readFileSync(new URL("../src/lib/llm.js", import.meta.url), "utf8").includes("createRequestTimeout") && readFileSync(new URL("../src/lib/llm.js", import.meta.url), "utf8").includes("idleMs: 120000"), "model calls time out on idle streams instead of locking the side panel forever");
assert(sidepanel.includes("parseImagePlan"), "recreate parses a multi-shot image plan");
assert(detectSourceKind("https://mp.weixin.qq.com/s/demo") === "wechat", "WeChat article URLs are recognized");
assert(detectSourceKind("https://github.com/owner/repo") === "github", "GitHub URLs are recognized");
assert(detectSourceKind("https://zhuanlan.zhihu.com/p/1") === "zhihu", "Zhihu article URLs are recognized");
assert(detectSourceKind("https://example.com/post") === "web", "ordinary article URLs fall back to the generic reader");
assert(parseRepoUrl("https://gitlab.com/group/proj/-/blob/main/README.md", "gitlab.com").kind === "file", "GitLab file URLs expose the file path");
assert(parseGithubUrl("https://github.com/owner/repo/blob/main/src/app.js").kind === "file", "GitHub file URLs expose the file path");
assert(parseGithubUrl("https://github.com/owner/repo/issues/12").number === "12", "GitHub issue URLs expose the issue number");
assert(parseGithubUrl("https://github.com/owner/repo/releases/tag/v1.2.3")?.kind === "release", "GitHub release tag URLs are parsed");
assert(parseGithubUrl("https://github.com/owner/repo/discussions/8")?.kind === "discussion", "GitHub discussion URLs are parsed");
assert(parseGithubUrl("https://github.com/owner/repo/wiki/Home")?.kind === "wiki", "GitHub wiki URLs are parsed");
assert(parseRepoUrl("https://gitlab.com/owner/repo/-/releases/v1.2.3", "gitlab.com")?.kind === "release", "GitLab release URLs are parsed");
assert(sourceReader.includes("github-release") && sourceReader.includes("releaseNotes"), "source reader reads GitHub release notes");
assert(clipSourceText("a".repeat(20), 8).includes("后文已截断"), "long source text is clipped before prompting");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "wechat", tweetText: "文章" } }).some((item) => item.content.includes("不要写公众号原文地址") && item.content.includes("表情符号")), "WeChat recreate omits the original article URL and asks for emojis");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "wechat", url: "https://mp.weixin.qq.com/s/demo", tweetText: "来源：文章\n\n链接：https://mp.weixin.qq.com/s/demo\n\n正文" } }).every((item) => !item.content.includes("https://mp.weixin.qq.com/s/demo")), "WeChat prompts omit the original article URL from context");
assert(githubOpenSourceUrl("https://github.com/x-half/voice-clone-tts/blob/main/README.md") === "https://github.com/x-half/voice-clone-tts", "GitHub open-source URL collapses file pages to the repo");
assert(sourceHomeUrl("https://gitlab.com/group/proj/-/blob/main/README.md", "gitlab") === "https://gitlab.com/group/proj", "GitLab open-source URL collapses file pages to the repo");
assert(temperatureForAction("check", 0.7) === 0.3, "publish checks use a lower temperature");
assert(temperatureForAction("recreate", 0) === 0, "temperature 0 stays 0");
assert(readSavedTemperature(0) === 0, "saved temperature 0 stays 0");
assert(readSavedTemperature("0") === 0, "saved temperature string 0 stays 0");
assert(threadFillPlan("1/ 先看功能\n\n2/ 再看来源").text === "先看功能", "thread fill starts with the first part");
assert(threadFillPlan("1/ 先看功能\n\n2/ 再看来源", 1).label === "2/2", "thread fill can advance to the next part");
const longPostDraft = [
  "这次 Google 官方 Skill 仓库更新，最值得带走的不是 prompt，而是“如何证明做对了”。",
  "",
  "输入输出：",
  "• design-md: 把调研证据转成极简图表、硬件剖面和科普插画",
  "• google-gemini/gemini-skills（7,539⭐）",
  "• google-gemini/gemini-cli：交互技能，覆盖 Gemini 4 Live",
].join("\n");
assert(threadFillPlan(longPostDraft).text === longPostDraft, "multi-paragraph posts fill the full draft");
assert(threadFillPlan(longPostDraft).label === "", "paragraph breaks are not treated as a thread");
assert(threadFillPlan(longPostDraft).done, "a single long post is filled in one step");
assert(threadFillPlan("第一行钩子。\n第二行补充。\n第三行收尾。").text.includes("第三行收尾。"), "single-newline drafts keep later lines");
assert(threadFillPlan("1/ 只有一条\n\n后面还有一段").text.includes("后面还有一段"), "a single numbered paragraph is still one post");
const numberedListDraft = [
  "Google 官方这次更新的重点不是再堆 prompt。",
  "",
  "1. google-gemini/gemini-skills：覆盖 Gemini 4 Live",
  "2. google-gemini/gemini-cli：交互技能",
  "3. 先看这三个官方仓库",
  "🔗 开源地址：https://github.com/google-gemini/gemini-skills",
].join("\n");
assert(threadFillPlan(numberedListDraft).text === numberedListDraft, "numbered lists stay one post and fill in full");
assert(threadFillPlan(numberedListDraft).label === "", "1. 2. 3. list markers are not treated as a thread");
assert(threadFillPlan("1/ 先看仓库\n\n2/ 再看来源").parts.length === 2, "slash-numbered drafts still fill as a thread");
const threadSource = readFileSync(new URL("../src/sidepanel/thread.js", import.meta.url), "utf8");
assert(!threadSource.includes("splitThread"), "fill planning does not reuse paragraph-based thread splitting");
const composerHelpers = (() => {
  const start = content.indexOf("function normalizeComposerText");
  const end = content.indexOf("function selectEditorContents");
  assert(start >= 0 && end > start, "composer text helpers stay together for fill verification");
  return new Function(`${content.slice(start, end)}; return { composerHasFullText };`)();
})();
assert(composerHelpers.composerHasFullText(longPostDraft, longPostDraft), "full draft matches itself");
assert(
  !composerHelpers.composerHasFullText("这次 Google 官方 Skill 仓库更新，最值得带走的不是 prompt，而是“如何证明做对了”。", longPostDraft),
  "first-line-only composer text is not treated as a full fill"
);
assert(
  composerHelpers.composerHasFullText(longPostDraft.replace(/\n\n/g, "\n\n\n"), longPostDraft),
  "extra composer blank lines still count as a full fill"
);
assert(
  !composerHelpers.composerHasFullText(longPostDraft.replace(/\n/g, " "), longPostDraft),
  "collapsed newlines are not treated as a preserved draft fill"
);
assert(backupSummary({ library: [1], bookmarks: [], drafts: [1, 2] }).includes("素材 1 条"), "backup summary counts local records");
assert(readFileSync(new URL("../test/fixtures/wechat.html", import.meta.url), "utf8").includes('id="js_content"'), "WeChat fixture keeps the article body marker");
assert(readFileSync(new URL("../test/fixtures/github-readme.html", import.meta.url), "utf8").includes("markdown-body"), "GitHub fixture keeps the README marker");
assert(readFileSync(new URL("../test/fixtures/x-status.html", import.meta.url), "utf8").includes('data-testid="tweetText"'), "X fixture keeps the status text marker");
assert(sourceReader.includes("flushEmit") && sourceReader.includes("400"), "source reader debounces DOM-driven refreshes");
assert(!sourceReader.includes("history[method]"), "source reader no longer patches page history methods");
assert(sidepanel.includes("填下一条") || sidepanelHtml.includes("填下一条"), "thread drafts can fill the next part");
assert(sidepanelHtml.indexOf('id="copyBtn"') < sidepanelHtml.indexOf('id="fillPostBtn"'), "copy stays with the draft tools above fill");
assert(sidepanelHtml.indexOf('id="undoDraftBtnBar"') < sidepanelHtml.indexOf('id="saveBtn"'), "undo sits with copy and save in the first action row");
assert(sidepanelHtml.includes('class="btn-group connected"'), "draft actions use a connected Material button group");
assert(sidepanelHtml.includes('id="publishGroup"'), "fill and send share one publish button group");
assert(sidepanelHtml.indexOf('id="fillPostBtn"') < sidepanelHtml.indexOf('id="sendPostBtn"'), "fill post and send rewrite stay in the same publish group");
assert(sidepanel.includes("syncButtonGroups"), "button groups restyle their first and last visible actions");
assert(sidepanelCss.includes("gap: 2px"), "connected button groups keep the 2dp Material gap");
assert(sidepanel.includes('dataset.thread'), "slash threads reveal the next-part fill button");
const tokensCss = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
assert(tokensCss.includes("--state-drag: 0.16"), "drag state layer uses 16 percent opacity");
assert(tokensCss.includes("--touch-target: 48px"), "touch targets keep a 48dp minimum");
assert(tokensCss.includes("--md-sys-color-tertiary"), "theme tokens include a tertiary color");
assert(sidepanelCss.includes(".tabs button::after"), "tabs do not use hover state layers");
assert(sidepanelHtml.includes('title="打开设置"'), "settings icon button describes its action");
assert(sidepanelCss.includes("padding: 8px var(--inset);"), "header actions share the same inset as the four-step button group");
assert(sidepanel.includes('row.className = "btn-group connected"'), "list card actions render as connected button groups");
assert(sidepanel.includes('labeledField("备注"'), "bookmark cards label the note, tag, and status fields");
assert(sidepanelHtml.includes('aria-label="收藏整理"'), "bookmark tools sit in a standard button group");
assert(sidepanel.includes("分析已写入分析区"), "analyze results stay in the analysis pane");
assert(!sidepanel.includes('switchTab("ops");\n      syncButtonGroups();\n    } else if (action === "variants"'), "analyze no longer jumps away from the current page");
assert(sidepanelHtml.includes('aria-label="快捷搜索"') && sidepanelHtml.includes('aria-label="搜索结果操作"'), "similar search actions use button groups");
assert(sidepanelHtml.includes('id="copyImagePromptBtn"'), "failed image generation can copy the last prompt");
assert(sidepanelHtml.includes('id="toggleApiKeyBtn"'), "settings can reveal the API key");
assert(sidepanelHtml.includes('id="clearLocalDataBtn"'), "library can clear local records without removing the API key");
assert(content.includes("confirm-overwrite"), "fill asks before overwriting unsent composer text");
assert(backupSummary({ version: "0.30.0", library: [1] }).includes("版本 0.30.0"), "backup summary shows the export version");
assert(sidepanelHtml.includes('id="copyAnalysisBtn"'), "analysis can be copied from the analysis pane");
assert(sidepanelHtml.includes('id="retryAttachBtn"'), "failed image inserts can be retried");
assert(sidepanelHtml.includes('id="threadProgress"'), "thread drafts show fill progress");
assert(sidepanelHtml.includes('id="draftHistoryFilter"'), "draft history can be searched");
assert(content.includes("ATTACH_IMAGES") && content.includes("VERIFY_COMPOSER") && content.includes("SUBMIT_QUOTE"), "content script can retry images, verify submit, and send quotes");
assert(sidepanel.includes("maskApiKey") && sidepanel.includes("bindMaskedApiKeyInput"), "settings mask the stored API key and unlock it on edit");
assert(sidepanel.includes("canReuseLastSuccessful") && sidepanel.includes("VERIFY_COMPOSER") && sidepanel.includes("SUBMIT_QUOTE"), "side panel keeps stale text only for the same URL and verifies quote send");
assert(sourceReader.includes("visibilitychange") && sourceReader.includes("onSourceVisibility"), "source reader pauses DOM observation in background tabs");
assert(readFileSync(new URL("../scripts/audit-catalog.mjs", import.meta.url), "utf8").includes("manifest.version"), "catalog audit uses the current manifest version");
assert(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).scripts.test, "package exposes a test script");
assert(llm.includes("include_usage") && llm.includes("postChat") && llm.includes("normalizeAbortError"), "streamed completions request token usage, retry without stream options, and translate abort errors");
assert(sidepanelHtml.includes('id="voicePresetName"') && sidepanelHtml.includes('id="renameVoicePresetBtn"'), "voice presets can be named and renamed in the side panel");
assert(!sidepanel.includes('prompt("给这个口吻起个名字"'), "voice preset naming no longer uses a system prompt");
assert(sidepanel.includes("重新打开黄金窗口提醒") && sidepanel.includes("xops.hideGolden"), "golden window reminder can be closed and reopened from extension storage");
assert(content.includes("if (!savedAt || Date.now() - savedAt > 10 * 60 * 1000)"), "pending publish images expire even without a saved timestamp");
assert(sidepanel.includes("clearAnalysisPane"), "switching materials clears the previous analysis");
assert(sidepanel.includes("草稿历史已满 30 条"), "draft history warns when the oldest item is trimmed");
assert(sidepanel.includes("备份文件不是合法 JSON"), "backup import reports invalid JSON");
assert(readFileSync(new URL("../src/lib/storage.js", import.meta.url), "utf8").includes("payload.lastPostAt"), "backup import restores the last post time");
assert(manifest.optional_host_permissions.includes("http://*/*") && manifest.optional_host_permissions.includes("http://[::1]/*"), "LAN and IPv6 local model hosts can be authorized");
assert(readFileSync(new URL("../src/options/options.js", import.meta.url), "utf8").includes("readSavedTemperature"), "options page keeps temperature 0");
assert(outlineSourceText("a".repeat(2000)).includes("材料提纲"), "long source text is outlined before prompting");
assert(hasPageContent({ tweetText: "正文" }), "normalized page context treats tweet text as readable");
assert(normalizePageContext({ pageText: "材料", url: "https://example.com" }).tweetText === "材料", "page text fills missing tweet text");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts", tweetText: "README" } }).some((item) => item.content.includes("3 到 8 条") && item.content.includes("仓库卡片") && item.content.includes("GitHub：https://github.com/x-half/voice-clone-tts") && item.content.includes("相关观点") && item.content.includes("材料称") && item.content.includes("我的仓库") && item.content.includes("不要写 Issue") && !item.content.includes("不能有任何遗漏")), "GitHub recreate asks for a selective tweet and a full repo link that X can unfurl");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts", tweetText: "README" } }).some((item) => item.content.includes("仓库正文：")), "GitHub prompts label the source as repository text");
assert(!ensureGithubTweetDraft("一段参考音频就能克隆声音。\n- 自备 clip", { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts" }).includes("🎙️"), "GitHub drafts no longer force an emoji onto every list item");
assert(!ensureGithubTweetDraft("材料称我的仓库能克隆声音。", { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts", handle: "voice-clone-tts" }).includes("材料称") && ensureGithubTweetDraft("材料称我的仓库能克隆声音。", { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts", handle: "voice-clone-tts" }).includes("voice-clone-tts"), "GitHub drafts drop source-reporting phrases and first-person repo claims");
assert(sanitizeRepoTweetVoice("材料显示这个项目能跑。", { handle: "ratchet" }) === "这个项目能跑。", "repo voice sanitizer removes 材料显示");
assert(promptSourceText(`${"功能说明\n".repeat(400)}`, { sourceKind: "github" }).includes("功能说明") && !promptSourceText(`${"功能说明\n".repeat(400)}`, { sourceKind: "github" }).includes("材料提纲"), "GitHub prompts keep the full source instead of an outline");
assert(ensureGithubTweetDraft("一段参考音频就能克隆声音。\n\nhttps://github.com/x-half/voice-clone-tts", { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts" }).includes("GitHub：https://github.com/x-half/voice-clone-tts"), "GitHub drafts always end with a full repository link");
assert(ensureGithubTweetDraft("一段参考音频就能克隆声音。\nGitHub：github.com/x-half/voice-clone-tts/...", { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts" }).includes("GitHub：https://github.com/x-half/voice-clone-tts") && !ensureGithubTweetDraft("一段参考音频就能克隆声音。\nGitHub：github.com/x-half/voice-clone-tts/...", { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts" }).includes("..."), "truncated GitHub preview links are replaced with the full repository URL");
assert(localPublishCheck("能克隆声音。\n一段参考音频就能先试。\n\nGitHub：https://github.com/x-half/voice-clone-tts", { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts", tweetText: "README 很长而且完全不同" }).issues.every((item) => !item.includes("最后一行") && !item.includes("来源链接") && !item.includes("仓库链接") && !item.includes("清单体") && !item.includes("步骤、清单或对比")), "GitHub drafts with a full repo link pass the source checks");
assert(localPublishCheck("能克隆声音。", { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts", tweetText: "README 很长而且完全不同" }).issues.some((item) => item.includes("仓库链接") || item.includes("仓库卡片")), "GitHub drafts without the repository link are flagged");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "zhihu", tweetText: "回答" } }).some((item) => item.content.includes("保留原文链接")), "external recreate keeps the source link");
assert(buildMessages({ action: "recreate", settings: {}, context: { tweetText: "一条帖" } }).some((item) => item.content.includes("去 AI 味") && item.content.includes("值得注意的是") && item.content.includes("综上所述")), "publishable drafts ask the model to drop AI stock phrases");
assert(buildMessages({ action: "hook", settings: {}, context: { tweetText: "一条帖" } }).some((item) => item.content.includes("去 AI 味")), "hook drafts also ask the model to drop AI stock phrases");
assert(buildMessages({ action: "analyze", settings: {}, context: { tweetText: "一条帖" } }).every((item) => !item.content.includes("去 AI 味")), "analysis prompts do not inject the publishable-draft voice block");
assert(stripAiFlavor("值得注意的是，这个仓库能克隆声音。综上所述，可以先拿自己的 clip 试。希望对你有帮助。") === "这个仓库能克隆声音。可以先拿自己的 clip 试。", "draft cleanup removes AI stock phrases and keeps the facts");
assert(aiFlavorHits("综上所述，这个方案能跑。").includes("综上所述"), "leftover AI stock phrases are detectable");
assert(localPublishCheck("综上所述，先看评论再决定回什么。", { tweetText: "完全不同的原文" }).issues.some((item) => item.includes("AI 套话")), "publish check flags leftover AI stock phrases");
assert(auditDraft("综上所述，先说结论。这个方案能跑。", "x-tech").checks.some((item) => !item.ok && item.id === "no-ai-flavor"), "style audit flags leftover AI stock phrases");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "npm", tweetText: "react" } }).some((item) => item.content.includes("软件包或模型材料")), "package pages are explained as X posts rather than rewritten as articles");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "arxiv", tweetText: "摘要" } }).some((item) => item.content.includes("不要假装读过摘要之外")), "arXiv rewrites stay within the visible abstract");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "arxiv", pageKind: "arxiv-html", tweetText: "正文" } }).some((item) => item.content.includes("HTML 页可见")), "arXiv HTML pages can use the visible paper text");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "wechat", tweetText: "正文" } }).some((item) => item.content.includes("不补写未出现的结论")), "WeChat rewrites stay inside the visible article");
assert(!ensureWechatTweetDraft("1/\n我读到一篇介绍 OpenPrint 的文章。\n原文：https://mp.weixin.qq.com/s/demo\n\nhttps://github.com/haiming236/openprint").includes("mp.weixin.qq.com"), "WeChat drafts drop the original article URL");
assert(ensureWechatTweetDraft("1/\n我读到一篇介绍 OpenPrint 的文章。\n原文：https://mp.weixin.qq.com/s/demo").includes("✨") || /\p{Extended_Pictographic}/u.test(ensureWechatTweetDraft("1/\n我读到一篇介绍 OpenPrint 的文章。")), "WeChat drafts add emoji to the hook");
assert(ensureWechatTweetDraft("控件方面可以套打。\n\nhttps://github.com/haiming236/openprint").includes("🔗 https://github.com/haiming236/openprint"), "WeChat drafts keep project links and mark them with an emoji");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "stackoverflow", tweetText: "问题" } }).some((item) => item.content.includes("不要编造未出现的结论")), "discussion pages do not invent missing answers");
assert(buildMessages({ action: "keywords", settings: {}, context: { sourceKind: "arxiv", tweetText: "Transformer" } }).some((item) => item.content.includes("不要搜平台名本身")), "keyword search follows the material topic rather than the source platform");

// ---- 风格预设（体例层）----
assert(STYLE_IDS.length === 7, "seven platform styles are available");
for (const id of ["x-tech", "x-hook", "weibo", "zhihu", "xhs", "emoji", "classical"]) {
  assert(STYLE_IDS.includes(id), `style ${id} exists`);
  assert(typeof STYLE_PRESETS[id].label === "string" && STYLE_PRESETS[id].hint, `style ${id} has label and hint`);
}
assert(resolveStyle("nope").id === DEFAULT_STYLE, "unknown style falls back to the default");
assert(styleSystemBlock(DEFAULT_STYLE) === "", "the default style injects nothing, so existing output is unchanged");
assert(styleUserDirective(DEFAULT_STYLE) === "", "the default style adds no user directive");

const xhsMessages = buildMessages({
  action: "recreate",
  settings: { style: "xhs", language: "zh", tone: "builder" },
  context: { sourceKind: "xiaohongshu", tweetText: "周末去了趟良渚" },
});
const xhsSystem = xhsMessages.find((item) => item.role === "system").content;
const xhsUser = xhsMessages.find((item) => item.role === "user").content;
assert(xhsSystem.includes("平台风格：小红书笔记"), "xiaohongshu style is declared in the system prompt");
assert(xhsSystem.includes("15 字以内"), "xiaohongshu style constrains the hook length");
assert(xhsSystem.includes("禁止写「点赞收藏关注」"), "xiaohongshu style keeps the no-engagement-bait rule");
assert(xhsSystem.includes("优先于上文关于表情数量"), "style declares precedence over the source-level emoji clause");
assert(xhsUser.includes("输出风格：小红书笔记"), "style is restated at the end of the user message");

const classicalSystem = buildMessages({
  action: "post",
  settings: { style: "classical" },
  context: { tweetText: "新品发布" },
}).find((item) => item.role === "system").content;
assert(classicalSystem.includes("不使用任何表情符号"), "classical style forbids emoji");
assert(!classicalSystem.includes("每个要点开头放一个表情"), "classical style does not inherit the heavy-emoji rule");
assert(classicalSystem.includes("术语、产品名、模型名、代码、数字与链接一律保持原样"), "classical style keeps technical terms verbatim");

const emojiSystem = styleSystemBlock("emoji");
assert(emojiSystem.includes("不出现连续三个以上"), "heavy emoji style keeps an upper bound instead of stacking");
assert(emojiSystem.includes("同一个表情全文最多用两次"), "heavy emoji style avoids repeating one emoji");

const hookSystem = styleSystemBlock("x-hook");
assert(hookSystem.includes("禁止用「今天分享」"), "viral style bans weak openers");
assert(hookSystem.includes("禁止「你怎么看」"), "viral style bans empty CTAs");

const zhihuSystem = styleSystemBlock("zhihu");
assert(zhihuSystem.includes("第一段先说结论"), "zhihu style leads with the conclusion");
assert(zhihuSystem.includes("不要把「材料里没有证据」写进正文"), "zhihu style skips missing evidence instead of writing a meta disclaimer");
assert(zhihuSystem.includes("不使用表情符号"), "zhihu style avoids emoji");
assert(zhihuSystem.includes("适用边界"), "zhihu style closes on a boundary condition");

const weiboSystem = styleSystemBlock("weibo");
assert(weiboSystem.includes("100 到 300 字"), "weibo style caps the length");
assert(weiboSystem.includes("#话题#"), "weibo style asks for a topic tag");
assert(weiboSystem.includes("不写外链"), "weibo style keeps links out of the body");

// ---- 体例自检（评分器）----
const xhsPass = auditDraft(
  "📌 三天把部署压到 3 分钟\n\n🔧 先把镜像缓存起来，重复构建省掉一半时间，这一步最容易见效\n\n⚙️ 再把依赖分层，改代码不用重装依赖，缓存命中率立刻上来\n\n📊 最后把流水线拆成并行，测试和构建同时跑，整体时间再压一截\n\n你们卡在哪一步？",
  "xhs"
);
assert(xhsPass.total > 0, "audit produces checks for a styled draft");
assert(xhsPass.passed >= xhsPass.total - 1, `good xiaohongshu draft should pass nearly everything: ${xhsPass.passed}/${xhsPass.total}`);

const xhsFail = auditDraft("我们非常努力地优化了整个交付流程并且取得了极其显著的成果，点赞关注收藏！", "xhs");
assert(xhsFail.checks.some((item) => !item.ok && item.id === "hook-short"), "audit flags an overlong hook");
assert(xhsFail.checks.some((item) => !item.ok && item.id === "no-bait"), "audit flags engagement bait");
assert(xhsFail.score < xhsPass.score, "worse draft scores lower");

const zhihuFail = auditDraft("先说结论吧。这个方案很厉害，大家都应该用，绝对有效。你怎么看？", "zhihu");
assert(zhihuFail.checks.some((item) => !item.ok && item.id === "length"), "audit flags a too-short zhihu post");
assert(zhihuFail.checks.some((item) => !item.ok && item.id === "no-absolute"), "audit flags absolute claims");
assert(zhihuFail.checks.some((item) => !item.ok && item.id === "ends-boundary"), "audit asks for a boundary condition");

const classicalPass = auditDraft("昔者部署费时四十分钟。吾先缓存镜像，故重复构建减半；乃分层依赖，改码不重装；终拆流水并行，测试与构建同时。然此法不适用于无缓存的冷启动。", "classical");
assert(classicalPass.checks.some((item) => item.id === "classical-tone" && item.ok), "classical audit recognises classical markers");
assert(classicalPass.checks.some((item) => item.id === "no-emoji" && item.ok), "classical audit confirms no emoji");

const emojiRun = auditDraft("🔥🔥🔥 开头就堆表情\n\n这是正文。", "emoji");
assert(emojiRun.checks.some((item) => !item.ok && item.id === "no-triple"), "audit flags three stacked emoji");

assert(auditDraft("", "xhs").empty === true, "empty draft reports empty");
assert(auditSummary({ empty: true }).includes("还没有草稿"), "empty summary is explicit");
assert(auditSummary(xhsPass).includes("小红书笔记"), "summary names the active style");

for (const id of STYLE_IDS) {
  const system = buildMessages({ action: "post", settings: { style: id }, context: { tweetText: "材料" } })
    .find((item) => item.role === "system").content;
  assert(system.includes("不编造未出现的事实"), `style ${id} keeps the no-fabrication rule`);
  assert(system.includes("不要诱导关注"), `style ${id} keeps the no-engagement-bait rule`);
}

const imageMessages = buildMessages({
  action: "imagePrompt",
  settings: { style: "xhs" },
  context: { selection: "薪酬流出", imageCount: 1 },
});
assert(imageMessages.every((item) => !item.content.includes("平台风格：")), "image prompts ignore the writing style");
assert(
  buildMessages({ action: "keywords", settings: { style: "xhs" }, context: { tweetText: "材料" } }).every(
    (item) => !item.content.includes("输出风格：")
  ),
  "keyword extraction ignores the writing style"
);

assert(sidepanelHtml.includes('id="styleGroup"') && sidepanelHtml.includes('id="style"') && sidepanelHtml.includes('class="style-cascade"') && !sidepanelHtml.includes("style-select-hidden") && !sidepanelHtml.includes('id="styleIcons"'), "style is chosen with a two-level dropdown");
assert(!sidepanelHtml.includes('class="prefs-row style-cascade"'), "the two-level style picker stays visible outside the advanced prefs row");
assert(FORMAT_GROUPS.length >= 6 && FORMAT_GROUPS[0].id === "voice", "style selection starts from a primary category");
assert(FORMAT_GROUPS.find((group) => group.id === "voice").items.length === STYLE_IDS.length, "the voice category lists every writing style");
assert(findFormat("struct-list")?.item.label === "清单体", "secondary format items are addressable");
assert(resolveFormatSelection("structure", "struct-list", "classical").styleId === "classical", "choosing a format keeps the current writing style");
assert(formatSystemBlock("struct-list", "classical").includes("清单体") && formatSystemBlock("struct-list", "classical").includes("古典文风"), "a classical draft can still take a list format");
assert(buildMessages({ action: "recreate", settings: { style: "classical", format: "struct-list" }, context: { tweetText: "一条帖" } }).some((item) => item.content.includes("展示格式：正文结构 / 清单体")), "generation receives the selected secondary format");
assert(migrateWritingSelection({ style: "classical" }).style === "classical" && migrateWritingSelection({ style: "classical" }).format === "classical", "an older saved voice is restored when format fields are missing");
assert(migrateWritingSelection({ style: "classical", formatGroup: "voice", format: "x-tech" }).style === "classical", "a saved voice is kept when the default format field is also present");
assert(migrateWritingSelection({ style: "classical", formatGroup: "structure", format: "struct-list" }).format === "struct-list", "the last secondary format is restored");
assert(migrateWritingSelection({ style: "classical", formatGroup: "structure", format: "struct-list" }).style === "classical", "the last writing voice stays while a format is selected");
assert(sidepanelHtml.includes('id="styleAuditBtn"') && sidepanelHtml.includes('id="styleAuditList"'), "side panel exposes the style audit");
assert(CONTENT_BUILD_POINTS.length === 50, "content build exposes 50 construction points");
assert(CONTENT_BUILD_POINTS.every((item, index) => item.id === index + 1 && item.label && item.rule), "each content build point has an id, label, and rule");
assert(contentBuildPromptBlock({ sourceKind: "github", tweetText: "规则写了很多仍被无视。Star：587\n本地运行" }).includes("50 条") && contentBuildPromptBlock({ sourceKind: "github", tweetText: "规则写了很多仍被无视" }).includes("痛点钩子"), "content build prompt injects the 50 rules and suggested hooks");
assert(suggestHookTypes("在 AGENT.MD 写了很多规则，仍然被无视。本地运行，无需 API。", { sourceKind: "github" }).some((item) => item.id === "pain"), "repo hook suggestion notices a pain point in the source");
assert(repoVariantInstruction({ sourceKind: "github", tweetText: "规则仍被无视" }).includes("同一套事实"), "repo variants keep the same facts and only change the hook");
assert(buildMessages({ action: "recreate", settings: {}, context: { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts", tweetText: "README" } }).some((item) => item.content.includes("内容构建：按下面 50 条")), "GitHub recreate receives the 50 content-build rules");
assert(buildMessages({ action: "hook", settings: {}, context: { sourceKind: "github", tweetText: "规则仍被无视" } }).some((item) => item.content.includes("类型：钩子")), "GitHub hook generation asks for typed hooks");
assert(buildMessages({ action: "variants", settings: {}, context: { sourceKind: "github", tweetText: "规则仍被无视" } }).some((item) => item.content.includes("同一套事实")), "GitHub variants keep facts and change only the hook");
assert(auditContentBuild("今天分享一个仓库。\n先收藏。", { sourceKind: "github", url: "https://github.com/x-half/voice-clone-tts", tweetText: "README" }).checks.some((item) => item.id === 10 && !item.ok), "content audit flags a weak opener");
assert(auditContentBuild("规则写了很多仍被无视。\nRatchet 会在执行前检查命令。\n- 拦住 npm\n- 改用 pnpm\n- 本地运行\n\nGitHub：https://github.com/itsthecguy/ratchet", { sourceKind: "github", url: "https://github.com/itsthecguy/ratchet", tweetText: "规则仍被无视。本地运行。" }).checks.filter((item) => item.hard && !item.ok).length === 0, "a complete repo tweet passes the hard content-build checks");
assert(sidepanelHtml.includes('id="contentBuildBtn"') && sidepanelHtml.includes('id="contentBuildAuditBtn"') && sidepanelHtml.includes('id="contentBuildList"'), "side panel can generate and audit the 50 content-build points");
assert(findFormat("open-pain")?.item.label === "痛点开头" && findFormat("open-paid")?.item.label === "付费对照", "opening formats include the new hook types");
assert(readFileSync(new URL("../docs/content-build.md", import.meta.url), "utf8").includes("50. 多版本只换钩子"), "content-build notes list all 50 points");
assert(REPLY_QUALITY_POINTS.length === 25, "reply quality exposes 25 checks across the comment dimensions");
assert(replyInstruction().includes("只问一个") && replyInstruction().includes("【补充事实】"), "reply generation keeps the three labels and asks for one precise question");
assert(replyQualityPromptBlock({ tweetText: "先看评论", replyCount: 24 }).includes("合格评论") && replyQualityPromptBlock({ replyCount: 24 }).includes("评论已经不少"), "reply prompts inject the qualified-comment dimensions");
assert(buildMessages({ action: "reply", settings: {}, context: { tweetText: "先看评论再回复", replies: [{ text: "评论区已经有人补了数据" }] } }).some((item) => item.content.includes("合格评论") && item.content.includes("只问一个")), "reply drafts are generated from the reply-quality rules");
assert(buildMessages({ action: "reply", settings: {}, context: { tweetText: "先看评论再回复" } }).every((item) => !item.content.includes("内容构建：按下面 50 条")), "reply drafts do not inherit the post content-build block");
assert(auditReplyQuality("感谢分享。", { tweetText: "先看评论再决定回什么" }).checks.some((item) => item.id === 19 && !item.ok), "reply audit flags a courtesy opener");
assert(auditReplyQuality("先看评论再回复，关键是先对齐评论区已经补过的数据。", { tweetText: "把运营动作收回到当前帖：先看评论，再决定回什么、改什么、要不要收藏。", replies: [{ text: "如果评论区已经有人补充了数据，回复就不该再复读原帖。" }] }).checks.filter((item) => item.hard && !item.ok).length === 0, "a specific reply that adds a condition passes the hard reply checks");
assert(sidepanelHtml.includes('id="replyAuditBtn"') && sidepanelHtml.includes('id="replyAuditList"'), "side panel can audit reply drafts");
assert((sidepanelHtml.match(/评论自检/g) || []).length === 1, "reply audit appears once in the side panel");
assert(sidepanelHtml.indexOf('id="replyAuditBtn"') < sidepanelHtml.indexOf('id="pane-similar"') && sidepanelHtml.indexOf('id="replyAuditList"') < sidepanelHtml.indexOf('id="pane-similar"'), "reply audit stays in the replies pane");
assert(sidepanelHtml.indexOf('id="styleAuditBtn"') < sidepanelHtml.indexOf('id="contentBuildAuditBtn"') && !sidepanelHtml.slice(sidepanelHtml.indexOf('aria-label="草稿工具"'), sidepanelHtml.indexOf('id="publishGroup"')).includes("评论自检"), "draft tools do not include the reply audit button");
assert(auditReplyQuality("", { tweetText: "先看评论" }).empty === true && auditReplyQuality("", { tweetText: "先看评论" }).checks.length === 0, "empty reply audit does not list every check as failed");
assert(readFileSync(new URL("../docs/reply-quality.md", import.meta.url), "utf8").includes("对话潜力"), "reply-quality notes describe the conversation dimension");
assert(OPTIMIZE_POINTS.length === 100, "optimize list has 100 points");
assert(materialCompleteness({ tweetText: "正文", author: "作者", url: "https://x.com/a/status/1", metrics: { likes: "1" } }).ok, "complete material passes the completeness check");
assert(materialScore({ tweetText: "先看评论，再决定回什么。评论区已经补了 2 条数据。", author: "作者", url: "https://x.com/a", metrics: { likes: "3" }, replies: [{}] }) >= 50, "material score rewards complete useful posts");
assert(commentIntent("具体步骤怎么走？") === "提问", "comment intent detects questions");
assert(dedupePosts([{ url: "https://x.com/a/status/1", text: "一" }, { url: "https://x.com/a/status/1", text: "一" }]).length === 1, "search results drop duplicate urls");
assert(runOptimizeAudit({ context: { tweetText: "先看评论", author: "作者", url: "https://x.com/a", metrics: { likes: "1" }, pageKind: "status" } }).length === 100, "optimize audit returns all 100 points");
assert(sidepanelHtml.includes('id="optimizeAuditBtn"') && sidepanelHtml.includes('id="materialAuditBtn"'), "ops pane exposes the 100-point strengthen actions");
assert(buildMessages({ action: "analyze", settings: {}, context: { tweetText: "一条帖" } }).some((item) => item.content.includes("事实与观点分离") && item.content.includes("关键数据")), "analysis asks for separated facts and key data");
assert(readFileSync(new URL("../docs/optimize-100.md", import.meta.url), "utf8").includes("百项对照"), "optimize notes describe the 100-point audit");

const sidepanelSource = readFileSync(new URL("../src/sidepanel/sidepanel.js", import.meta.url), "utf8");
assert(!sidepanelSource.includes("option.dataset.style"), "voice presets no longer carry a writing style");
assert(
  !/style: els\.style\?\.value \|\| DEFAULT_STYLE,\s*\}\)/.test(sidepanelSource),
  "saving a voice preset does not store the current style"
);
assert(sidepanelSource.includes("persistWritingPrefs") && sidepanelSource.includes("migrateWritingSelection(settings)") && sidepanelSource.includes("pagehide"), "the side panel saves and restores the last style selection");
const storageSource = readFileSync(new URL("../src/lib/storage.js", import.meta.url), "utf8");
assert(storageSource.includes("migrateWritingSelection(saved)"), "settings restore the saved style before default format fields are applied");
assert(sourceReader.includes("octet-stream"), "binary repository files are not treated as readable source text");
assert(sourceReader.includes("AbortSignal.timeout(8000)"), "repository file reads time out instead of blocking the side panel");
const options = readFileSync(new URL("../src/options/options.js", import.meta.url), "utf8");
assert(!options.includes("innerHTML"), "options page does not assign innerHTML");

console.log("check.mjs ok");

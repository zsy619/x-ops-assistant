import { PROVIDER_PRESETS } from "../lib/defaults.js";
import { chatCompletion, generateImage } from "../lib/llm.js";
import { hasPageContent as contextHasPageContent, normalizePageContext as normalizeSharedContext, pageBodyText as sharedPageBodyText, samePageContext as sharedSamePageContext } from "../lib/context.js";
import { readSavedTemperature, temperatureForAction, usageLabel } from "../lib/generation.js";
import { backupSummary } from "./backup.js";
import { threadFillPlan } from "./thread.js";
import {
  classifyImageIntent,
  composeXImagePrompt,
  fallbackImageAlt,
  parseImagePlan,
  xImageSpec,
} from "../lib/image-prompt.js";
import { stripAiFlavor } from "../lib/ai-flavor.js";
import { buildMessages } from "../lib/prompts.js";
import { DEFAULT_FORMAT, DEFAULT_FORMAT_GROUP, FORMAT_GROUPS, formatHint, formatItems, migrateWritingSelection, resolveFormatSelection } from "../lib/formats.js";
import { DEFAULT_STYLE, STYLE_PRESETS, styleHint } from "../lib/styles.js";
import { auditDraft, auditSummary } from "../lib/style-audit.js";
import { auditContentBuild, contentBuildSummary, suggestHookTypes } from "../lib/content-build.js";
import { auditReplyQuality, replyQualitySummary } from "../lib/reply-quality.js";
import {
  classifySearchTags,
  commentIntent,
  dedupePosts,
  diagnoseNotes,
  draftQuality,
  expandSearchTerms,
  extractKeyData,
  highValueReplies,
  materialCompleteness,
  materialKind,
  materialScore,
  mediaRiskNotes,
  opsOverview,
  relationNotes,
  runOptimizeAudit,
  scoreComment,
  searchResearchNotes,
  splitMaterialSections,
  threadLogicNotes,
  usageSummary,
} from "../lib/optimize-100.js";
import { isReadableSourceUrl, sourceOriginPattern } from "../lib/source.js";
import { originFromBaseUrl } from "../lib/storage.js";
import { buildSearchQuery, parseReplyDrafts, parseSearchKeywords, xWeightedLength } from "../lib/drafts.js";
import { CATALOG_DOMAINS, catalogStats, filterCatalog } from "../lib/catalog.js";
import {
  PAGE_KIND_LABEL,
  X_SURFACES,
  angleGapNotes,
  authorProfileUrl,
  bookmarkTopics,
  buildSearchQueryWithOps,
  buildUtmUrl,
  classifyMention,
  conversationSearchQuery,
  draftLengthAdvice,
  engagementSnapshot,
  extractEntities,
  filterReplies,
  firstLineCheck,
  foldPreview,
  goldenWindowNotes,
  grokVerifyNotes,
  highBookmarkSignals,
  hookLibrary,
  invalidBookmarkUrls,
  ensureSourceTweetDraft,
  localPublishCheck,
  mediaAdvice,
  moneyScan,
  normalizeThreadNumbers,
  observeBaseline,
  overlapRatio,
  postingIntervalNotes,
  premiumNotes,
  publicMetricNotes,
  quoteSearchQuery,
  reusableSentences,
  reusableStructureNotes,
  safetyScan,
  shareLabel,
  sortReplies,
  splitLinksToFirstReply,
  splitThread,
  watchDiff,
} from "../lib/ops.js";

const VIEW_HINTS = {
  post: "改写后确认，再发送改写。",
  replies: "选一条评论草稿，确认后再发送。",
  similar: "可多选标签组合查询。搜索会新开结果页，当前材料不会被带走。",
  library: "素材可放进草稿，再复制或入库。",
  ops: "先本地检查，再决定要不要生成或发送。",
};


const PAGE_REQUIRED_HINT = "当前页没有可读正文。请打开已支持的来源页，或选中文字后点刷新。读不到正文时不会生成。";

const X_ONLY_BUTTON_IDS = [
  "bookmarkBtn",
  "genReplyBtn",
  "likeBtn",
  "repostBtn",
  "quoteFillBtn",
  "quoteSendBtn",
  "fillReplyBtn",
  "sendReplyBtn",
  "openAuthorBtn",
  "copyProfileBtn",
  "openRepostSourceBtn",
  "authorSearchBtn",
  "quoteSearchBtn",
  "conversationSearchBtn",
  "quoteBtn",
  "mentionScanBtn",
];

const PAGE_GATED_BUTTON_IDS = [
  "analyzeBtn",
  "recreateBtn",
  "contentBuildBtn",
  "bookmarkBtn",
  "genReplyBtn",
  "keywordBtn",
  "copyLinkBtn",
  "openAuthorBtn",
  "likeBtn",
  "repostBtn",
  "quoteFillBtn",
  "quoteSendBtn",
  "copyProfileBtn",
  "openRepostSourceBtn",
  "fillReplyBtn",
  "fillPostBtn",
  "sendReplyBtn",
  "sendPostBtn",
  "regenImageBtn",
  "authorSearchBtn",
  "quoteSearchBtn",
  "conversationSearchBtn",
  "compareDraftBtn",
  "saveSourceBtn",
  "watchBtn",
  "extractBtn",
  "shareBtn",
  "metricNoteBtn",
  "goldenWindowBtn",
  "mediaCheckBtn",
  "angleGapBtn",
  "angleGapOpsBtn",
  "angleGapSimilarBtn",
  "cashSearchBtn",
];

const ACTION_LABELS = {
  post: "写帖",
  reply: "生成评论",
  quote: "引用评语",
  rewrite: "改写",
  shorten: "缩短",
  thread: "扩成线程",
  check: "发布前检查",
  analyze: "分析",
  recreate: "二次创作",
  keywords: "生成搜索标签",
  translate: "翻译",
  hook: "生成钩子",
  headlines: "备选首句",
  digest: "评论摘要",
  faq: "提取 FAQ",
  dissent: "反对意见",
  facts: "补充事实",
  risk: "风险扫描",
  variants: "多版本",
  brand: "品牌口吻",
};

const PREVIEW_CONTEXT = {
  url: "https://x.com/example/status/1",
  pageKind: "status",
  author: "示例作者 @builder",
  handle: "@builder",
  tweetText: "把运营动作收回到当前帖：先看评论，再决定回什么、改什么、要不要收藏。",
  metrics: { replies: "12", reposts: "4", likes: "38", views: "2.1万", bookmarks: "26" },
  time: new Date(Date.now() - 22 * 60 * 1000).toISOString(),
  replies: [
    { author: "读者 A @reader", text: "如果评论区已经有人补充了数据，回复就不该再复读原帖。" },
    { author: "读者 B @notes", text: "同类帖搜索比盲目刷首页更省时间。具体步骤怎么走？" },
  ],
  replyCount: 2,
  keywords: ["当前帖运营", "评论区互动", "同类帖搜索", "侧栏工作流", "先看评论再回复"],
  searchResults: [
    { author: "同类作者 @peer", text: "侧栏里先跟踪当前帖，再决定要不要下场评论。", url: "https://x.com/peer/status/2" },
    { author: "同类作者 @ops", text: "先看评论再回复，比先改写更省时间。", url: "https://x.com/ops/status/3" },
    { author: "同类作者 @note", text: "当前帖工作流：先读现场，再决定互动。", url: "https://x.com/note/status/4" },
  ],
};

const els = {
  llmStatus: document.getElementById("llmStatus"),
  simpleToggle: document.getElementById("simpleToggle"),
  stepRefresh: document.getElementById("stepRefresh"),
  stepRewrite: document.getElementById("stepRewrite"),
  stepDraft: document.getElementById("stepDraft"),
  stepFill: document.getElementById("stepFill"),
  openOptions: document.getElementById("openOptions"),
  themeSwitch: document.getElementById("themeSwitch"),
  appVersion: document.getElementById("appVersion"),
  tabBar: document.getElementById("tabBar"),
  refreshContext: document.getElementById("refreshContext"),
  backToPost: document.getElementById("backToPost"),
  contextMeta: document.getElementById("contextMeta"),
  metrics: document.getElementById("metrics"),
  contextBody: document.getElementById("contextBody"),
  bookmarkBtn: document.getElementById("bookmarkBtn"),
  saveSourceBtn: document.getElementById("saveSourceBtn"),
  analyzeBtn: document.getElementById("analyzeBtn"),
  recreateBtn: document.getElementById("recreateBtn"),
  contentBuildBtn: document.getElementById("contentBuildBtn"),
  pipelineBtn: document.getElementById("pipelineBtn"),
  cancelGenerateBtn: document.getElementById("cancelGenerateBtn"),
  busyLockMeta: document.getElementById("busyLockMeta"),
  variantChips: document.getElementById("variantChips"),
  analysisPane: document.getElementById("analysisPane"),
  analysisToDraftBtn: document.getElementById("analysisToDraftBtn"),
  copyAnalysisBtn: document.getElementById("copyAnalysisBtn"),
  retryAttachBtn: document.getElementById("retryAttachBtn"),
  copyDraftRecoverBtn: document.getElementById("copyDraftRecoverBtn"),
  threadProgress: document.getElementById("threadProgress"),
  draftHistoryFilter: document.getElementById("draftHistoryFilter"),
  resetChecklistBtn: document.getElementById("resetChecklistBtn"),
  saveVoicePresetBtn: document.getElementById("saveVoicePresetBtn"),
  renameVoicePresetBtn: document.getElementById("renameVoicePresetBtn"),
  deleteVoicePresetBtn: document.getElementById("deleteVoicePresetBtn"),
  voicePresetName: document.getElementById("voicePresetName"),
  grantedOrigins: document.getElementById("grantedOrigins"),
  copyImagePromptBtn: document.getElementById("copyImagePromptBtn"),
  toggleApiKeyBtn: document.getElementById("toggleApiKeyBtn"),
  clearLocalDataBtn: document.getElementById("clearLocalDataBtn"),
  skipProofImageBtn: document.getElementById("skipProofImageBtn"),
  voicePreset: document.getElementById("voicePreset"),
  settingsImageModel: document.getElementById("settingsImageModel"),
  redrawImageBtn: document.getElementById("redrawImageBtn"),
  libraryStatusFilter: document.getElementById("libraryStatusFilter"),
  exportBackupBtn: document.getElementById("exportBackupBtn"),
  importBackupBtn: document.getElementById("importBackupBtn"),
  importBackupFile: document.getElementById("importBackupFile"),
  weeklyRecapBtn: document.getElementById("weeklyRecapBtn"),
  materialAuditBtn: document.getElementById("materialAuditBtn"),
  replyValueBtn: document.getElementById("replyValueBtn"),
  searchResearchBtn: document.getElementById("searchResearchBtn"),
  draftScoreBtn: document.getElementById("draftScoreBtn"),
  opsOverviewBtn: document.getElementById("opsOverviewBtn"),
  diagnoseBtn: document.getElementById("diagnoseBtn"),
  optimizeAuditBtn: document.getElementById("optimizeAuditBtn"),
  bookmarkSearchBtn: document.getElementById("bookmarkSearchBtn"),
  imageSearchBtn: document.getElementById("imageSearchBtn"),
  actionGrid: document.getElementById("actionGrid"),
  instruction: document.getElementById("instruction"),
  language: document.getElementById("language"),
  tone: document.getElementById("tone"),
  style: document.getElementById("style"),
  styleGroup: document.getElementById("styleGroup"),
  styleHint: document.getElementById("styleHint"),
  styleAuditBtn: document.getElementById("styleAuditBtn"),
  contentAuditBtn: document.getElementById("contentAuditBtn"),
  contentBuildAuditBtn: document.getElementById("contentBuildAuditBtn"),
  contentBuildList: document.getElementById("contentBuildList"),
  hookTypeChips: document.getElementById("hookTypeChips"),
  styleAuditList: document.getElementById("styleAuditList"),
  replyCount: document.getElementById("replyCount"),
  replyList: document.getElementById("replyList"),
  genReplyBtn: document.getElementById("genReplyBtn"),
  replyDrafts: document.getElementById("replyDrafts"),
  replyAuditBtn: document.getElementById("replyAuditBtn"),
  replyAuditList: document.getElementById("replyAuditList"),
  keywordBtn: document.getElementById("keywordBtn"),
  keywordChips: document.getElementById("keywordChips"),
  searchMode: document.getElementById("searchMode"),
  searchInput: document.getElementById("searchInput"),
  searchBtn: document.getElementById("searchBtn"),
  reloadSearch: document.getElementById("reloadSearch"),
  searchList: document.getElementById("searchList"),
  reloadBookmarks: document.getElementById("reloadBookmarks"),
  bookmarkList: document.getElementById("bookmarkList"),
  reloadLibrary: document.getElementById("reloadLibrary"),
  library: document.getElementById("library"),
  modelMeta: document.getElementById("modelMeta"),
  output: document.getElementById("output"),
  charCount: document.getElementById("charCount"),
  copyBtn: document.getElementById("copyBtn"),
  fillReplyBtn: document.getElementById("fillReplyBtn"),
  sendReplyBtn: document.getElementById("sendReplyBtn"),
  fillPostBtn: document.getElementById("fillPostBtn"),
  fillNextThreadBtn: document.getElementById("fillNextThreadBtn"),
  sendPostBtn: document.getElementById("sendPostBtn"),
  saveBtn: document.getElementById("saveBtn"),
  hint: document.getElementById("hint"),
  settingsOverlay: document.getElementById("settingsOverlay"),
  closeSettings: document.getElementById("closeSettings"),
  settingsProvider: document.getElementById("settingsProvider"),
  settingsBaseUrl: document.getElementById("settingsBaseUrl"),
  settingsApiKey: document.getElementById("settingsApiKey"),
  settingsModel: document.getElementById("settingsModel"),
  settingsTemperature: document.getElementById("settingsTemperature"),
  settingsPostLimit: document.getElementById("settingsPostLimit"),
  settingsSaveBtn: document.getElementById("settingsSaveBtn"),
  settingsTestBtn: document.getElementById("settingsTestBtn"),
  settingsStatus: document.getElementById("settingsStatus"),
  busyOverlay: document.getElementById("busyOverlay"),
  busyTitle: document.getElementById("busyTitle"),
  confirmOverlay: document.getElementById("confirmOverlay"),
  confirmTitle: document.getElementById("confirmTitle"),
  confirmBody: document.getElementById("confirmBody"),
  confirmCancel: document.getElementById("confirmCancel"),
  confirmOk: document.getElementById("confirmOk"),
  copyLinkBtn: document.getElementById("copyLinkBtn"),
  openAuthorBtn: document.getElementById("openAuthorBtn"),
  likeBtn: document.getElementById("likeBtn"),
  repostBtn: document.getElementById("repostBtn"),
  engageMeta: document.getElementById("engageMeta"),
  watchMeta: document.getElementById("watchMeta"),
  replyFilter: document.getElementById("replyFilter"),
  replySort: document.getElementById("replySort"),
  excludeInput: document.getElementById("excludeInput"),
  authorSearchBtn: document.getElementById("authorSearchBtn"),
  saveSearchBtn: document.getElementById("saveSearchBtn"),
  quoteSearchBtn: document.getElementById("quoteSearchBtn"),
  savedSearchChips: document.getElementById("savedSearchChips"),
  bookmarkFilter: document.getElementById("bookmarkFilter"),
  libraryFilter: document.getElementById("libraryFilter"),
  exportLibraryBtn: document.getElementById("exportLibraryBtn"),
  localCheckBtn: document.getElementById("localCheckBtn"),
  undoDraftBtn: document.getElementById("undoDraftBtn"),
  undoDraftBtnBar: document.getElementById("undoDraftBtnBar"),
  splitThreadBtn: document.getElementById("splitThreadBtn"),
  compareDraftBtn: document.getElementById("compareDraftBtn"),
  watchBtn: document.getElementById("watchBtn"),
  extractBtn: document.getElementById("extractBtn"),
  opsInsight: document.getElementById("opsInsight"),
  draftHistory: document.getElementById("draftHistory"),
  checklist: document.getElementById("checklist"),
  opsLog: document.getElementById("opsLog"),
  featureFilter: document.getElementById("featureFilter"),
  featureList: document.getElementById("featureList"),
  featureDomain: document.getElementById("featureDomain"),
  featureStatus: document.getElementById("featureStatus"),
  featureCount: document.getElementById("featureCount"),
  quoteFillBtn: document.getElementById("quoteFillBtn"),
  copyProfileBtn: document.getElementById("copyProfileBtn"),
  langInput: document.getElementById("langInput"),
  minFavesInput: document.getElementById("minFavesInput"),
  minRetweetsInput: document.getElementById("minRetweetsInput"),
  minRepliesInput: document.getElementById("minRepliesInput"),
  withinTimeInput: document.getElementById("withinTimeInput"),
  urlHostInput: document.getElementById("urlHostInput"),
  mentionInput: document.getElementById("mentionInput"),
  toHandleInput: document.getElementById("toHandleInput"),
  listInput: document.getElementById("listInput"),
  verifiedInput: document.getElementById("verifiedInput"),
  followsInput: document.getElementById("followsInput"),
  engagementInput: document.getElementById("engagementInput"),
  safeInput: document.getElementById("safeInput"),
  ownSearchBtn: document.getElementById("ownSearchBtn"),
  questionSearchBtn: document.getElementById("questionSearchBtn"),
  mentionScanBtn: document.getElementById("mentionScanBtn"),
  bookmarkStatusFilter: document.getElementById("bookmarkStatusFilter"),
  bookmarkTopicBtn: document.getElementById("bookmarkTopicBtn"),
  bookmarkSentenceBtn: document.getElementById("bookmarkSentenceBtn"),
  normalizeThreadBtn: document.getElementById("normalizeThreadBtn"),
  shareBtn: document.getElementById("shareBtn"),
  metricNoteBtn: document.getElementById("metricNoteBtn"),
  utmBtn: document.getElementById("utmBtn"),
  quoteSendBtn: document.getElementById("quoteSendBtn"),
  openRepostSourceBtn: document.getElementById("openRepostSourceBtn"),
  cashSearchBtn: document.getElementById("cashSearchBtn"),
  competitorSearchBtn: document.getElementById("competitorSearchBtn"),
  spacesSearchBtn: document.getElementById("spacesSearchBtn"),
  bookmarkSignalBtn: document.getElementById("bookmarkSignalBtn"),
  cleanBookmarkBtn: document.getElementById("cleanBookmarkBtn"),
  baselineBtn: document.getElementById("baselineBtn"),
  mediaCheckBtn: document.getElementById("mediaCheckBtn"),
  safetyScanBtn: document.getElementById("safetyScanBtn"),
  exportAnalysisBtn: document.getElementById("exportAnalysisBtn"),
  homePostsBtn: document.getElementById("homePostsBtn"),
  mentionQueueBtn: document.getElementById("mentionQueueBtn"),
  visiblePostList: document.getElementById("visiblePostList"),
  setupBanner: document.getElementById("setupBanner"),
  setupBannerBtn: document.getElementById("setupBannerBtn"),
  snackbar: document.getElementById("snackbar"),
  sinceInput: document.getElementById("sinceInput"),
  untilInput: document.getElementById("untilInput"),
  replyFilterSearch: document.getElementById("replyFilterSearch"),
  mediaFilterSearch: document.getElementById("mediaFilterSearch"),
  conversationSearchBtn: document.getElementById("conversationSearchBtn"),
  advancedSearchBtn: document.getElementById("advancedSearchBtn"),
  searchTabMode: document.getElementById("searchTabMode"),
  libraryTagInput: document.getElementById("libraryTagInput"),
  importLibraryBtn: document.getElementById("importLibraryBtn"),
  importLibraryFile: document.getElementById("importLibraryFile"),
  exportBookmarksBtn: document.getElementById("exportBookmarksBtn"),
  importBookmarksBtn: document.getElementById("importBookmarksBtn"),
  importBookmarksFile: document.getElementById("importBookmarksFile"),
  lengthAdviceBtn: document.getElementById("lengthAdviceBtn"),
  exportWatchBtn: document.getElementById("exportWatchBtn"),
  surfaceGrid: document.getElementById("surfaceGrid"),
  foldPreviewBtn: document.getElementById("foldPreviewBtn"),
  splitLinkBtn: document.getElementById("splitLinkBtn"),
  firstLineBtn: document.getElementById("firstLineBtn"),
  structureBtn: document.getElementById("structureBtn"),
  angleGapBtn: document.getElementById("angleGapBtn"),
  hookLibraryBtn: document.getElementById("hookLibraryBtn"),
  foldPreviewOpsBtn: document.getElementById("foldPreviewOpsBtn"),
  splitLinkOpsBtn: document.getElementById("splitLinkOpsBtn"),
  firstLineOpsBtn: document.getElementById("firstLineOpsBtn"),
  structureOpsBtn: document.getElementById("structureOpsBtn"),
  goldenWindowBtn: document.getElementById("goldenWindowBtn"),
  intervalBtn: document.getElementById("intervalBtn"),
  angleGapOpsBtn: document.getElementById("angleGapOpsBtn"),
  angleGapSimilarBtn: document.getElementById("angleGapSimilarBtn"),
  foldPreview: document.getElementById("foldPreview"),
  foldMeta: document.getElementById("foldMeta"),
  foldMobile: document.getElementById("foldMobile"),
  foldDesktop: document.getElementById("foldDesktop"),
  firstReplyMeta: document.getElementById("firstReplyMeta"),
  copyFirstReplyBtn: document.getElementById("copyFirstReplyBtn"),
  fillFirstReplyBtn: document.getElementById("fillFirstReplyBtn"),
  commandOverlay: document.getElementById("commandOverlay"),
  commandInput: document.getElementById("commandInput"),
  commandList: document.getElementById("commandList"),
  closeCommand: document.getElementById("closeCommand"),
  composer: document.getElementById("composer"),
  composerResize: document.getElementById("composerResize"),
  draftMedia: document.getElementById("draftMedia"),
  draftImageList: document.getElementById("draftImageList"),
  draftImageCount: document.getElementById("draftImageCount"),
  imageCount: document.getElementById("imageCount"),
  draftImageAlt: document.getElementById("draftImageAlt"),
  regenImageBtn: document.getElementById("regenImageBtn"),
  downloadImageBtn: document.getElementById("downloadImageBtn"),
  copyImageAltBtn: document.getElementById("copyImageAltBtn"),
  imagePreview: document.getElementById("imagePreview"),
  imagePreviewImg: document.getElementById("imagePreviewImg"),
  imagePreviewMeta: document.getElementById("imagePreviewMeta"),
  closeImagePreview: document.getElementById("closeImagePreview"),
  prevImagePreview: document.getElementById("prevImagePreview"),
  nextImagePreview: document.getElementById("nextImagePreview"),
};

let currentContext = null;
let busy = false;
let busyDepth = 0;
let contentFrozen = false;
let lockedGenerationContext = null;
let lockedPostTabId = null;
let postTabId = null;
let sourceTabId = null;
let refreshGeneration = 0;
let preserveSourceUntil = 0;
let searchTabId = null;
let confirmResolver = null;
let aiKeywords = [];
let selectedKeywords = [];
let searchMode = "and";
let searchInputManual = false;
let keywordCacheKey = "";
let keywordRequestId = 0;
let draftUndoStack = [];
let replyFilterText = "";
let replySortMode = "default";
let libraryFilterText = "";
let bookmarkFilterText = "";
let lastWatch = null;
let searchTab = "live";
let postLimit = 280;
let lastSearchResults = [];
let firstReplyDraft = "";
let lastPostAt = "";
let userComposerHeight = 0;
let resizingComposer = false;
let draftImageState = null;
let imagePreviewIndex = 0;
let generationAbort = null;
let threadFillIndex = 0;
let threadFillStarted = false;
let lastAttachMode = "post";
let lastImagePlan = null;
let lastImagePrompts = [];
let storedApiKey = "";
let lastDialogTrigger = null;
let draftHistoryFilterText = "";
let lastSuccessfulContext = null;
let lockedImageIndexes = new Set();
const previewMode = !globalThis.chrome?.runtime?.sendMessage;
const CHECKLIST_ITEMS = [
  ["read", "读完当前材料和评论"],
  ["engage", "看过互动率和实体"],
  ["draft", "写出并本地检查草稿"],
  ["search", "搜过同类帖"],
  ["save", "把可用句子入库"],
  ["mentions", "处理待回复提及"],
  ["preflight", "做过折叠和首行检查"],
];
const THEME_KEY = "xops.theme";
const PREFS_KEY = "xops.preview.prefs";
const COMPOSER_HEIGHT_KEY = "xops.composerHeight";
const IMAGE_COUNT_KEY = "xops.imageCount";
const COMPOSER_MIN_HEIGHT = 168;
const COMPOSER_KEEP_ABOVE = 280;

async function init() {
  bindEvents();
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (sender?.id && sender.id !== chrome.runtime.id) return;
    if (message?.type !== "PAGE_CONTEXT_UPDATED") return;
    if (isContentLocked()) return;
    const tabId = sender.tab?.id;
    const payload = message.payload || {};
    const expectedRev = chrome.runtime.getManifest().version;
    if (payload.rev && payload.rev !== expectedRev) {
      setHint("页面脚本版本落后，请刷新当前页后再试。", true);
      return;
    }
    if (tabId && sender.tab?.active === false) return;
    if (shouldPreserveSource() && (payload.sourceKind === "x" || isXUrl(payload.url))) return;
    if (payload.pageKind === "search" && tabId) {
      searchTabId = tabId;
      if (payload.searchResults?.length) {
        lastSearchResults = payload.searchResults;
        renderSearchResults(payload.searchResults);
      }
      if (payload.query && !els.searchInput.value) els.searchInput.value = payload.query;
      updateBackToPost();
      if ((currentContext?.sourceKind && currentContext.sourceKind !== "x") || (postTabId && tabId !== postTabId)) return;
    }
    if (payload.sourceKind && payload.sourceKind !== "x") {
      if (sourceTabId && tabId && tabId !== sourceTabId) return;
      if (tabId) sourceTabId = tabId;
      if (!payload.tweetText && currentContext?.tweetText && samePageContext(payload, currentContext)) return;
      applyContext(payload);
      return;
    }
    if (currentContext?.sourceKind && currentContext.sourceKind !== "x" && tabId && tabId !== sourceTabId) return;
    if (postTabId && tabId && tabId !== postTabId && payload.pageKind !== "status" && payload.pageKind !== "article") return;
    if (tabId && (payload.pageKind === "status" || payload.pageKind === "article" || !postTabId)) postTabId = tabId;
    if (tabId) sourceTabId = tabId;
    if (!payload.tweetText && currentContext?.tweetText && samePageContext(payload, currentContext)) return;
    applyContext(payload);
  });
  chrome.tabs.onActivated.addListener((info) => {
    if (isContentLocked()) return;
    if (shouldPreserveSource()) {
      chrome.tabs.get(info.tabId).then((tab) => {
        if (!tab?.id || isXUrl(tab.url)) return;
        refreshContext().catch(() => {});
      }).catch(() => {});
      return;
    }
    if (searchTabId && info?.tabId === searchTabId && currentContext?.sourceKind && currentContext.sourceKind !== "x") return;
    refreshContext().catch(() => {});
  });
  chrome.tabs.onUpdated.addListener((tabId, info) => {
    if (isContentLocked()) return;
    if (info.status !== "complete") return;
    if (shouldPreserveSource()) {
      chrome.tabs.get(tabId).then((tab) => {
        if (!tab?.id || isXUrl(tab.url)) return;
        if (!tab.active && tabId !== sourceTabId) return;
        refreshContext().catch(() => {});
      }).catch(() => {});
      return;
    }
    if (tabId === searchTabId && currentContext?.sourceKind && currentContext.sourceKind !== "x") {
      reloadSearchResults().catch(() => {});
      return;
    }
    if (tabId === postTabId || tabId === sourceTabId || tabId === searchTabId) {
      refreshContext().catch(() => {});
    }
  });
  await loadTheme();
  await loadComposerHeight();
  bindComposerResize();
  bindFoldPreviewLayout();
  await loadImageCount();
  bindImageCount();
  bindImagePreview();
  showVersion();
  await refreshSettings();
  await refreshContext();
  await restoreWatch();
  if (currentContext?.pageKind || currentContext?.tweetText || currentContext?.pageText) {
    renderContext(currentContext);
  }
  syncPageActionState();
  await renderLibrary();
  await renderBookmarks();
  await renderOpsHome();
  lastPostAt = previewMode ? "" : await send("GET_LAST_POST_AT");
  updateViewChrome("post");
}

function bindPreview() {
  bindTabs();
  bindSettingsDialog();
  bindConfirmDialog();
  bindChrome();
  bindWorkspace();
  els.output.addEventListener("input", updateCharCount);
  els.regenImageBtn?.addEventListener("click", () => runSafe(() => generateDraftImage(els.output.value)));
  els.downloadImageBtn?.addEventListener("click", downloadDraftImage);
  els.copyImageAltBtn?.addEventListener("click", () => runSafe(copyDraftImageAlt));
  els.instruction.addEventListener("change", persistWritingPrefs);
  els.language.addEventListener("change", persistWritingPrefs);
  els.tone.addEventListener("change", persistWritingPrefs);
  bindStyleUi();
  bindWritingPrefsMemory();
  showVersion();
}

function bindEvents() {
  bindTabs();
  bindSettingsDialog();
  bindConfirmDialog();
  bindChrome();
  bindWorkspace();
  els.regenImageBtn?.addEventListener("click", () => runSafe(() => generateDraftImage(els.output.value)));
  els.redrawImageBtn?.addEventListener("click", () => runSafe(() => generateDraftImage(els.output.value, { redrawIndex: imagePreviewIndex })));
  els.cancelGenerateBtn?.addEventListener("click", cancelGeneration);
  els.pipelineBtn?.addEventListener("click", () => runSafe(() => generate("variants")));
  els.downloadImageBtn?.addEventListener("click", downloadDraftImage);
  els.copyImageAltBtn?.addEventListener("click", () => runSafe(copyDraftImageAlt));
  els.voicePreset?.addEventListener("change", applyVoicePreset);
  els.libraryStatusFilter?.addEventListener("change", () => runSafe(renderLibrary));
  els.exportBackupBtn?.addEventListener("click", () => runSafe(exportFullBackup));
  els.importBackupBtn?.addEventListener("click", () => els.importBackupFile?.click());
  els.importBackupFile?.addEventListener("change", () => runSafe(importFullBackup));
  els.weeklyRecapBtn?.addEventListener("click", () => runSafe(showWeeklyRecap));
  els.bookmarkSearchBtn?.addEventListener("click", () => {
    if (els.minFavesInput) els.minFavesInput.value = els.minFavesInput.value || "50";
    runSafe(searchSimilar);
  });
  els.imageSearchBtn?.addEventListener("click", () => {
    if (els.mediaFilterSearch) els.mediaFilterSearch.value = "images";
    runSafe(searchSimilar);
  });
  els.instruction.addEventListener("change", () => runSafe(persistWritingPrefs));
  els.language.addEventListener("change", () => runSafe(persistWritingPrefs));
  els.tone.addEventListener("change", () => runSafe(persistWritingPrefs));
  bindStyleUi();
  bindWritingPrefsMemory();
}

function bindWorkspace() {
  els.refreshContext.addEventListener("click", () => {
    if (isContentLocked()) return;
    if (previewMode) {
      applyContext(PREVIEW_CONTEXT);
      setQuickStep(2);
      setHint("已刷新当前帖。");
      return;
    }
    runSafe(() => refreshContext({ interactive: true }));
  });
  els.backToPost.addEventListener("click", () => runSafe(backToPost));
  els.contextBody.addEventListener("click", () => {
    if (String(window.getSelection?.() || "").trim()) return;
    els.contextBody.classList.toggle("expanded");
  });
  els.reloadLibrary.addEventListener("click", () => runSafe(renderLibrary));
  els.reloadBookmarks.addEventListener("click", () => runSafe(renderBookmarks));
  els.copyBtn.addEventListener("click", () => runSafe(copyOutput));
  els.fillReplyBtn.addEventListener("click", () => runSafe(() => fillComposer("reply")));
  els.fillPostBtn.addEventListener("click", () => runSafe(() => fillComposer("post")));
  els.fillNextThreadBtn?.addEventListener("click", () => runSafe(() => fillComposer("post", { nextThread: true })));
  els.analysisToDraftBtn?.addEventListener("click", () => runSafe(writeAnalysisAsDraft));
  els.skipProofImageBtn?.addEventListener("click", skipProofImages);
  els.sendReplyBtn.addEventListener("click", () => runSafe(() => sendDraft("reply")));
  els.sendPostBtn.addEventListener("click", () => runSafe(() => sendDraft("post")));
  els.saveBtn.addEventListener("click", () => runSafe(saveOutput));
  els.bookmarkBtn.addEventListener("click", () => runSafe(bookmarkCurrent));
  els.saveSourceBtn?.addEventListener("click", () => runSafe(saveCurrentMaterial));
  els.analyzeBtn.addEventListener("click", () => runSafe(() => generate("analyze")));
  els.recreateBtn.addEventListener("click", () => runSafe(() => generate("recreate")));
  els.contentBuildBtn?.addEventListener("click", () => runSafe(generateContentBuildDraft));
  els.genReplyBtn.addEventListener("click", () => runSafe(() => generate("reply")));
  els.replyAuditBtn?.addEventListener("click", () => renderReplyAudit());
  els.keywordBtn.addEventListener("click", () => runSafe(extractKeywords));
  els.searchBtn.addEventListener("click", () => runSafe(searchSimilar));
  els.reloadSearch.addEventListener("click", () => runSafe(reloadSearchResults));
  els.searchMode?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-search-mode]");
    if (button) setSearchMode(button.dataset.searchMode);
  });
  els.searchTabMode?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-search-tab]");
    if (!button) return;
    searchTab = button.dataset.searchTab === "top" ? "top" : "live";
    els.searchTabMode.querySelectorAll("button[data-search-tab]").forEach((item) => {
      item.classList.toggle("active", item === button);
    });
  });
  els.searchInput.addEventListener("input", () => {
    searchInputManual = true;
  });
  els.searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      runSafe(searchSimilar);
    }
  });
  els.output.addEventListener("input", updateCharCount);
  document.querySelector('[data-pane="post"]')?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (button) runSafe(() => generate(button.dataset.action));
  });
  document.querySelector('[data-pane="replies"]')?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (button) runSafe(() => generate(button.dataset.action));
  });
  els.copyLinkBtn?.addEventListener("click", () => runSafe(copyCurrentLink));
  els.openAuthorBtn?.addEventListener("click", () => runSafe(openAuthorProfile));
  els.likeBtn?.addEventListener("click", () => runSafe(() => engageCurrent("like")));
  els.repostBtn?.addEventListener("click", () => runSafe(() => engageCurrent("repost")));
  els.quoteFillBtn?.addEventListener("click", () => runSafe(fillQuote));
  els.quoteSendBtn?.addEventListener("click", () => runSafe(sendQuote));
  els.openRepostSourceBtn?.addEventListener("click", () => runSafe(openRepostSource));
  els.copyProfileBtn?.addEventListener("click", () => runSafe(copyProfileLink));
  els.replyFilter?.addEventListener("input", () => {
    replyFilterText = els.replyFilter.value;
    renderReplies(currentContext?.replies || []);
  });
  els.replySort?.addEventListener("change", () => {
    replySortMode = els.replySort.value;
    renderReplies(currentContext?.replies || []);
  });
  els.authorSearchBtn?.addEventListener("click", () => runSafe(searchAuthorPosts));
  els.ownSearchBtn?.addEventListener("click", () => runSafe(searchOwnPosts));
  els.questionSearchBtn?.addEventListener("click", () => runSafe(searchQuestionPosts));
  els.cashSearchBtn?.addEventListener("click", () => runSafe(searchCashTag));
  els.competitorSearchBtn?.addEventListener("click", () => runSafe(searchCompetitor));
  els.spacesSearchBtn?.addEventListener("click", () => runSafe(searchSpaces));
  els.bookmarkSignalBtn?.addEventListener("click", () => runSafe(showBookmarkSignals));
  els.cleanBookmarkBtn?.addEventListener("click", () => runSafe(cleanInvalidBookmarks));
  els.baselineBtn?.addEventListener("click", () => runSafe(showBaseline));
  els.mediaCheckBtn?.addEventListener("click", showMediaCheck);
  els.safetyScanBtn?.addEventListener("click", showSafetyScan);
  els.exportAnalysisBtn?.addEventListener("click", () => runSafe(exportAnalysis));
  els.homePostsBtn?.addEventListener("click", showVisiblePosts);
  els.mentionQueueBtn?.addEventListener("click", () => runSafe(queueMentions));
  els.mentionScanBtn?.addEventListener("click", scanMentions);
  els.bookmarkStatusFilter?.addEventListener("change", () => runSafe(renderBookmarks));
  els.bookmarkTopicBtn?.addEventListener("click", () => runSafe(showBookmarkTopics));
  els.bookmarkSentenceBtn?.addEventListener("click", () => runSafe(showBookmarkSentences));
  els.normalizeThreadBtn?.addEventListener("click", normalizeDraftThread);
  els.shareBtn?.addEventListener("click", showEngagementShares);
  els.metricNoteBtn?.addEventListener("click", showMetricNotes);
  els.utmBtn?.addEventListener("click", applyUtmToDraft);
  els.setupBannerBtn?.addEventListener("click", () => runSafe(openSettingsDialog));
  els.saveSearchBtn?.addEventListener("click", () => runSafe(saveCurrentSearch));
  els.quoteSearchBtn?.addEventListener("click", () => runSafe(searchQuoteDiscussion));
  els.conversationSearchBtn?.addEventListener("click", () => runSafe(searchConversation));
  els.advancedSearchBtn?.addEventListener("click", () => runSafe(() => openUrl(X_SURFACES.advancedSearch)));
  els.libraryFilter?.addEventListener("input", () => {
    libraryFilterText = els.libraryFilter.value;
    runSafe(renderLibrary);
  });
  els.bookmarkFilter?.addEventListener("input", () => {
    bookmarkFilterText = els.bookmarkFilter.value;
    runSafe(renderBookmarks);
  });
  els.exportLibraryBtn?.addEventListener("click", () => runSafe(exportLibrary));
  els.importLibraryBtn?.addEventListener("click", () => els.importLibraryFile?.click());
  els.importLibraryFile?.addEventListener("change", () => runSafe(importLibraryFile));
  els.exportBookmarksBtn?.addEventListener("click", () => runSafe(exportBookmarks));
  els.importBookmarksBtn?.addEventListener("click", () => els.importBookmarksFile?.click());
  els.importBookmarksFile?.addEventListener("change", () => runSafe(importBookmarksFile));
  els.localCheckBtn?.addEventListener("click", runLocalCheck);
  els.materialAuditBtn?.addEventListener("click", () => runSafe(showMaterialAudit));
  els.replyValueBtn?.addEventListener("click", showReplyValue);
  els.searchResearchBtn?.addEventListener("click", showSearchResearch);
  els.draftScoreBtn?.addEventListener("click", showDraftScore);
  els.opsOverviewBtn?.addEventListener("click", () => runSafe(showOpsOverview));
  els.diagnoseBtn?.addEventListener("click", () => runSafe(showDiagnose));
  els.optimizeAuditBtn?.addEventListener("click", () => runSafe(showOptimizeAudit));
  els.undoDraftBtn?.addEventListener("click", undoDraft);
  els.undoDraftBtnBar?.addEventListener("click", undoDraft);
  els.splitThreadBtn?.addEventListener("click", showThreadCards);
  els.compareDraftBtn?.addEventListener("click", compareDraft);
  els.watchBtn?.addEventListener("click", () => runSafe(saveWatchNow));
  els.extractBtn?.addEventListener("click", showEntities);
  els.lengthAdviceBtn?.addEventListener("click", showLengthAdvice);
  els.foldPreviewBtn?.addEventListener("click", showFoldPreview);
  els.foldPreviewOpsBtn?.addEventListener("click", showFoldPreview);
  els.splitLinkBtn?.addEventListener("click", splitDraftLinks);
  els.splitLinkOpsBtn?.addEventListener("click", splitDraftLinks);
  els.firstLineBtn?.addEventListener("click", showFirstLineCheck);
  els.firstLineOpsBtn?.addEventListener("click", showFirstLineCheck);
  els.structureBtn?.addEventListener("click", showStructureCheck);
  els.structureOpsBtn?.addEventListener("click", showStructureCheck);
  els.angleGapBtn?.addEventListener("click", showAngleGap);
  els.angleGapOpsBtn?.addEventListener("click", showAngleGap);
  els.angleGapSimilarBtn?.addEventListener("click", showAngleGap);
  els.hookLibraryBtn?.addEventListener("click", () => runSafe(showHookLibrary));
  els.goldenWindowBtn?.addEventListener("click", () => runSafe(showGoldenWindow));
  els.intervalBtn?.addEventListener("click", () => runSafe(showPostingInterval));
  els.copyFirstReplyBtn?.addEventListener("click", () => runSafe(copyFirstReply));
  els.fillFirstReplyBtn?.addEventListener("click", () => runSafe(fillFirstReply));
  els.closeCommand?.addEventListener("click", closeCommandPalette);
  els.commandOverlay?.addEventListener("click", (event) => {
    if (event.target === els.commandOverlay) closeCommandPalette();
  });
  els.commandInput?.addEventListener("input", renderCommandList);
  els.commandInput?.addEventListener("keydown", onCommandPaletteKey);
  els.toggleApiKeyBtn?.addEventListener("click", toggleApiKeyVisibility);
  bindMaskedApiKeyInput(els.settingsApiKey);
  els.clearLocalDataBtn?.addEventListener("click", () => runSafe(clearLocalData));
  els.copyImagePromptBtn?.addEventListener("click", () => runSafe(copyDraftImagePrompt));
  els.copyAnalysisBtn?.addEventListener("click", () => runSafe(copyAnalysisText));
  els.retryAttachBtn?.addEventListener("click", () => runSafe(retryAttachImages));
  els.copyDraftRecoverBtn?.addEventListener("click", () => runSafe(copyOutput));
  els.draftHistoryFilter?.addEventListener("input", () => {
    draftHistoryFilterText = els.draftHistoryFilter.value;
    runSafe(renderDraftHistory);
  });
  els.resetChecklistBtn?.addEventListener("click", () => runSafe(resetChecklist));
  els.saveVoicePresetBtn?.addEventListener("click", () => runSafe(saveCurrentVoicePreset));
  els.renameVoicePresetBtn?.addEventListener("click", () => runSafe(renameCurrentVoicePreset));
  els.deleteVoicePresetBtn?.addEventListener("click", () => runSafe(deleteCurrentVoicePreset));
  els.commandOverlay?.addEventListener("keydown", (event) => trapDialogFocus(els.commandOverlay, event));
  els.exportWatchBtn?.addEventListener("click", () => runSafe(exportWatchLog));
  els.surfaceGrid?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-surface]");
    if (button) runSafe(() => openUrl(X_SURFACES[button.dataset.surface]));
  });
  els.featureFilter?.addEventListener("input", renderFeatureCatalog);
  els.featureDomain?.addEventListener("change", renderFeatureCatalog);
  els.featureStatus?.addEventListener("change", renderFeatureCatalog);
  els.tabBar?.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = [...els.tabBar.querySelectorAll("button[data-tab]")];
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const next =
      event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].focus();
    tabs[next].click();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (els.imagePreview && !els.imagePreview.hidden) closeImagePreview();
      else if (!els.confirmOverlay.hidden) finishConfirm(false);
      else if (els.commandOverlay && !els.commandOverlay.hidden) closeCommandPalette();
      else if (!els.settingsOverlay.hidden) els.settingsOverlay.hidden = true;
    }
    if (els.imagePreview && !els.imagePreview.hidden && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      stepImagePreview(event.key === "ArrowRight" ? 1 : -1);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (!(event.metaKey || event.ctrlKey)) return;
    if (event.key === "Enter") {
      event.preventDefault();
      runSafe(searchSimilar);
    }
    if (event.key.toLowerCase() === "g") {
      event.preventDefault();
      runSafe(() => generate("recreate"));
    }
    if (event.key.toLowerCase() === "r") {
      event.preventDefault();
      if (isContentLocked()) return;
      if (previewMode) applyContext(PREVIEW_CONTEXT);
      else runSafe(() => refreshContext({ interactive: true }));
    }
    if (event.key.toLowerCase() === "c" && document.activeElement === els.output) {
      runSafe(copyOutput);
    }
    if (event.key.toLowerCase() === "k") {
      event.preventDefault();
      openCommandPalette();
    }
  });
}

const SIMPLE_KEY = "xops.simpleUi";

function markAdvancedControls() {
  const selectors = [
    ".more-actions",
    "#pane-post .tool-group",
    "#pane-replies .tool-card",
    "#pane-similar .chip-actions",
    "#pane-similar .search-action-groups",
    "#pane-similar .advanced-filters",
    "#pane-library .chip-actions",
    "#pane-ops .tool-card",
    ".prefs-row",
  ];
  document.querySelectorAll(selectors.join(",")).forEach((node) => node.classList.add("is-advanced"));
  document.getElementById("voicePreset")?.closest(".field")?.classList.add("is-advanced");
  document.getElementById("voicePresetName")?.closest(".field")?.classList.add("is-advanced");
  document.querySelector('[aria-label="口吻预设操作"]')?.classList.add("is-advanced");
  document.getElementById("pipelineBtn")?.classList.add("is-advanced");
}

function applyButtonHints() {
  const hints = {
    stepRefresh: "读取当前页面正文",
    stepRewrite: "把当前材料改成可发的 X 草稿",
    stepDraft: "跳到草稿，先看再发",
    stepFill: "把草稿写入 X 发帖框",
    recreateBtn: "主操作：改写成 X",
    refreshContext: "重新读取当前页",
    fillPostBtn: "写入发帖框，不直接发送",
    sendPostBtn: "确认后发送",
    simpleToggle: "切换简洁模式和全部功能",
    openOptions: "打开设置",
    closeSettings: "关闭设置",
    closeCommand: "关闭命令面板",
    saveSourceBtn: "把当前正文存进素材库",
    copyBtn: "复制草稿",
    undoDraftBtnBar: "回到上一版草稿和配图",
  };
  for (const [id, hint] of Object.entries(hints)) {
    document.getElementById(id)?.setAttribute("title", hint);
  }
  document.querySelectorAll("button").forEach((button) => {
    if (!button.title && button.textContent.trim()) button.title = button.textContent.trim();
  });
}

async function loadSimpleMode() {
  let stored = "1";
  try {
    stored = previewMode
      ? localStorage.getItem(SIMPLE_KEY) || "1"
      : (await chrome.storage.local.get(SIMPLE_KEY))[SIMPLE_KEY] ?? "1";
  } catch {
    stored = "1";
  }
  applySimpleMode(stored !== "0");
}

async function saveSimpleMode(enabled) {
  applySimpleMode(enabled);
  if (previewMode) localStorage.setItem(SIMPLE_KEY, enabled ? "1" : "0");
  else await chrome.storage.local.set({ [SIMPLE_KEY]: enabled ? "1" : "0" });
}

function applySimpleMode(enabled) {
  document.body.dataset.simple = enabled ? "1" : "0";
  if (els.simpleToggle) {
    els.simpleToggle.textContent = enabled ? "全部功能" : "简洁模式";
    els.simpleToggle.setAttribute("aria-pressed", enabled ? "true" : "false");
  }
  syncButtonGroups();
}

function setQuickStep(step) {
  const current = Math.min(4, Math.max(1, Number(step) || 1));
  document.querySelectorAll("#quickSteps [data-step]").forEach((button) => {
    const value = Number(button.dataset.step);
    button.classList.toggle("is-done", value < current);
    if (value === current) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
}

function bindChrome() {
  els.themeSwitch?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-theme-choice]");
    if (button) saveTheme(button.dataset.themeChoice);
  });
  els.llmStatus?.addEventListener("click", () => openSettingsDialog());
  els.simpleToggle?.addEventListener("click", () => runSafe(() => saveSimpleMode(document.body.dataset.simple !== "1")));
  els.stepRefresh?.addEventListener("click", () => runSafe(() => refreshContext({ interactive: true })));
  els.stepRewrite?.addEventListener("click", () => runSafe(() => generate("recreate")));
  els.stepDraft?.addEventListener("click", () => {
    setQuickStep(3);
    document.getElementById("output")?.focus();
  });
  els.stepFill?.addEventListener("click", () => runSafe(() => fillComposer(document.body.dataset.view === "replies" ? "reply" : "post")));
  setQuickStep(1);
  markAdvancedControls();
  applyButtonHints();
  loadSimpleMode();
}

async function loadTheme() {
  let mode = "system";
  try {
    if (previewMode) mode = localStorage.getItem(THEME_KEY) || "system";
    else mode = (await chrome.storage.local.get(THEME_KEY))[THEME_KEY] || "system";
  } catch {
    mode = "system";
  }
  applyTheme(mode);
}

async function saveTheme(mode) {
  applyTheme(mode);
  if (previewMode) localStorage.setItem(THEME_KEY, mode);
  else await chrome.storage.local.set({ [THEME_KEY]: mode });
}

function composerMaxHeight() {
  return Math.max(COMPOSER_MIN_HEIGHT, window.innerHeight - COMPOSER_KEEP_ABOVE);
}

function clampComposerHeight(value) {
  if (value === null || value === undefined || value === "") return null;
  const height = Number(value);
  if (!Number.isFinite(height) || height <= 0) return null;
  return Math.min(composerMaxHeight(), Math.max(COMPOSER_MIN_HEIGHT, Math.round(height)));
}

function applyComposerHeight(height) {
  if (!els.composer) return;
  const next = clampComposerHeight(height);
  if (!next) {
    els.composer.classList.remove("is-sized");
    els.composer.style.removeProperty("--composer-height");
    return;
  }
  els.composer.classList.add("is-sized");
  els.composer.style.setProperty("--composer-height", `${next}px`);
  if (els.composerResize) {
    els.composerResize.setAttribute("aria-valuemin", String(COMPOSER_MIN_HEIGHT));
    els.composerResize.setAttribute("aria-valuemax", String(composerMaxHeight()));
    els.composerResize.setAttribute("aria-valuenow", String(next));
  }
}

async function loadComposerHeight() {
  let stored = null;
  try {
    stored = previewMode
      ? localStorage.getItem(COMPOSER_HEIGHT_KEY)
      : (await chrome.storage.local.get(COMPOSER_HEIGHT_KEY))[COMPOSER_HEIGHT_KEY];
  } catch {
    stored = null;
  }
    userComposerHeight = clampComposerHeight(stored) || 0;
    applyComposerHeight(stored);
    fitDraftHeight();
}

async function saveComposerHeight(height) {
  const next = clampComposerHeight(height);
  if (!next) return;
  userComposerHeight = next;
  applyComposerHeight(next);
  if (previewMode) localStorage.setItem(COMPOSER_HEIGHT_KEY, String(next));
  else await chrome.storage.local.set({ [COMPOSER_HEIGHT_KEY]: next });
}

function fitDraftHeight() {
  if (!els.output || !els.composer || resizingComposer) return;
  const textarea = els.output;
  els.composer.classList.remove("is-sized");
  els.composer.style.removeProperty("--composer-height");
  textarea.style.height = "auto";
  const minText = textarea.value.trim() ? 72 : 48;
  textarea.style.height = `${Math.max(minText, textarea.scrollHeight)}px`;
  const scroll = els.composer.querySelector(".composer-scroll");
  const natural = Math.ceil(
    scroll
      ? els.composer.scrollHeight - scroll.clientHeight + scroll.scrollHeight
      : els.composer.scrollHeight
  );
  const emptyCap = textarea.value.trim() ? composerMaxHeight() : Math.min(composerMaxHeight(), 340);
  const preferred = textarea.value.trim() ? userComposerHeight || 0 : Math.min(userComposerHeight || 0, emptyCap);
  const next = Math.min(emptyCap, Math.max(natural, preferred));
  if (natural > COMPOSER_MIN_HEIGHT || userComposerHeight) applyComposerHeight(next);
}

function bindFoldPreviewLayout() {
  if (!els.foldPreview || els.foldPreview.dataset.bound === "1") return;
  els.foldPreview.dataset.bound = "1";
  els.foldPreview.addEventListener("toggle", () => fitDraftHeight());
}

function bindComposerResize() {
  if (!els.composer || !els.composerResize || els.composerResize.dataset.bound === "1") return;
  els.composerResize.dataset.bound = "1";
  let startY = 0;
  let startHeight = 0;
  let dragging = false;

  const finishResize = (event) => {
    if (!dragging) return;
    dragging = false;
    resizingComposer = false;
    if (event && els.composerResize.hasPointerCapture?.(event.pointerId)) {
      els.composerResize.releasePointerCapture(event.pointerId);
    }
    document.body.classList.remove("is-resizing-composer");
    runSafe(() => saveComposerHeight(els.composer.getBoundingClientRect().height));
  };

  const moveResize = (event) => {
    if (!dragging) return;
    event.preventDefault();
    applyComposerHeight(startHeight + (startY - event.clientY));
  };

  els.composerResize.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    dragging = true;
    resizingComposer = true;
    startY = event.clientY;
    startHeight = els.composer.getBoundingClientRect().height;
    try {
      els.composerResize.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or unsupported pointer capture still resizes through the dragging flag.
    }
    document.body.classList.add("is-resizing-composer");
  });
  els.composerResize.addEventListener("pointermove", moveResize);
  window.addEventListener("pointermove", moveResize);
  window.addEventListener("pointerup", finishResize);
  window.addEventListener("pointercancel", finishResize);
  els.composerResize.addEventListener("pointerup", finishResize);
  els.composerResize.addEventListener("pointercancel", finishResize);
  els.composerResize.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const current = els.composer.getBoundingClientRect().height;
    const next =
      event.key === "Home"
        ? COMPOSER_MIN_HEIGHT
        : event.key === "End"
          ? composerMaxHeight()
          : current + (event.key === "ArrowUp" ? 16 : -16);
    runSafe(() => saveComposerHeight(next));
  });
  window.addEventListener("resize", () => {
    fitDraftHeight();
  });
}

function applyTheme(mode) {
  const next = ["light", "dark", "system"].includes(mode) ? mode : "system";
  document.documentElement.dataset.theme = next;
  els.themeSwitch?.querySelectorAll("button[data-theme-choice]").forEach((button) => {
    button.classList.toggle("active", button.dataset.themeChoice === next);
  });
}

function showVersion() {
  const version = globalThis.chrome?.runtime?.getManifest?.().version || "0.30.0";
  if (els.appVersion) els.appVersion.textContent = `v${version}`;
}

document.body.dataset.view = "post";

function bindSettingsDialog() {
  fillSettingsProviders();
  els.openOptions.addEventListener("click", () => openSettingsDialog());
  els.closeSettings.addEventListener("click", closeSettingsDialog);
  els.settingsOverlay.addEventListener("click", (event) => {
    if (event.target === els.settingsOverlay) closeSettingsDialog();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (els.imagePreview && !els.imagePreview.hidden) {
      closeImagePreview();
      return;
    }
    if (!els.confirmOverlay.hidden) {
      finishConfirm(false);
      return;
    }
    if (els.commandOverlay && !els.commandOverlay.hidden) {
      closeCommandPalette();
      return;
    }
    if (!els.settingsOverlay.hidden) closeSettingsDialog();
  });
  els.settingsProvider.addEventListener("change", applySettingsPreset);
  els.settingsSaveBtn.addEventListener("click", () => saveSettingsFromDialog());
  els.settingsTestBtn.addEventListener("click", () => testSettingsFromDialog());
}

function bindConfirmDialog() {
  els.confirmCancel.addEventListener("click", () => finishConfirm(false));
  els.confirmOk.addEventListener("click", () => finishConfirm(true));
  els.confirmOverlay.addEventListener("click", (event) => {
    if (event.target === els.confirmOverlay) finishConfirm(false);
  });
  els.confirmOverlay.addEventListener("keydown", (event) => trapDialogFocus(els.confirmOverlay, event));
  els.settingsOverlay.addEventListener("keydown", (event) => trapDialogFocus(els.settingsOverlay, event));
}

function confirmAction(title, body) {
  lastDialogTrigger = document.activeElement;
  els.confirmTitle.textContent = title;
  els.confirmBody.textContent = body;
  els.confirmOverlay.hidden = false;
  els.confirmOk.focus();
  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

function finishConfirm(ok) {
  els.confirmOverlay.hidden = true;
  lastDialogTrigger?.focus?.();
  const resolve = confirmResolver;
  confirmResolver = null;
  resolve?.(ok);
}

function trapDialogFocus(overlay, event) {
  if (event.key !== "Tab" || overlay.hidden) return;
  const nodes = [...overlay.querySelectorAll("button, input, select, textarea, summary")].filter((node) => !node.disabled);
  if (!nodes.length) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function fillSettingsProviders() {
  els.settingsProvider.replaceChildren(
    ...Object.entries(PROVIDER_PRESETS).map(([id, preset]) => {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = preset.label;
      return option;
    })
  );
}

async function openSettingsDialog() {
  lastDialogTrigger = document.activeElement;
  els.settingsOverlay.hidden = false;
  setSettingsStatus("保存后即可在侧栏生成草稿。");
  runSafe(showGrantedOrigins);
  if (previewMode) {
    applySettingsForm({
      provider: "minimax",
      baseUrl: PROVIDER_PRESETS.minimax.baseUrl,
      apiKey: "",
      model: PROVIDER_PRESETS.minimax.model,
      temperature: 0.7,
    });
    els.settingsApiKey.focus();
    return;
  }
  try {
    const settings = await send("GET_SETTINGS");
    applySettingsForm(settings);
    (settings.baseUrl && settings.model ? els.settingsModel : els.settingsBaseUrl).focus();
  } catch (error) {
    setSettingsStatus(error.message || String(error), true);
  }
}

function closeSettingsDialog() {
  els.settingsOverlay.hidden = true;
  lastDialogTrigger?.focus?.();
}

function applySettingsForm(settings) {
  els.settingsProvider.value = settings.provider || "openai";
  els.settingsBaseUrl.value = settings.baseUrl || "";
  storedApiKey = settings.apiKey || "";
  els.settingsApiKey.value = maskApiKey(storedApiKey);
  els.settingsApiKey.dataset.masked = storedApiKey ? "1" : "0";
  els.settingsModel.value = settings.model || "";
  els.settingsTemperature.value = settings.temperature ?? 0.7;
  if (els.settingsPostLimit) els.settingsPostLimit.value = String(settings.postLimit || 280);
  if (els.settingsImageModel) els.settingsImageModel.value = settings.imageModel || "";
}

function applySettingsPreset() {
  const preset = PROVIDER_PRESETS[els.settingsProvider.value];
  if (!preset) return;
  els.settingsBaseUrl.value = preset.baseUrl;
  els.settingsModel.value = preset.model;
  if (els.settingsImageModel) els.settingsImageModel.value = preset.imageModel || "";
}

function readSettingsForm() {
  return {
    provider: els.settingsProvider.value,
    baseUrl: els.settingsBaseUrl.value.trim(),
    apiKey: readApiKeyField(),
    model: els.settingsModel.value.trim(),
    temperature: readSavedTemperature(els.settingsTemperature.value),
    imageModel: els.settingsImageModel?.value.trim() || "",
    postLimit: Number(els.settingsPostLimit?.value) === 25000 ? 25000 : 280,
  };
}

async function saveSettingsFromDialog() {
  if (previewMode) {
    setSettingsStatus("这是页面预览。请在 Chrome 侧栏里保存。", true);
    return;
  }
  try {
    const payload = readSettingsForm();
    await authorizeSettings(payload.baseUrl);
    await send("SAVE_SETTINGS", payload);
    const settings = await refreshSettings();
    applySettingsForm(settings);
    setSettingsStatus("已保存。可以继续测试连接，或关闭后回到侧栏生成草稿。");
  } catch (error) {
    setSettingsStatus(error.message || String(error), true);
  }
}

async function testSettingsFromDialog() {
  if (previewMode) {
    setSettingsStatus("这是页面预览。请在 Chrome 侧栏里测试连接。", true);
    return;
  }
  try {
    const payload = readSettingsForm();
    await authorizeSettings(payload.baseUrl);
    await send("SAVE_SETTINGS", payload);
    setSettingsStatus("正在测试连接…");
    const result = await send("TEST_LLM", payload);
    await refreshSettings();
    setSettingsStatus(`连接成功：${result.model} 返回「${result.text}」`);
  } catch (error) {
    setSettingsStatus(error.message || String(error), true);
  }
}

async function authorizeSettings(baseUrl) {
  if (!baseUrl) throw new Error("请先填写接口地址。");
  const origin = originFromBaseUrl(baseUrl);
  const has = await chrome.permissions.contains({ origins: [origin] });
  if (has) return;
  const granted = await chrome.permissions.request({ origins: [origin] });
  if (!granted) throw new Error(`接口地址已填写，但还没有授权访问：${origin}。请允许权限，或检查地址是否写错。`);
}

function setSettingsStatus(text, isError = false) {
  els.settingsStatus.textContent = text;
  els.settingsStatus.style.color = isError ? "var(--bad)" : "";
}

function friendlyPageError(error) {
  const message = error?.message || String(error || "");
  if (/Receiving end does not exist|Could not establish connection/i.test(message)) {
    return "当前页还没接到插件。已尝试重新接入；若仍失败，请刷新该页面后再点「刷新」。";
  }
  return message || "还没有读到页面内容。";
}

function bindTabs() {
  els.tabBar.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-tab]");
    if (!button) return;
    document.querySelectorAll("#tabBar button").forEach((item) => {
      const selected = item === button;
      item.classList.toggle("active", selected);
      item.setAttribute("aria-selected", selected ? "true" : "false");
    });
    document.querySelectorAll(".pane").forEach((pane) => {
      pane.classList.toggle("active", pane.dataset.pane === button.dataset.tab);
    });
    document.body.dataset.view = button.dataset.tab;
    delete els.hint.dataset.locked;
    updateViewChrome(button.dataset.tab);
    if (button.dataset.tab === "similar") runSafe(ensureAiKeywords);
  });
}

function updateViewChrome(view) {
  if (!els.hint.dataset.locked) {
    const external = currentContext?.sourceKind && currentContext.sourceKind !== "x";
    els.hint.textContent = external && view === "post"
      ? "先把当前材料改写成 X 草稿，确认后再填入发帖框。"
      : external && view === "replies"
        ? "外部材料不能直接发评论。请先改写成 X 草稿。"
        : VIEW_HINTS[view] || VIEW_HINTS.post;
  }
  syncButtonGroups();
  if (els.stepFill) {
    els.stepFill.textContent = view === "replies" ? "4 填入回复" : "4 填入";
    els.stepFill.title = view === "replies" ? "把草稿写入当前帖回复框" : "把草稿写入 X 发帖框";
  }
  els.output.placeholder = view === "replies"
    ? "评论草稿会出现在这里。你可以改完再发送。"
    : "生成结果会出现在这里。你可以改完再发送。";
}

let styleUiBound = false;

function bindStyleUi() {
  if (styleUiBound) return;
  styleUiBound = true;
  fillStyleGroups();
  renderStyleDetail(DEFAULT_FORMAT_GROUP, DEFAULT_STYLE);
  els.styleGroup?.addEventListener("change", () => {
    renderStyleDetail(els.styleGroup.value, els.styleGroup.value === "voice" ? currentVoiceStyle() : "");
    renderStyleHint();
    clearStyleAudit();
    runSafe(() => persistWritingPrefs());
  });
  els.style?.addEventListener("change", () => {
    if ((els.styleGroup?.value || DEFAULT_FORMAT_GROUP) === "voice") rememberVoiceStyle(els.style.value);
    renderStyleHint();
    clearStyleAudit();
    runSafe(() => persistWritingPrefs());
  });
  els.styleAuditBtn?.addEventListener("click", () => renderStyleAudit());
  els.contentAuditBtn?.addEventListener("click", () => renderContentBuildAudit());
  els.contentBuildAuditBtn?.addEventListener("click", () => renderContentBuildAudit());
  els.output?.addEventListener("input", clearStyleAudit);
}

function fillStyleGroups() {
  if (!els.styleGroup) return;
  els.styleGroup.replaceChildren(
    ...FORMAT_GROUPS.map((group) => {
      const option = document.createElement("option");
      option.value = group.id;
      option.textContent = group.label;
      return option;
    })
  );
}

function renderStyleDetail(groupId, selectedId) {
  if (!els.style) return;
  const items = formatItems(groupId);
  els.style.replaceChildren(
    ...items.map((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.label;
      return option;
    })
  );
  const next = items.some((item) => item.id === selectedId) ? selectedId : items[0]?.id || "";
  if (next) els.style.value = next;
}

function currentVoiceStyle() {
  const stored = els.styleGroup?.dataset.voice || "";
  return STYLE_PRESETS[stored] ? stored : DEFAULT_STYLE;
}

function rememberVoiceStyle(id) {
  if (!els.styleGroup || !STYLE_PRESETS[id]) return;
  els.styleGroup.dataset.voice = id;
}

function currentStyleSelection() {
  return resolveFormatSelection(
    els.styleGroup?.value || DEFAULT_FORMAT_GROUP,
    els.style?.value || DEFAULT_FORMAT,
    currentVoiceStyle()
  );
}

function applyStyleSelection(groupId, formatId, styleId) {
  const selection = resolveFormatSelection(groupId, formatId, styleId);
  rememberVoiceStyle(selection.styleId);
  if (els.styleGroup) els.styleGroup.value = selection.groupId;
  renderStyleDetail(selection.groupId, selection.groupId === "voice" ? selection.styleId : selection.formatId);
  renderStyleHint();
}

function renderStyleHint() {
  if (!els.styleHint) return;
  const selection = currentStyleSelection();
  els.styleHint.textContent = formatHint(selection.groupId, selection.formatId, styleHint(selection.styleId));
}

function selectStyle(id) {
  if (!STYLE_PRESETS[id]) return;
  applyStyleSelection("voice", id, id);
  clearStyleAudit();
  runSafe(persistWritingPrefs);
}

function clearStyleAudit() {
  if (els.styleAuditList) {
    els.styleAuditList.hidden = true;
    els.styleAuditList.replaceChildren();
  }
}

function renderStyleAudit() {
  if (!els.styleAuditList) return;
  const text = els.output?.value.trim() || "";
  const result = auditDraft(text, currentStyleSelection().styleId);

  els.styleAuditList.replaceChildren();
  const head = document.createElement("li");
  head.className = "head";
  head.textContent = result.empty ? "还没有草稿可以自检。" : `${auditSummary(result)}（命中率 ${result.score}%）`;
  els.styleAuditList.append(head);

  for (const item of result.checks) {
    const row = document.createElement("li");
    row.className = item.ok ? "ok" : "fail";
    row.textContent = `${item.ok ? "✓" : "✗"} ${item.label}${item.detail ? `：${item.detail}` : ""}`;
    els.styleAuditList.append(row);
  }

  els.styleAuditList.hidden = false;
  setHint(result.empty ? "先生成或粘贴一段草稿，再点体例自检。" : "自检只校验体例硬指标，不代表内容质量。");
}

async function generateContentBuildDraft() {
  document.body.dataset.contentBuild = "1";
  if (repoSourceUsesLinkCard()) applyStyleSelection("scene", "scene-repo", currentVoiceStyle());
  else applyStyleSelection("scene", "scene-tool", currentVoiceStyle());
  await persistWritingPrefs();
  await generate("recreate");
  renderContentBuildAudit();
  delete document.body.dataset.contentBuild;
}

function renderHookTypeChips(context = currentContext) {
  if (!els.hookTypeChips) return;
  const hooks = suggestHookTypes(context?.tweetText || context?.pageText || "", context || {});
  els.hookTypeChips.hidden = !hooks.length;
  els.hookTypeChips.replaceChildren(
    ...hooks.map((hook) =>
      makeButton(hook.label, "tonal", () => {
        if (els.instruction) {
          const prefix = `首行用「${hook.label}」：${hook.hint}。`;
          els.instruction.value = els.instruction.value.includes(prefix) ? els.instruction.value : `${prefix}${els.instruction.value}`.trim();
        }
        setHint(`已记下钩子类型：${hook.label}。点「内容构建出稿」会按这 50 条来写。`);
      })
    )
  );
}

function renderContentBuildAudit() {
  if (!els.contentBuildList) return;
  const text = els.output?.value.trim() || "";
  const result = auditContentBuild(text, currentContext || {});
  els.contentBuildList.replaceChildren();
  const head = document.createElement("li");
  head.className = "head";
  head.textContent = result.empty ? "还没有草稿可以做内容构建自检。" : `${contentBuildSummary(result)}（命中率 ${result.score}%）`;
  els.contentBuildList.append(head);
  for (const item of result.checks) {
    const row = document.createElement("li");
    row.className = item.skipped ? "guide" : item.ok ? "ok" : "fail";
    const mark = item.skipped ? "·" : item.ok ? "✓" : "✗";
    row.textContent = `${mark} ${item.id}. ${item.label}${item.detail && !item.ok ? `：${item.detail}` : item.skipped ? "：生成时约束" : ""}`;
    els.contentBuildList.append(row);
  }
  els.contentBuildList.hidden = false;
  setHint(result.empty ? "先生成或粘贴一段草稿，再点内容自检。" : "内容自检按 50 条构建规则核对硬指标，生成约束会在出稿时写入提示词。");
}

async function refreshSettings() {
  const settings = await send("GET_SETTINGS");
  els.language.value = settings.language || "zh";
  els.tone.value = settings.tone || "builder";
  const remembered = migrateWritingSelection(settings);
  applyStyleSelection(remembered.formatGroup, remembered.format, remembered.style);

  postLimit = Number(settings.postLimit) === 25000 ? 25000 : 280;
  if (typeof settings.instruction === "string") els.instruction.value = settings.instruction;
  fillVoicePresetSelect(settings.voicePresets || []);
  if (!settings.baseUrl || !settings.model) {
    setStatus("未配置模型", "bad");
    if (els.setupBanner) els.setupBanner.hidden = false;
    return settings;
  }
  setStatus(settings.model, "ok");
  if (els.setupBanner) els.setupBanner.hidden = true;
  return settings;
}

function loadPreviewPrefs() {
  try {
    const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    if (prefs.language) els.language.value = prefs.language;
    if (prefs.tone) els.tone.value = prefs.tone;
    const remembered = migrateWritingSelection(prefs);
    applyStyleSelection(remembered.formatGroup, remembered.format, remembered.style);

    if (prefs.instruction) els.instruction.value = prefs.instruction;
  } catch {
    // ignore broken preview prefs
  }
}

function currentWritingPrefs() {
  const selection = currentStyleSelection();
  return {
    language: els.language.value,
    tone: els.tone.value,
    style: selection.styleId,
    formatGroup: selection.groupId,
    format: selection.formatId,
    instruction: els.instruction.value.trim(),
  };
}

function bindWritingPrefsMemory() {
  const remember = () => {
    persistWritingPrefs().catch(() => {});
  };
  window.addEventListener("pagehide", remember);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") remember();
  });
}

async function persistWritingPrefs() {
  const payload = currentWritingPrefs();
  if (previewMode) {
    localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
    return;
  }
  await send("SAVE_SETTINGS", payload);
}

async function refreshContext(options = {}) {
  if (isContentLocked()) return;
  const generation = ++refreshGeneration;
  try {
    const tab = await getRefreshTab();
    if (generation !== refreshGeneration || isContentLocked()) return;
    if (!tab?.id) throw new Error("没有找到可读取的标签页。请先打开 X、公众号、GitHub 或其他来源页。");
    await ensureSourceAccess(tab, options.interactive);
    const response = await sendToTab(tab.id, { type: "GET_PAGE_CONTEXT" });
    if (generation !== refreshGeneration || isContentLocked()) return;
    if (!response?.ok) throw new Error(response?.error || "当前页还不能读取。");
    const result = normalizePageContext(response.result || {});
    if ((result.pageKind === "status" || result.pageKind === "article" || (result.sourceKind && result.sourceKind !== "x")) && !result.tweetText) {
      sourceTabId = tab.id;
      if (canReuseLastSuccessful(result.url || result.tweetUrl || tab.url)) {
        applyContext({ ...lastSuccessfulContext, readError: `${result.readError || "当前页正文还没读到。"} 仍显示上次成功读取的正文，内容可能已过期。` });
        setHint("刷新没有读到新正文，已保留上次成功内容。", true);
        return;
      }
      lastSuccessfulContext = null;
      applyContext(result);
      setHint(result.readError || "当前页正文还没读到。请等页面加载完，再点刷新。", true);
      return;
    }
    sourceTabId = tab.id;
    if (result.pageKind === "status" || result.pageKind === "article" || result.sourceKind === "x") postTabId = tab.id;
    applyContext(result);
    lastSuccessfulContext = currentContext;
    els.contextBody.classList.add("expanded");
    setQuickStep(2);
    runSafe(() => markChecklist("read"));
    setHint(
      result.tweetText
        ? result.sourceKind && result.sourceKind !== "x"
          ? "已读取当前材料。可以分析、改写或二创成 X 草稿。"
          : "已读取当前页正文。"
        : "已读取当前页。"
    );
    await refreshSearchIfNeeded();
    updateBackToPost();
  } catch (error) {
    if (generation !== refreshGeneration || isContentLocked()) return;
    const failedTab = await getRefreshTab().catch(() => null);
    if (canReuseLastSuccessful(failedTab?.url || "")) {
      applyContext({ ...lastSuccessfulContext, readError: `${friendlyPageError(error)} 仍显示上次成功读取的正文，内容可能已过期。` });
      setHint("刷新失败，已保留上次成功读取的正文。", true);
      return;
    }
    lastSuccessfulContext = null;
    applyContext({
      url: "",
      author: "",
      tweetText: "",
      replies: [],
      replyCount: 0,
      keywords: [],
      searchResults: [],
      metrics: {},
    });
    els.contextMeta.textContent = "请先打开可读取的来源页，再点刷新。";
    els.contextBody.textContent = friendlyPageError(error);
    setHint(friendlyPageError(error), true);
  }
}

async function refreshSearchIfNeeded() {
  if (!searchTabId) return;
  try {
    const tab = await chrome.tabs.get(searchTabId);
    if (!String(tab.url || "").includes("/search")) return;
    const response = await sendToTab(searchTabId, { type: "GET_SEARCH_RESULTS" });
    if (response?.ok) {
      lastSearchResults = response.result || [];
      renderSearchResults(lastSearchResults);
    }
  } catch {
    // search tab may have been closed
  }
}

function pageBodyText(context = currentContext) {
  return sharedPageBodyText(context || {});
}

function hasPageContent(context = currentContext) {
  return contextHasPageContent(context || {});
}

function samePageContext(left = {}, right = {}) {
  return sharedSamePageContext(left, right);
}

function sameSourceUrl(left, right) {
  const normalize = (value) => {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try {
      const url = new URL(raw);
      return `${url.origin}${url.pathname}`.replace(/\/$/, "");
    } catch {
      return raw.split("#")[0].split("?")[0].replace(/\/$/, "");
    }
  };
  const a = normalize(left);
  const b = normalize(right);
  return Boolean(a && b && a === b);
}

function canReuseLastSuccessful(currentUrl) {
  const lastUrl = lastSuccessfulContext?.tweetUrl || lastSuccessfulContext?.url || "";
  return Boolean(pageBodyText(lastSuccessfulContext) && sameSourceUrl(lastUrl, currentUrl));
}

async function verifyComposerSubmit(tabId, mode, text) {
  try {
    const response = await sendComposerPayload(tabId, { type: "VERIFY_COMPOSER", payload: { mode } });
    if (!response?.ok) return false;
    const remaining = String(response.result?.remaining || "").replace(/\s+/g, " ").trim();
    const expected = String(text || "").replace(/\s+/g, " ").trim();
    if (!response.result?.open) return true;
    if (response.result?.empty) return true;
    return remaining !== expected;
  } catch {
    return false;
  }
}

function bindMaskedApiKeyInput(input) {
  if (!input || input.dataset.maskBound === "1") return;
  input.dataset.maskBound = "1";
  const unlock = () => {
    if (input.dataset.masked !== "1") return;
    input.value = "";
    input.dataset.masked = "0";
  };
  input.addEventListener("keydown", (event) => {
    if (event.key.length === 1 || event.key === "Backspace" || event.key === "Delete") unlock();
  });
  input.addEventListener("paste", unlock);
}

function normalizePageContext(context = {}) {
  return normalizeSharedContext(context);
}

async function ensurePageContent() {
  if (hasPageContent()) return true;
  if (isContentLocked()) return false;
  if (!previewMode) await refreshContext();
  if (hasPageContent()) return true;
  setHint(PAGE_REQUIRED_HINT, true);
  syncPageActionState();
  return false;
}

function syncPageActionState() {
  const ready = hasPageContent();
  document.body.dataset.pageReady = ready ? "1" : "0";
  if (isContentLocked()) {
    if (els.copyBtn) els.copyBtn.disabled = !Boolean(els.output?.value.trim());
    if (els.cancelGenerateBtn) els.cancelGenerateBtn.disabled = false;
    return;
  }
  PAGE_GATED_BUTTON_IDS.forEach((id) => {
    const button = document.getElementById(id);
    if (button) button.disabled = !ready;
  });
  document.querySelectorAll("button[data-action]").forEach((button) => {
    const commentOnly = ["quote", "digest", "faq", "dissent", "facts"].includes(button.dataset.action);
    button.disabled = !ready || (commentOnly && !isXSource());
  });
  const draftReady = Boolean(els.output?.value.trim());
  [els.copyBtn, els.saveBtn].forEach((button) => {
    if (button) button.disabled = !draftReady;
  });
  [els.fillReplyBtn, els.fillPostBtn, els.sendReplyBtn, els.sendPostBtn, els.regenImageBtn].forEach((button) => {
    if (button) button.disabled = !ready || !draftReady;
  });
  if (!isXSource(currentContext)) {
    X_ONLY_BUTTON_IDS.forEach((id) => {
      const button = document.getElementById(id);
      if (button) button.disabled = true;
    });
  }
  syncButtonGroups();
}

function isButtonShown(button) {
  if (!button || button.hidden) return false;
  return getComputedStyle(button).display !== "none";
}

function syncButtonGroups() {
  document.querySelectorAll(".btn-group.connected").forEach((group) => {
    const buttons = [...group.querySelectorAll("button")].filter(isButtonShown);
    group.hidden = buttons.length === 0;
    buttons.forEach((button, index) => {
      const edge = buttons.length === 1 ? "both" : index === 0 ? "start" : index === buttons.length - 1 ? "end" : "middle";
      button.dataset.edge = edge;
    });
  });
}

function repoSourceUsesLinkCard(context = currentContext) {
  return ["github", "gitlab", "gitee"].includes(context?.sourceKind);
}

function isXSource(context = currentContext) {
  return !context?.sourceKind || context.sourceKind === "x";
}

function holdSourceWhileOpeningX() {
  if (currentContext?.sourceKind && currentContext.sourceKind !== "x") preserveSourceUntil = Date.now() + 30000;
}

function shouldPreserveSource() {
  return Date.now() < preserveSourceUntil && currentContext?.sourceKind && currentContext.sourceKind !== "x";
}

function applyContext(context) {
  if (isContentLocked()) return;
  const previousUrl = currentContext?.tweetUrl || currentContext?.url || "";
  currentContext = normalizePageContext(context || {});
  const nextUrl = currentContext.tweetUrl || currentContext.url || "";
  if (previousUrl && nextUrl && previousUrl !== nextUrl) clearAnalysisPane();
  renderContext(currentContext);
  syncPageActionState();
  updateBackToPost();
  updateViewChrome(document.body.dataset.view || "post");
  renderReplies(currentContext.replies || []);
  renderVisiblePosts(currentContext.visiblePosts || []);
  const nextKey = makeKeywordCacheKey(currentContext);
  if (nextKey !== keywordCacheKey) {
    aiKeywords = [];
    selectedKeywords = [];
    searchInputManual = false;
    keywordCacheKey = "";
    renderKeywords([]);
    if (document.body.dataset.view === "similar") runSafe(ensureAiKeywords);
  } else if (aiKeywords.length) {
    renderKeywords(aiKeywords);
  }
  if (currentContext.searchResults?.length) {
    lastSearchResults = currentContext.searchResults;
    renderSearchResults(currentContext.searchResults);
  }
  if (currentContext.query && !els.searchInput.value) els.searchInput.value = currentContext.query;
  if (!previewMode) runSafe(async () => {
    await restoreWatch();
    renderContext(currentContext || {});
  });
}

function makeKeywordCacheKey(context = currentContext) {
  return [context?.tweetUrl || context?.url || "", context?.tweetText || "", context?.pageText || ""].join("|");
}

function renderContext(context) {
  const kind = PAGE_KIND_LABEL[context.pageKind] || "";
  const selectionNote = String(context.selection || "").trim() ? "来自选区" : "";
  const staleNote = /过期/.test(context.readError || "") ? "正文可能已过期" : "";
  const bits = [context.author || context.handle, kind, selectionNote, staleNote, !isXSource(context) ? context.pageTitle : ""].filter(Boolean);
  els.contextMeta.textContent = bits.join(" · ") || "已读取当前页";
  els.contextMeta.title = context.tweetUrl || context.url || "";
  const metrics = context.metrics || {};
  renderMetricChips(pageBodyText(context) ? metrics : null);
  els.bookmarkBtn.textContent = context.bookmarked ? "已收藏" : "收藏";
  els.bookmarkBtn.hidden = !isXSource(context);
  if (els.saveSourceBtn) els.saveSourceBtn.hidden = false;
  if (els.recreateBtn) els.recreateBtn.textContent = isXSource(context) ? "二创" : "改写成 X";
  renderHookTypeChips(context);
  syncButtonGroups();
  const repliesTab = document.querySelector('#tabBar button[data-tab="replies"]');
  if (repliesTab) {
    repliesTab.disabled = !isXSource(context);
    repliesTab.title = isXSource(context) ? "" : "外部材料不能直接发评论，请先改写成 X 草稿。";
  }
  if (els.likeBtn) els.likeBtn.textContent = context.liked ? "已喜欢" : "喜欢";
  if (els.repostBtn) els.repostBtn.textContent = context.reposted ? "已转发" : "转发";
  const snap = engagementSnapshot(context.metrics || {});
  if (els.engageMeta) {
    els.engageMeta.textContent = !isXSource(context)
      ? context.readError
        ? context.readError
        : `${materialKind(context)} · ${materialCompleteness(context).label} · 评分 ${materialScore(context)} · 可改写成 X 草稿，不会写回原页面${String(pageBodyText(context)).includes("后文已截断") ? " · 正文过长，后文已截断" : ""}`
      : pageBodyText(context)
        ? `${materialKind(context)} · ${materialCompleteness(context).label} · 评分 ${materialScore(context)} · 互动 ${snap.interactions} · 互动率 ${snap.rateLabel} · 收藏率 ${snap.bookmarkRateLabel} · 回复 ${shareLabel(snap.replies, snap.interactions)} · 转发 ${shareLabel(snap.reposts, snap.interactions)} · 喜欢 ${shareLabel(snap.likes, snap.interactions)}${context.mediaCount ? ` · 媒体 ${context.mediaCount}` : ""}${context.mediaKinds?.includes("gif") ? " · GIF" : ""}${context.cardTitle ? ` · 卡片 ${context.cardTitle}` : ""}`
        : "";
  }
  if (els.watchMeta) {
    const diff = watchDiff(lastWatch, context);
    els.watchMeta.textContent = lastWatch && diff.changed
      ? `较上次记录：评论 ${signed(diff.replyDelta)} · 喜欢 ${signed(diff.likeDelta)} · 转发 ${signed(diff.repostDelta)} · 查看 ${signed(diff.viewDelta)}`
      : "";
  }
  const emptyHint = context.readError
    || (context.pageKind === "home" || context.pageKind === "page"
      ? "当前不在可改写的材料页。请打开 X 帖子、公众号文章，或 GitHub 的 README、文件、Issue、PR 后再刷新。"
      : PAGE_REQUIRED_HINT);
  const body = [
    context.selection ? `选中文本：\n${context.selection}` : "",
    context.profile?.bio ? `简介：${context.profile.bio}` : "",
    pageBodyText(context) ? pageBodyText(context) : "",
    context.quoteText ? `引用：${context.quoteText}` : "",
    context.pollOptions?.length ? `投票：${context.pollOptions.join(" / ")}` : "",
    context.communityNote ? `社区笔记：${context.communityNote}` : "",
    context.mediaAlt?.length ? `替代文本：${context.mediaAlt.join("；")}` : "",
    context.promoted ? "这是推广帖。" : "",
    context.socialContext ? `转帖来源：${context.socialContext}` : "",
    context.timelineTab ? `时间线：${context.timelineTab}` : "",
    context.notificationKind ? `通知类型：${context.notificationKind}` : "",
    context.sensitive ? "当前帖有敏感媒体遮罩。" : "",
    context.cardDesc ? `卡片描述：${context.cardDesc}` : "",
    context.chatShell ? `当前是 ${context.chatShell} 页面，侧栏不读取私信正文。` : "",
    !pageBodyText(context) && context.pageText ? `页面摘录：\n${context.pageText}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  els.contextBody.textContent = body || emptyHint;
  if (body && document.body.dataset.view === "post") els.contextBody.classList.add("expanded");
}

function signed(value) {
  const number = Number(value) || 0;
  return `${number >= 0 ? "+" : ""}${number}`;
}

function renderMetricChips(metrics) {
  if (!els.metrics) return;
  if (!metrics) {
    els.metrics.replaceChildren();
    return;
  }
  const items = [
    ["回复", metrics.replies || 0],
    ["转发", metrics.reposts || 0],
    ["喜欢", metrics.likes || 0],
    metrics.views ? ["查看", metrics.views] : null,
    metrics.quotes ? ["引用", metrics.quotes] : null,
    metrics.bookmarks ? ["收藏", metrics.bookmarks] : null,
    metrics.views && metrics.bookmarks ? ["收藏率", engagementSnapshot(metrics).bookmarkRateLabel] : null,
  ].filter(Boolean);
  els.metrics.replaceChildren(
    ...items.map(([label, value]) => {
      const chip = document.createElement("span");
      chip.className = "metric-chip";
      chip.textContent = `${label} ${value}`;
      return chip;
    })
  );
}

function renderVisiblePosts(posts) {
  if (!els.visiblePostList) return;
  if (!posts.length) {
    els.visiblePostList.replaceChildren();
    return;
  }
  els.visiblePostList.replaceChildren(
    ...posts.slice(0, 8).map((item) => {
      const article = document.createElement("article");
      article.append(
        textEl("p", `${item.author || "帖子"}${item.socialContext ? ` · ${item.socialContext}` : ""}`, "who"),
        textEl("p", item.text),
        actionRow([
          makeButton("打开", "outlined", () => runSafe(() => openUrl(item.url))),
          makeButton("用作材料", "outlined", () => {
            els.output.value = item.text;
            updateCharCount();
            setHint("已把这条可见帖放进草稿。");
          }),
          makeButton("复制链接", "outlined", () =>
            runSafe(async () => {
              if (!item.url) return setHint("这条帖没有链接。", true);
              await navigator.clipboard.writeText(item.url);
              setHint("已复制帖子链接。");
            })
          ),
        ])
      );
      return article;
    })
  );
}

function renderReplies(replies) {
  const source = replySortMode === "author"
    ? (replies || []).filter((item) => item.authorReplied || item.replyToAuthor)
    : replies;
  const visible = sortReplies(filterReplies(source, replyFilterText), replySortMode === "author" ? "default" : replySortMode);
  els.replyCount.textContent = `${visible.length} / ${replies.length} 条`;
  if (!replies.length) {
    els.replyList.replaceChildren(metaText(isXSource() ? "还没有读到评论。打开一条帖子详情后会自动跟踪。" : "外部材料没有评论区。请用分析、改写或「改写成 X」。"));
    return;
  }
  if (!visible.length) {
    els.replyList.replaceChildren(metaText("没有符合筛选条件的评论。"));
    return;
  }
  els.replyList.replaceChildren(
    ...visible.map((item, index) => {
      const article = document.createElement("article");
      article.append(
        textEl("p", `${item.author || item.handle || "评论"}${item.authorReplied ? " · 作者已回复" : ""}${item.nested ? " · 楼中楼" : ""} · ${commentIntent(item.text)} · ${scoreComment(item, currentContext?.tweetText || "")} 分`, "who"),
        textEl("p", item.text),
        actionRow([
          makeButton("用作回复材料", "outlined", () => {
            els.instruction.value = `针对这条评论回复：${item.text}`;
            runSafe(persistWritingPrefs);
            setHint("已把这条评论写入补充要求，可再点「AI 生成评论」。");
          }),
          makeButton("回复这条", "tonal", () => runSafe(() => replyToVisibleComment(item))),
        ])
      );
      article.dataset.index = String(index);
      return article;
    })
  );
}

function renderKeywords(keywords, state = "") {
  if (state === "loading") {
    els.keywordChips.replaceChildren(metaText(isXSource() ? "正在用 AI 根据当前帖生成搜索标签…" : "正在用 AI 根据当前材料生成搜索标签…"));
    return;
  }
  if (!keywords.length) {
    els.keywordChips.replaceChildren(metaText("打开来源页后，会用 AI 根据当前材料动态生成可搜索标签。"));
    return;
  }
  els.keywordChips.replaceChildren(
    ...keywords.map((word) => {
      const selected = selectedKeywords.includes(word);
      const button = makeButton(word, selected ? "active" : "", () => toggleKeyword(word));
      button.dataset.keyword = word;
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      return button;
    })
  );
}

function toggleKeyword(word) {
  const value = String(word || "").trim();
  if (!value) return;
  if (selectedKeywords.includes(value)) {
    selectedKeywords = selectedKeywords.filter((item) => item !== value);
  } else {
    selectedKeywords = [...selectedKeywords, value];
  }
  searchInputManual = false;
  syncSearchInputFromSelection();
  renderKeywords(aiKeywords);
  setHint(
    selectedKeywords.length
      ? `已选 ${selectedKeywords.length} 个标签，点「搜索」按${searchMode === "or" ? "任一包含" : "同时包含"}查询。`
      : "已清空组合标签，可重新点选或手动输入。"
  );
}

function setSearchMode(mode) {
  searchMode = mode === "or" ? "or" : "and";
  els.searchMode?.querySelectorAll("button[data-search-mode]").forEach((button) => {
    button.classList.toggle("active", button.dataset.searchMode === searchMode);
  });
  if (!searchInputManual) syncSearchInputFromSelection();
  if (selectedKeywords.length) {
    setHint(`已选 ${selectedKeywords.length} 个标签，点「搜索」按${searchMode === "or" ? "任一包含" : "同时包含"}查询。`);
  }
}

function syncSearchInputFromSelection() {
  els.searchInput.value = buildSearchQuery(selectedKeywords, searchMode);
}

function currentSearchQuery() {
  const typed = els.searchInput.value.trim();
  if (typed) return typed;
  return buildSearchQuery(selectedKeywords, searchMode);
}

function renderSearchResults(items) {
  items = dedupePosts(items || []);
  lastSearchResults = items || [];
  if (!items.length) {
    els.searchList.replaceChildren(metaText("还没有同类帖。先搜索，结果会在新标签页打开，当前材料会留着。"));
    return;
  }
  els.searchList.replaceChildren(
    ...items.map((item) => {
      const article = document.createElement("article");
      article.append(
        textEl("p", item.author || "帖子", "who"),
        textEl("p", item.text),
        actionRow([
          makeButton("打开", "outlined", () => runSafe(() => openUrl(item.url))),
          makeButton("用作当前材料", "outlined", () => {
            els.output.value = item.text;
            updateCharCount();
            setHint("已把这条同类帖放进草稿，可改写或二次创作。");
          }),
          makeButton("收入材料", "outlined", () =>
            runSafe(async () => {
              if (previewMode) return setHint("预览模式不会写入素材库。");
              await send("SAVE_LIBRARY_ITEM", {
                text: item.text,
                url: item.url || "",
                author: item.author || "",
                source: "同类帖",
                tag: "similar",
              });
              await renderLibrary();
              setHint("已把这条同类帖收入素材库。");
            })
          ),
        ])
      );
      return article;
    })
  );
}

async function generate(action) {
  if (isContentLocked()) return;
  if (!(await ensurePageContent())) return;
  if (["reply", "quote", "digest", "faq", "dissent", "facts"].includes(action) && !isXSource()) {
    setHint("评论相关任务只针对 X 帖子。外部材料请用分析、改写或「改写成 X」。", true);
    return;
  }
  freezeGenerationContent();
  if (previewMode) {
    beginGenerationLock(`正在${ACTION_LABELS[action] || "生成"}…`);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    applyPreviewGenerate(action);
    endGenerationLock();
    return;
  }
  rememberDraft();
  if (els.output.value.trim() && ["analyze", "rewrite", "recreate", "post", "quote", "translate", "brand", "variants", "hook", "headlines"].includes(action)) {
    const ok = await confirmAction("覆盖当前草稿？", "草稿区已有内容。继续生成会替换现有草稿。");
    if (!ok) {
      thawGenerationContent();
      return;
    }
  }
  const busyLabel = `正在${ACTION_LABELS[action] || "生成"}…`;
  beginGenerationLock(busyLabel);
  els.modelMeta.textContent = busyLabel;
  try {
    await persistWritingPrefs();
    if (!hasPageContent(activeGenerationContext())) {
      setHint(PAGE_REQUIRED_HINT, true);
      return;
    }
    document.body.dataset.lastAction = action;
    const generationContext = buildGenerationContext(action);
    generationAbort = new AbortController();
    const result = await generateWithModel({
      action,
      context: generationContext,
      instruction: lockedGenerationContext?.instruction || els.instruction.value.trim(),
      signal: generationAbort.signal,
      onDelta: ["keywords", "reply"].includes(action)
        ? null
        : ["analyze", "risk", "check", "digest", "faq", "dissent", "facts"].includes(action)
          ? (text) => {
              if (els.analysisPane) {
                els.analysisPane.hidden = false;
                els.analysisPane.textContent = text;
              }
            }
          : (text) => {
              els.output.value = text;
              updateCharCount();
            },
    });
    const draftText = formatPublishDraft(action, result.text, generationContext);
    if (action === "keywords") {
      const words = parseSearchKeywords(result.text);
      if (!words.length) throw new Error("模型没有返回可用的搜索标签，请点「重新生成」。");
      aiKeywords = words;
      selectedKeywords = [];
      searchInputManual = false;
      keywordCacheKey = makeKeywordCacheKey();
      renderKeywords(words);
      if (!els.searchInput.value) syncSearchInputFromSelection();
      if (document.body.dataset.view !== "similar") switchTab("similar");
    } else if (action === "reply") {
      const drafts = parseReplyDrafts(result.text);
      if (drafts.length < 3 || drafts.some((draft) => !/补充事实|提问|经验/.test(draft.label))) {
        setHint("评论草稿标签不完整，建议再生成一次。", true);
      }
      renderReplyDrafts(result.text);
      renderReplyAudit();
    } else if (["analyze", "risk", "check", "digest", "faq", "dissent", "facts"].includes(action)) {
      if (els.analysisPane) {
        els.analysisPane.hidden = false;
        els.analysisPane.textContent = draftText;
      }
      if (els.analysisToDraftBtn) els.analysisToDraftBtn.hidden = false;
      if (els.copyAnalysisBtn) els.copyAnalysisBtn.hidden = false;
      syncButtonGroups();
    } else if (action === "variants" || action === "hook" || action === "headlines") {
      renderVariantChips(draftText);
      els.output.value = firstVariant(draftText) || draftText;
      updateCharCount();
    } else {
      els.output.value = draftText;
      updateCharCount();
      if (document.body.dataset.contentBuild === "1") renderContentBuildAudit();
      if (action === "recreate") {
        if (selectedImageCount() === 0 || repoSourceUsesLinkCard(generationContext)) {
          renderDraftImages(null);
        } else if (classifyImageIntent(draftText, generationContext).intent === "proof") {
          renderDraftImages(null);
          if (els.skipProofImageBtn) els.skipProofImageBtn.hidden = false;
          syncButtonGroups();
          setHint("这条主张适合真实截图或数据图。已跳过生图，请改附真图。", true);
        } else {
          if (els.skipProofImageBtn) els.skipProofImageBtn.hidden = true;
          syncButtonGroups();
          try {
            await generateDraftImage(draftText);
          } catch (error) {
            setHint(`草稿已生成，但配图失败：${error.message || error}`, true);
          }
        }
      }
    }
    if (!["analyze", "risk", "check", "digest", "faq", "dissent", "facts", "keywords"].includes(action)) {
      runSafe(() => markChecklist("draft"));
      await rememberDraftHistory(action, els.output.value || draftText);
    }
    await logOp(ACTION_LABELS[action] || action, activeGenerationContext()?.tweetUrl || "");
    els.modelMeta.textContent = [result.model || "", usageLabel(result.usage)].filter(Boolean).join(" · ");
    runSafe(() => rememberUsage(action, result));
    if (!(action === "recreate" && els.hint.dataset.locked === "1" && /配图失败/.test(els.hint.textContent || ""))) {
      const sourceCheck = ["post", "rewrite", "recreate", "thread", "shorten"].includes(action)
        ? localPublishCheck(draftText, {
            ...(activeGenerationContext() || {}),
            postLimit,
            needsRealProof: classifyImageIntent(draftText, activeGenerationContext() || {}).intent === "proof",
          })
        : null;
      const sourceNote = sourceCheck?.issues.find((item) => item.includes("来源链接") || item.includes("开源地址") || item.includes("仓库链接") || item.includes("仓库卡片") || item.includes("原文地址"));
      setHint(
        [
          action === "analyze"
            ? "分析已写入分析区，不会覆盖可发布草稿。"
            : action === "keywords"
              ? "已用 AI 生成搜索标签。可多选后组合查询。"
              : action === "recreate"
                ? repoSourceUsesLinkCard(generationContext)
                  ? "已改写成 X 草稿。仓库链接发出后，X 会自动解析成仓库卡片，所以这次没有配图。需要配图时再点「重配图」。"
                  : selectedImageCount() === 0
                    ? isXSource()
                      ? "二创草稿已生成。当前设置为不配图。"
                      : "已改写成 X 草稿。当前设置为不配图。"
                    : isXSource()
                      ? "二创草稿和配图已生成。填入或发送时会把配图插入发帖框。"
                      : "已改写成 X 草稿，并生成配图。填入或发送时会把配图插入发帖框。"
                : "草稿已生成。确认后再填入或发送。",
          sourceNote || "",
        ]
          .filter(Boolean)
          .join(" ")
      );
    }
    await refreshSettings();
  } catch (error) {
    els.modelMeta.textContent = "";
    if (action === "keywords") renderKeywords(aiKeywords);
    if (els.output.value.trim() && /停止生成|生成被中断/.test(error.message || "")) {
      setHint(`${error.message} 已写出的部分草稿还在。`, true);
    } else {
      setHint(error.message || String(error), true);
    }
  } finally {
    generationAbort = null;
    endGenerationLock();
  }
}

function cancelGeneration() {
  generationAbort?.abort();
  setHint("已停止生成。");
}

function applyPreviewGenerate(action) {
  if (action === "keywords") {
    aiKeywords = PREVIEW_CONTEXT.keywords;
    selectedKeywords = [];
    searchInputManual = false;
    keywordCacheKey = makeKeywordCacheKey(PREVIEW_CONTEXT);
    renderKeywords(aiKeywords);
    syncSearchInputFromSelection();
    if (document.body.dataset.view !== "similar") switchTab("similar");
    setHint("已用 AI 生成搜索标签。可多选后组合查询。");
    return;
  }
  if (action === "reply") {
    renderReplyDrafts("1. 【补充事实】先看评论再回复，关键是先对齐评论区已经补过的数据，再决定要不要下场。\n2. 【提问】这条帖里「先看评论」是只看提问，还是连补充事实也要先核对？\n3. 【经验】我这边回评论前会先看有没有人已经补过事实，避免再复读原帖。");
    renderReplyAudit();
    setHint("已生成三条评论草稿。确认后再发送。");
    return;
  }
  const samples = {
    rewrite: "把运营动作收回当前帖：先看评论，再决定回什么、改什么、要不要收藏。",
    shorten: "先看评论，再决定回、改、藏。",
    thread: "1/ 先跟踪当前帖。\n2/ 再看评论区有没有人补过事实。\n3/ 最后才决定回复、改写或收藏。",
    quote: "同意先看评论再下场。补一句：同类帖搜索比盲目刷首页更省时间。",
    post: "侧栏里先跟踪当前帖，再决定要不要下场评论。",
    check: "可以发。建议补一个具体动作，避免只重复原帖观点。",
    analyze: "这条帖在讲工作流：先读现场，再决定互动。评论区已经在补充方法，回复时应避免复读。",
    recreate: "判断这条消息，别先看口号，先看证据链。\n\n目前流传的是微信群截图，且有评论指出原图不完整。群聊里关于 JEPA、论文名和参数吊打的说法，都只能算待证。\n\n先看评论，再决定回什么。",
    translate: "Bring the ops action back to the current post: read comments first, then decide what to reply, rewrite, or bookmark.",
    hook: "先看评论，再决定回不回。\n同类帖不是刷出来的，是搜出来的。",
    headlines: "运营动作要收回当前帖。\n先读现场，再决定下场。",
    digest: "共识：先看评论。分歧：要不要立刻下场。可回复点：补充一个具体动作。",
    faq: "问：为什么不直接评论？答：先确认评论区有没有人补过事实。",
    dissent: "有人担心侧栏会让互动变机械。回应时应强调确认后才发送。",
    facts: "评论区补充：同类帖搜索比盲目刷首页更省时间。",
    risk: "风险较低。建议补一个具体动作，避免只重复原帖。",
    variants: "1. 先看评论再决定回什么。\n2. 同类帖用搜索，不靠刷首页。\n3. 发送前先确认草稿。",
    brand: "先看现场，再决定互动。侧栏只起草，发送仍由你确认。",
  };
  const analysisActions = ["analyze", "digest", "faq", "dissent", "facts", "risk", "check"];
  if (analysisActions.includes(action)) {
    if (els.analysisPane) {
      els.analysisPane.hidden = false;
      els.analysisPane.textContent = samples[action] || "";
    }
    if (els.analysisToDraftBtn) els.analysisToDraftBtn.hidden = false;
    if (els.copyAnalysisBtn) els.copyAnalysisBtn.hidden = false;
    syncButtonGroups();
  } else {
    els.output.value = samples[action] || samples.rewrite;
    updateCharCount();
    if (document.body.dataset.contentBuild === "1") renderContentBuildAudit();
    if (action === "recreate") {
      if (selectedImageCount() === 0) renderDraftImages(null);
      else renderDraftImages(previewDraftImages(els.output.value));
    }
  }
  els.modelMeta.textContent = "预览";
  setHint(analysisActions.includes(action) ? "分析已写入分析区，不会覆盖可发布草稿。" : "草稿已生成。确认后再填入或发送。");
}

function renderReplyDrafts(text) {
  const drafts = parseReplyDrafts(text);
  els.replyDrafts.replaceChildren(
    ...drafts.map((draft, index) => {
      const button = makeButton(draft.label, "", () => selectReplyDraft(drafts, index));
      button.dataset.draft = String(index);
      return button;
    })
  );
  if (drafts[0]) selectReplyDraft(drafts, 0);
  switchTab("replies");
}

function renderReplyAudit() {
  if (!els.replyAuditList) return;
  const text = els.output?.value.trim() || "";
  const result = auditReplyQuality(text, {
    ...(currentContext || {}),
    instruction: els.instruction?.value.trim() || "",
  });
  els.replyAuditList.replaceChildren();
  const head = document.createElement("li");
  head.className = "head";
  head.textContent = result.empty ? "还没有评论草稿可以自检。" : `${replyQualitySummary(result)}（命中率 ${result.score}%）`;
  els.replyAuditList.append(head);
  if (!result.empty) {
    for (const item of result.checks) {
      const row = document.createElement("li");
      row.className = item.skipped ? "guide" : item.ok ? "ok" : "fail";
      const mark = item.skipped ? "·" : item.ok ? "✓" : "✗";
      row.textContent = `${mark} ${item.id}. ${item.label}${item.detail && !item.ok ? `：${item.detail}` : item.skipped ? "：生成时约束" : ""}`;
      els.replyAuditList.append(row);
    }
  }
  els.replyAuditList.hidden = false;
  setHint(result.empty ? "先生成或粘贴一条评论草稿，再点评论自检。" : "评论自检按对准原帖、信息增量、对话潜力和分寸核对硬指标。");
}

function selectReplyDraft(drafts, index) {
  const draft = drafts[index];
  if (!draft) return;
  els.output.value = draft.text;
  updateCharCount();
  renderReplyAudit();
  els.replyDrafts.querySelectorAll("[data-draft]").forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.draft) === index);
  });
}

function snapshotGenerationContext() {
  lockedGenerationContext = {
    ...(currentContext || {}),
    instruction: els.instruction?.value.trim() || "",
    language: els.language?.value || "",
    tone: els.tone?.value || "",
    style: currentWritingPrefs().style,
    formatGroup: currentWritingPrefs().formatGroup,
    format: currentWritingPrefs().format,
    draft: els.output?.value.trim() || "",
  };
  return lockedGenerationContext;
}

function isContentLocked() {
  return busyDepth > 0 || contentFrozen;
}

function freezeGenerationContent() {
  if (contentFrozen) return snapshotGenerationContext();
  snapshotGenerationContext();
  lockedPostTabId = sourceTabId || postTabId;
  contentFrozen = true;
  return lockedGenerationContext;
}

function thawGenerationContent() {
  contentFrozen = false;
  lockedGenerationContext = null;
  lockedPostTabId = null;
}

function setFormLocked(locked) {
  document.body.dataset.contentLocked = locked ? "1" : "0";
  if (els.output) els.output.readOnly = locked;
  if (els.instruction) els.instruction.readOnly = locked;
  if (els.language) els.language.disabled = locked;
  if (els.tone) els.tone.disabled = locked;
  if (els.style) els.style.disabled = locked;
  if (els.styleGroup) els.styleGroup.disabled = locked;
  if (els.styleAuditBtn) els.styleAuditBtn.disabled = locked;
  if (els.contentAuditBtn) els.contentAuditBtn.disabled = locked;
  if (els.contentBuildAuditBtn) els.contentBuildAuditBtn.disabled = locked;
  if (els.contentBuildBtn) els.contentBuildBtn.disabled = locked;
  if (els.replyAuditBtn) els.replyAuditBtn.disabled = locked;
}

function setGenerationBusyLabel(label) {
  if (label && els.busyTitle) els.busyTitle.textContent = label;
}

function applyBusyChrome(label) {
  const active = busyDepth > 0;
  busy = active;
  const keep = new Set(["openOptions", "closeSettings", "llmStatus", "confirmCancel", "confirmOk", "cancelGenerateBtn", "simpleToggle"]);
  document.querySelectorAll("button").forEach((button) => {
    if (keep.has(button.id) || button.dataset.tab || button.dataset.themeChoice) return;
    button.disabled = active;
  });
  if (els.refreshContext) els.refreshContext.disabled = active;
  if (els.backToPost) els.backToPost.disabled = active;
  document.body.dataset.busy = active ? "1" : "0";
  if (els.busyOverlay) els.busyOverlay.hidden = !active;
  if (active && label) setGenerationBusyLabel(label);
  if (els.busyLockMeta) {
    const title = lockedGenerationContext?.pageTitle || currentContext?.pageTitle || currentContext?.author || "当前材料";
    els.busyLockMeta.textContent = active ? `已锁定：${title}。切换浏览器标签也不会改动这里。` : "当前内容已锁定。切换浏览器标签也不会改动这里。";
  }
}

function beginGenerationLock(label) {
  busyDepth += 1;
  if (!lockedPostTabId) lockedPostTabId = sourceTabId || postTabId;
  setFormLocked(true);
  applyBusyChrome(label);
}

function endGenerationLock() {
  if (busyDepth <= 0) return;
  busyDepth -= 1;
  if (busyDepth === 0) {
    thawGenerationContent();
    setFormLocked(false);
    applyBusyChrome();
    updateCharCount();
    syncPageActionState();
  } else {
    applyBusyChrome();
  }
}

function activeGenerationContext() {
  return lockedGenerationContext || currentContext || {};
}

function formatPublishDraft(action, text, context = {}) {
  const draftActions = ["post", "reply", "quote", "rewrite", "recreate", "thread", "shorten", "translate", "brand", "hook", "headlines", "variants"];
  const cleaned = draftActions.includes(action) ? stripAiFlavor(text) : String(text || "");
  if (["github", "gitlab", "gitee", "npm", "pypi", "huggingface", "wechat"].includes(context?.sourceKind) && ["post", "rewrite", "recreate", "thread", "shorten", "translate", "brand"].includes(action)) {
    return ensureSourceTweetDraft(cleaned, { ...context, language: els.language?.value || "zh" });
  }
  return cleaned;
}

function buildGenerationContext(action) {
  const context = { ...activeGenerationContext() };
  const draft = String(context.draft || els.output.value.trim());
  if ((action === "rewrite" || action === "shorten" || action === "check") && draft) {
    context.selection = draft;
  }
  return context;
}

async function extractKeywords() {
  keywordCacheKey = "";
  aiKeywords = [];
  selectedKeywords = [];
  searchInputManual = false;
  await generate("keywords");
}

async function ensureAiKeywords() {
  const key = makeKeywordCacheKey();
  if (aiKeywords.length && keywordCacheKey === key) {
    renderKeywords(aiKeywords);
    return;
  }
  if (!hasPageContent()) {
    renderKeywords([]);
    setHint("请先读取当前材料，再生成同类搜索标签。", true);
    return;
  }
  if (isContentLocked()) return;
  const requestId = ++keywordRequestId;
  renderKeywords([], "loading");
  await generate("keywords");
  if (requestId !== keywordRequestId) return;
}

async function searchSimilar() {
  const query = buildSearchQueryWithOps({
    base: currentSearchQuery(),
    exclude: els.excludeInput?.value || "",
    lang: els.langInput?.value.trim() || "",
    since: els.sinceInput?.value || "",
    until: els.untilInput?.value || "",
    minFaves: els.minFavesInput?.value || "",
    minRetweets: els.minRetweetsInput?.value || "",
    minReplies: els.minRepliesInput?.value || "",
    withinTime: els.withinTimeInput?.value.trim() || "",
    urlHost: els.urlHostInput?.value.trim() || "",
    mention: els.mentionInput?.value.trim() || "",
    toHandle: els.toHandleInput?.value.trim() || "",
    list: els.listInput?.value.trim() || "",
    verified: Boolean(els.verifiedInput?.checked),
    follows: Boolean(els.followsInput?.checked),
    hasEngagement: Boolean(els.engagementInput?.checked),
    safe: Boolean(els.safeInput?.checked),
    replies: els.replyFilterSearch?.value || "",
    media: els.mediaFilterSearch?.value || "",
  });
  if (!query) return setHint("请先选择标签，或填写搜索词。", true);
  els.searchInput.value = query;
  if (previewMode) {
    renderSearchResults(PREVIEW_CONTEXT.searchResults);
    renderSavedSearches([query]);
    setHint(`预览搜索：${query}`);
    return;
  }
  try {
    await send("SAVE_SEARCH", { query });
    runSafe(() => markChecklist("search"));
    await renderSavedSearches();
    const keepSource = Boolean(currentContext?.sourceKind && currentContext.sourceKind !== "x");
    const result = await send("SEARCH_X", { query, latest: searchTab !== "top", active: !keepSource });
    searchTabId = result.tabId;
    setHint(`已在新标签页搜索：${query}。当前材料还在，可点「${isXSource() ? "回到当前帖" : "打开 X 发帖页"}」。`);
    updateBackToPost();
    await waitForTab(searchTabId);
    await reloadSearchResults();
  } catch (error) {
    setHint(error.message || String(error), true);
  }
}

async function reloadSearchResults() {
  if (previewMode) {
    renderSearchResults(PREVIEW_CONTEXT.searchResults);
    setHint("已读取预览搜索结果。");
    return;
  }
  try {
    const tab = await getSearchTab();
    let lastError = null;
    for (let i = 0; i < 8; i += 1) {
      try {
        const response = await sendToTab(tab.id, { type: "GET_SEARCH_RESULTS" });
        if (!response?.ok) throw new Error(response?.error || "还不能读取搜索结果。");
        renderSearchResults(response.result || []);
        setHint(`已读取 ${response.result?.length || 0} 条相关帖。当前材料没有被替换。`);
        return;
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    }
    throw lastError || new Error("还不能读取搜索结果。");
  } catch (error) {
    setHint(error.message || String(error), true);
  }
}

async function bookmarkCurrent() {
  if (!(await ensurePageContent())) return;
  if (previewMode) {
    const ok = await confirmAction("确认收藏当前帖？", "预览模式不会点击 X 收藏，只演示确认步骤。");
    if (!ok) return setHint("已取消收藏。");
    els.bookmarkBtn.textContent = "已收藏";
    setHint("预览模式不会点击 X 收藏。");
    return;
  }
  const removing = Boolean(currentContext?.bookmarked);
  const ok = await confirmAction(
    removing ? "确认取消收藏当前帖？" : "确认收藏当前帖？",
    removing ? "这会点击 X 页面上的取消收藏按钮，并更新本地列表。" : "这会点击 X 页面上的收藏按钮，并记入本地列表。"
  );
  if (!ok) return;
  try {
    const tab = await getPostTab();
    const response = await sendToTab(tab.id, { type: removing ? "UNBOOKMARK_TWEET" : "BOOKMARK_TWEET" });
    if (!response?.ok) throw new Error(response?.error || "收藏失败");
    if (removing) {
      if (response.result?.bookmarked) throw new Error(response.result?.reason || "取消收藏失败");
      const items = await send("GET_BOOKMARKS");
      const hit = items.find((item) => item.tweetUrl === (currentContext?.tweetUrl || currentContext?.url));
      if (hit) await send("REMOVE_BOOKMARK", { id: hit.id });
      await renderBookmarks();
      els.bookmarkBtn.textContent = "收藏";
      setHint("已取消收藏当前帖。");
      return;
    }
    if (!response.result?.bookmarked) throw new Error(response.result?.reason || "收藏失败");
    await send("SAVE_BOOKMARK", {
      author: currentContext?.author || "",
      tweetText: currentContext?.tweetText || "",
      tweetUrl: currentContext?.tweetUrl || currentContext?.url || "",
    });
    await renderBookmarks();
    els.bookmarkBtn.textContent = "已收藏";
    setHint(response.result.already ? "当前帖本来就已收藏，已同步到本地列表。" : "已收藏当前帖。");
  } catch (error) {
    setHint(error.message || String(error), true);
  }
}

async function copyOutput() {
  const text = els.output.value.trim();
  if (!text) return setHint("还没有可复制的草稿。", true);
  await navigator.clipboard.writeText(text);
  setHint("已复制到剪贴板。");
}

async function fillComposer(mode, options = {}) {
  if (!(await ensurePageContent())) return;
  const text = els.output.value.trim();
  if (!text) return setHint("还没有可填入的草稿。", true);
  const previousIndex = threadFillIndex;
  const previousStarted = threadFillStarted;
  if (!options.nextThread) {
    threadFillIndex = 0;
    threadFillStarted = false;
  } else threadFillIndex += 1;
  const plan = mode === "post" ? threadFillPlan(text, threadFillIndex) : { text, parts: [], index: 0, done: true, label: "" };
  if (options.nextThread && plan.parts.length < 2) {
    threadFillIndex = previousIndex;
    threadFillStarted = previousStarted;
    return setHint("当前草稿不是线程，没有下一条。", true);
  }
  if (options.nextThread && threadFillIndex >= plan.parts.length) {
    threadFillIndex = previousIndex;
    threadFillStarted = previousStarted;
    return setHint("线程已经填到最后一条。", true);
  }
  const fillText = plan.text;
  const images = mode === "reply" ? [] : await draftImagesForPublish();
  const targetLabel = mode === "reply" ? "当前帖回复框" : "X 发帖弹窗";
  if (mode === "post" && xWeightedLength(fillText) > postLimit && plan.parts.length < 2) {
    const proceed = await confirmAction("草稿超过当前额度", `当前加权 ${xWeightedLength(fillText)} / ${postLimit}。建议先拆成线程。仍要填入当前全文？`);
    if (!proceed) {
      threadFillIndex = previousIndex;
      threadFillStarted = previousStarted;
      setHint("已取消填入。可先点「扩成线程」或「拆线程」。", true);
      return;
    }
  }
  if (mode === "post" && plan.parts.length >= 2 && xWeightedLength(fillText) > postLimit) {
    threadFillIndex = previousIndex;
    threadFillStarted = previousStarted;
    setHint(`当前这条加权 ${xWeightedLength(fillText)} / ${postLimit}，超过额度。请先改短这一条。`, true);
    return;
  }
  const ok = await confirmAction(
    mode === "reply" ? "确认写入回复框？" : "确认写入发帖弹窗？",
    previewMode
      ? `预览模式不会真的写入 X，只演示确认步骤。目标：${targetLabel}。`
      : images.length
        ? `将写入${targetLabel}。\n\n${fillText}\n\n将同时把 ${images.length} 张配图插入发帖框。`
        : `将写入${targetLabel}。\n\n${fillText}`
  );
  if (!ok) {
    threadFillIndex = previousIndex;
    threadFillStarted = previousStarted;
    updateCharCount();
    setHint("已取消填入。");
    return;
  }
  if (previewMode) {
    threadFillIndex = previousIndex;
    threadFillStarted = previousStarted;
    updateCharCount();
    setHint(mode === "reply" ? "预览模式不会填入 X 回复框。" : "预览模式不会填入 X 发帖弹窗。");
    return;
  }
  try {
    holdSourceWhileOpeningX();
    const tab = await ensurePublishTab();
    await focusTab(tab.id);
    let response = await sendComposerPayload(tab.id, {
      type: "FILL_COMPOSER",
      payload: { text: fillText, mode, images, alt: draftImageState?.alt || "" },
    });
    if (response?.ok && response.result?.step === "confirm-overwrite") {
      const overwrite = await confirmAction("覆盖输入框里的内容？", response.result.reason || "输入框里已有未发送内容。确认后才会覆盖。");
      if (!overwrite) {
        threadFillIndex = previousIndex;
        threadFillStarted = previousStarted;
        updateCharCount();
        setHint("已取消填入。输入框里的原文还在。");
        return;
      }
      response = await sendComposerPayload(tab.id, {
        type: "FILL_COMPOSER",
        payload: { text: fillText, mode, images, alt: draftImageState?.alt || "", overwrite: true },
      });
    }
    if (response?.ok && !response.result?.filled) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      response = await sendComposerPayload(tab.id, {
        type: "FILL_COMPOSER",
        payload: { text: fillText, mode, images, alt: draftImageState?.alt || "" },
      });
      if (response?.ok && response.result?.step === "confirm-overwrite") {
        const overwrite = await confirmAction("覆盖输入框里的内容？", response.result.reason || "输入框里已有未发送内容。确认后才会覆盖。");
        if (!overwrite) {
          threadFillIndex = previousIndex;
          threadFillStarted = previousStarted;
          updateCharCount();
          setHint("已取消填入。输入框里的原文还在。");
          return;
        }
        response = await sendComposerPayload(tab.id, {
          type: "FILL_COMPOSER",
          payload: { text: fillText, mode, images, alt: draftImageState?.alt || "", overwrite: true },
        });
      }
    }
    if (!response?.ok) throw new Error(response?.error || "填入失败");
    if (response.result?.filled) {
      setQuickStep(4);
      threadFillStarted = plan.parts.length >= 2;
      lastAttachMode = mode === "reply" ? "reply" : "post";
      updateCharCount();
    } else {
      threadFillIndex = previousIndex;
      threadFillStarted = previousStarted;
      updateCharCount();
    }
    const step = response.result?.step ? `步骤：${response.result.step}。` : "";
    const altNote = images.length ? (response.result?.altWrote ? "替代文本已写入。" : "替代文本没有写上，请在发帖框里手动补。") : "";
    const threadNote = plan.label ? `线程 ${plan.label}。${plan.done ? "" : "确认发出后可点「填下一条」。"}` : "";
    if (els.fillNextThreadBtn) els.fillNextThreadBtn.hidden = !(threadFillStarted && plan.parts.length >= 2 && !plan.done);
    syncButtonGroups();
    setHint(
      response.result?.filled
        ? mode === "reply"
          ? "已写入当前帖的回复框，请你再确认是否发送。"
          : response.result?.attached
            ? `${threadNote}已写入发帖弹窗，并插入 ${response.result.attached} 张配图。${altNote}请你再确认是否发送。`
            : images.length
              ? `${step}${threadNote}${response.result?.mediaReason || "文字已写入发帖弹窗，但配图没有插入。"}${altNote}`
              : `${step}${threadNote}已写入发帖弹窗，请你再确认是否发送。`
        : `${step}${response.result?.reason || "填入失败"}。可点「复制」后手动粘贴。`,
      !response.result?.filled || (images.length && !response.result?.attached)
    );
    showFillRecover(Boolean(response.result?.filled && images.length && !response.result?.attached) || !response.result?.filled);
  } catch (error) {
    threadFillIndex = previousIndex;
    threadFillStarted = previousStarted;
    updateCharCount();
    setHint(`${error.message || "当前页无法填入"}。可点「复制」后手动粘贴。`, true);
  }
}

async function sendDraft(mode) {
  if (!(await ensurePageContent())) return;
  const text = els.output.value.trim();
  if (!text) return setHint("还没有可发送的草稿。", true);
  const plan = mode === "post" ? threadFillPlan(text, threadFillIndex) : { text, parts: [], label: "", done: true };
  const sendText = plan.text || text;
  const label = mode === "reply" ? "评论" : "帖子";
  if (xWeightedLength(sendText) > postLimit && (mode === "reply" || plan.parts.length < 2)) {
    setHint(`当前加权 ${xWeightedLength(sendText)} / ${postLimit}，超过额度。请先拆成线程或改短后再发送。`, true);
    return;
  }
  if (previewMode) {
    const ok = await confirmAction(`确认发送这条${label}？`, "预览模式不会真的发到 X，只演示确认步骤。");
    setHint(ok ? `预览模式不会发送${label}。` : "已取消发送。");
    return;
  }
  const images = mode === "reply" ? [] : await draftImagesForPublish();
  const ok = await confirmAction(
    `确认发送这条${label}？`,
    images.length ? `发送前请再看一遍草稿。将同时插入 ${images.length} 张配图。插件不会自动连发。` : "发送前请再看一遍草稿。插件不会自动连发。"
  );
  if (!ok) return;
  try {
    holdSourceWhileOpeningX();
    const tab = await ensurePublishTab();
    await focusTab(tab.id);
    const response = await sendComposerPayload(tab.id, {
      type: "SUBMIT_COMPOSER",
      payload: { text: sendText, mode, images, alt: draftImageState?.alt || "" },
    });
    if (!response?.ok) throw new Error(response?.error || "发送失败");
    if (response.result?.submitted) {
      if (mode === "post") {
        lastPostAt = new Date().toISOString();
        await send("SAVE_LAST_POST_AT", { value: lastPostAt });
        await rememberDraftHistory("published", sendText);
        await markLibraryPublished(currentContext?.url || currentContext?.tweetUrl || "");
      }
      const sourceUrl = currentContext?.tweetUrl || currentContext?.url || "";
      const threadNote = plan.label ? `线程 ${plan.label}。` : "";
      const altNote = images.length ? (response.result?.altWrote ? "替代文本已写入。" : "替代文本没有写上。") : "";
      const sourceNote = currentContext?.sourceKind && currentContext.sourceKind !== "x" && sourceUrl
        ? `来源页还在：${sourceUrl}`
        : "";
      if (els.fillNextThreadBtn) els.fillNextThreadBtn.hidden = !(threadFillStarted && plan.parts.length >= 2 && !plan.done);
      syncButtonGroups();
      const verified = await verifyComposerSubmit(tab.id, mode, sendText);
      const verifyNote = verified ? "请在 X 页面确认是否发出。" : "输入框里还留着原文，请到 X 页面确认是否发出。";
      if (!verified) showFillRecover(true);
      const nextNote = plan.parts.length >= 2 && !plan.done ? "确认发出后可点「填下一条」。" : "";
      setHint([`已提交${label}。${verifyNote}`, threadNote, nextNote, altNote, sourceNote].filter(Boolean).join(" "), !verified);
    } else {
      setHint(response.result?.reason || "已填入，但还没有发出。", true);
    }
  } catch (error) {
    setHint(error.message || String(error), true);
  }
}

async function saveCurrentMaterial() {
  if (!(await ensurePageContent())) return;
  const text = pageBodyText();
  if (!text) return setHint("还没有可入库的材料。", true);
  if (previewMode) {
    setHint("预览模式不会写入素材库。");
    return;
  }
  await send("SAVE_LIBRARY_ITEM", {
    text: text.slice(0, 4000),
    url: currentContext?.tweetUrl || currentContext?.url || "",
    author: currentContext?.author || "",
    source: currentContext?.pageTitle || "",
    tag: currentContext?.sourceKind && currentContext.sourceKind !== "x" ? currentContext.sourceKind : "x",
  });
  await renderLibrary();
  runSafe(() => markChecklist("save"));
  setHint("已把当前材料收入素材库。");
}

async function markLibraryPublished(url) {
  if (previewMode || !url) return;
  const items = await send("GET_LIBRARY");
  const hit = items.find((item) => item.url === url);
  if (!hit) return;
  await send("UPDATE_LIBRARY_ITEM", { id: hit.id, patch: { status: "已发布", publishedUrl: url } });
}

async function saveOutput() {
  const text = els.output.value.trim();
  if (!text) return setHint("还没有可入库的内容。", true);
  if (previewMode) {
    setHint("预览模式不会写入素材库。");
    return;
  }
  const saved = await send("SAVE_LIBRARY_ITEM", {
    text,
    url: currentContext?.url || "",
    author: currentContext?.author || "",
    source: currentContext?.tweetText || currentContext?.selection || "",
    tag: els.libraryTagInput?.value.trim() || (currentContext?.sourceKind && currentContext.sourceKind !== "x" ? currentContext.sourceKind : ""),
  });
  await renderLibrary();
  runSafe(() => markChecklist("save"));
  setHint(saved?.trimmed ? "已收入素材库。素材已达 200 条上限，最旧记录已被裁掉，建议先导出。" : "已收入素材库。");
}

async function renderLibrary() {
  const items = previewMode ? [] : await send("GET_LIBRARY");
  const statusFilter = els.libraryStatusFilter?.value || "";
  const visible = items.filter((item) => {
    const hay = `${item.text || ""} ${item.tag || ""} ${item.url || ""} ${item.status || ""}`.toLowerCase();
    return hay.includes(libraryFilterText.trim().toLowerCase()) && (!statusFilter || item.status === statusFilter);
  });
  if (!items.length) {
    els.library.replaceChildren(metaText("素材库还是空的。可以收入当前材料，或在生成草稿后点「入库」。"));
    return;
  }
  if (items.length >= 180) setHint(`素材库已有 ${items.length} 条，接近 200 条上限，建议先导出。`);
  if (!previewMode) {
    runSafe(async () => {
      const usage = await send("GET_STORAGE_USAGE");
      if (usage?.quota && usage.bytes / usage.quota > 0.8) {
        setHint("本机存储已超过八成，建议先导出备份再清理。", true);
      }
    });
  }
  if (!visible.length) {
    els.library.replaceChildren(metaText("没有符合筛选条件的素材。"));
    return;
  }
  els.library.replaceChildren(
    ...visible.map((item) => {
      const article = document.createElement("article");
      article.dataset.id = item.id;
      article.append(
        textEl("p", `${item.status || "待改写"} · ${item.tag || "素材"}`, "who"),
        textEl("p", item.text),
        actionRow([
          makeButton("用作草稿", "tonal", () => {
            els.output.value = item.text;
            updateCharCount();
          }),
          item.url ? makeButton("打开来源", "outlined", () => runSafe(() => openUrl(item.url))) : null,
        ]),
        actionRow([
          makeButton("展开", "outlined", () => article.classList.toggle("expanded")),
          makeButton("已发布", "outlined", () =>
            runSafe(async () => {
              await send("UPDATE_LIBRARY_ITEM", { id: item.id, patch: { status: "已发布" } });
              await renderLibrary();
            })
          ),
          makeButton("改标签", "outlined", () =>
            runSafe(async () => {
              const tag = els.libraryTagInput?.value.trim() || "";
              await send("UPDATE_LIBRARY_ITEM", { id: item.id, patch: { tag } });
              await renderLibrary();
            })
          ),
          makeButton("删除", "outlined", () =>
            runSafe(async () => {
              await send("REMOVE_LIBRARY_ITEM", { id: item.id });
              await renderLibrary();
            })
          ),
        ])
      );
      return article;
    })
  );
  syncButtonGroups();
}

async function renderBookmarks() {
  const items = previewMode
    ? [{ id: "preview", author: "示例作者 @builder", tweetText: PREVIEW_CONTEXT.tweetText, tweetUrl: PREVIEW_CONTEXT.url }]
    : await send("GET_BOOKMARKS");
  const statusFilter = els.bookmarkStatusFilter?.value || "";
  const visible = items.filter((item) => {
    const haystack = `${item.author || ""} ${item.tweetText || ""} ${item.note || ""} ${item.tag || ""} ${item.status || ""}`.toLowerCase();
    if (bookmarkFilterText.trim() && !haystack.includes(bookmarkFilterText.trim().toLowerCase())) return false;
    if (statusFilter && item.status !== statusFilter) return false;
    return true;
  });
  if (!items.length) {
    els.bookmarkList.replaceChildren(metaText("还没有收藏。打开当前帖后可点「收藏」。"));
    return;
  }
  if (items.length >= 180) {
    setHint(`本地收藏已有 ${items.length} 条，接近 200 条上限。`);
  }
  if (!visible.length) {
    els.bookmarkList.replaceChildren(metaText("没有符合筛选条件的收藏。"));
    return;
  }
  els.bookmarkList.replaceChildren(
    ...visible.map((item) => {
      const article = document.createElement("article");
      const note = document.createElement("input");
      note.type = "text";
      note.placeholder = "备注";
      note.value = item.note || "";
      const tag = document.createElement("input");
      tag.type = "text";
      tag.placeholder = "标签";
      tag.value = item.tag || "";
      const status = document.createElement("select");
      for (const value of ["", "待回复", "待二创", "已处理"]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value || "未标记";
        status.append(option);
      }
      status.value = item.status || "";
      const saveMeta = () =>
        runSafe(async () => {
          if (previewMode) return;
          await send("UPDATE_BOOKMARK", { id: item.id, patch: { note: note.value.trim(), tag: tag.value.trim(), status: status.value } });
          setHint("已保存收藏备注。");
        });
      note.addEventListener("change", saveMeta);
      tag.addEventListener("change", saveMeta);
      status.addEventListener("change", saveMeta);
      const fields = document.createElement("div");
      fields.className = "card-fields";
      fields.append(labeledField("备注", note), labeledField("标签", tag), labeledField("状态", status));
      article.append(
        textEl("p", `${item.author || "已收藏"}${item.status ? ` · ${item.status}` : ""}`, "who"),
        textEl("p", item.tweetText || ""),
        fields,
        actionRow([
          makeButton("打开", "outlined", () => runSafe(() => openUrl(item.tweetUrl))),
          makeButton("对照", "outlined", () => {
            els.instruction.value = `对照这条收藏：${item.tweetText || ""}`;
            setHint("已把收藏写入补充要求，可继续改写或分析。");
          }),
          makeButton("入库", "tonal", () =>
            runSafe(async () => {
              if (previewMode) return;
              await send("SAVE_LIBRARY_ITEM", {
                text: item.tweetText || "",
                url: item.tweetUrl || "",
                author: item.author || "",
                tag: item.tag || "收藏",
                source: "bookmark",
              });
              setHint("已把收藏转入素材库。");
            })
          ),
          makeButton("移除", "outlined", () =>
            runSafe(async () => {
              if (previewMode) return;
              await send("REMOVE_BOOKMARK", { id: item.id });
              await renderBookmarks();
            })
          ),
        ])
      );
      return article;
    })
  );
  syncButtonGroups();
}

async function openUrl(url) {
  if (!url) return setHint("这条结果没有可打开的链接。", true);
  if (!/^https?:\/\//i.test(String(url))) return setHint("只打开 http 或 https 链接。", true);
  if (previewMode) {
    setHint(`预览模式不会跳转：${url}`);
    return;
  }
  const result = await send("OPEN_URL", { url });
  if (String(url).includes("/status/")) postTabId = result.tabId;
  setHint(isXSource() ? "已在新标签页打开，原来的帖子还在。" : "已在新标签页打开，当前材料还留在侧栏。");
}

async function backToPost() {
  if (isContentLocked()) {
    setHint("生成中无法切换页面，当前内容已锁定。", true);
    return;
  }
  if (previewMode) {
    setHint("预览模式没有可返回的帖子页。");
    return;
  }
  try {
    if (currentContext?.sourceKind && currentContext.sourceKind !== "x") holdSourceWhileOpeningX();
    const tab = currentContext?.sourceKind && currentContext.sourceKind !== "x" ? await ensurePublishTab() : await getPostTab();
    await focusTab(tab.id);
    if (currentContext?.sourceKind && currentContext.sourceKind !== "x") {
      setHint("已打开 X 页面。当前材料仍保留在侧栏，可继续改写后再填入发帖框。");
      return;
    }
    await refreshContext();
    setHint("已回到当前帖。");
  } catch (error) {
    setHint(error.message || String(error), true);
  }
}

async function focusTab(tabId) {
  if (!tabId) return;
  await send("FOCUS_TAB", { tabId });
}

function isRuntimeAlive() {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

function friendlyRuntimeError(error) {
  const message = error?.message || String(error || "");
  if (/Extension context invalidated|message port closed|Receiving end does not exist/i.test(message)) {
    return "插件刚重载过。请重新打开侧栏，并刷新 x.com 页面。";
  }
  return message || "操作失败。";
}

function runSafe(task) {
  Promise.resolve()
    .then(task)
    .catch((error) => setHint(friendlyRuntimeError(error), true));
}

async function send(type, payload) {
  if (!isRuntimeAlive()) throw new Error("Extension context invalidated");
  let response = await chrome.runtime.sendMessage({ type, payload });
  if (!response?.ok && /未知请求|未知页面请求|插件后台没有响应/.test(response?.error || "插件后台没有响应")) {
    await new Promise((resolve) => setTimeout(resolve, 120));
    response = await chrome.runtime.sendMessage({ type, payload });
  }
  if (!response?.ok) throw new Error(response?.error || "插件后台没有响应");
  return response.result;
}

async function generateWithModel(payload) {
  if (!hasPageContent({ ...(currentContext || {}), ...(payload.context || {}) })) {
    throw new Error(PAGE_REQUIRED_HINT);
  }
  const settings = { ...(await send("GET_SETTINGS")), ...currentWritingPrefs() };
  const origin = originFromBaseUrl(settings.baseUrl);
  const allowed = await chrome.permissions.contains({ origins: [origin] });
  if (!allowed) throw new Error(`请先在「设置」里保存并授权：${origin}`);
  const messages = buildMessages({
    action: payload.action,
    settings,
    context: payload.context || {},
    instruction: payload.instruction || "",
  });
  return chatCompletion(settings, messages, {
    temperature: temperatureForAction(payload.action, settings.temperature),
    signal: payload.signal,
    onDelta: payload.onDelta,
  });
}

async function generateDraftImage(draft, options = {}) {
  if (!(await ensurePageContent())) return;
  const text = String(draft || "").trim();
  if (!text) throw new Error("请先生成或填写二创草稿，再配图。");
  const count = selectedImageCount();
  if (count === 0) {
    renderDraftImages(null);
    setHint("当前设置为不生成配图。");
    return;
  }
  if (!previewMode) {
    const settings = await send("GET_SETTINGS");
    if (!String(settings.imageModel || "").trim() && !/dall-e|gpt-image|image|minimax/i.test(`${settings.model} ${settings.baseUrl}`)) {
      setHint("已选择配图，但还没有填写生图模型。请先到设置里补上。", true);
      return;
    }
  }
  if (previewMode) {
    renderDraftImages(previewDraftImages(text));
    setHint("预览模式已放入示意配图。");
    return;
  }
  if (!isContentLocked()) freezeGenerationContent();
  beginGenerationLock("正在写配图提示词…");
  try {
    const settings = await send("GET_SETTINGS");
    const spec = xImageSpec(count, activeGenerationContext());
    if (classifyImageIntent(text, activeGenerationContext() || {}).intent === "proof") {
      setHint("这条主张适合真实截图或数据图。生图不能冒充证据。");
    }
    generationAbort = generationAbort || new AbortController();
    const promptResult = lastImagePlan && options.redrawIndex != null
      ? { text: lastImagePlan.raw }
      : await generateWithModel({
      action: "imagePrompt",
      context: {
        ...buildGenerationContext("recreate"),
        selection: text,
        imageCount: count,
        imageSpec: spec.label,
      },
      instruction: lockedGenerationContext?.instruction || els.instruction.value.trim(),
      signal: generationAbort.signal,
    });
    const plan = parseImagePlan(promptResult.text, count);
    lastImagePlan = plan;
    if (!plan.shots.length) throw new Error("模型没有返回可用的配图提示词。");
    let alt = plan.alt;
    if (!alt) {
      const altResult = await generateWithModel({
        action: "imageAlt",
        context: { ...buildGenerationContext("recreate"), selection: text, imageCount: count },
        instruction: plan.shots.join("\n"),
      });
      alt = altResult.text.trim();
    }
    alt = alt || fallbackImageAlt(text, count);
    const images = [];
    const prompts = [];
    for (let index = 0; index < count; index += 1) {
      if (options.redrawIndex != null && index !== Number(options.redrawIndex) && draftImageState?.images?.[index]) {
        images.push(draftImageState.images[index]);
        prompts.push(lastImagePrompts[index] || "");
        continue;
      }
      if (generationAbort?.signal.aborted) throw new Error("已停止生成。");
      setGenerationBusyLabel(`正在生成第 ${index + 1}/${count} 张配图…`);
      const prompt = composeXImagePrompt({
        shot: plan.shots[index],
        series: plan.series,
        type: plan.type,
        draft: text,
        context: activeGenerationContext(),
        count,
        index,
        spec,
      });
      prompts.push(prompt);
      const result = await generateImage(settings, prompt, 1, { spec, signal: generationAbort?.signal });
      const src = await compressImageSrc(result.images[0].src, spec);
      images.push({
        src,
        alt: `${alt}（${index + 1}/${count}）`,
      });
    }
    lastImagePrompts = prompts;
    renderDraftImages({
      images,
      alt,
      prompt: prompts[0] || promptResult.text.trim(),
    });
    const imageType = plan.type || classifyImageIntent(text, activeGenerationContext() || {}).label;
    setHint(`已按「${imageType}」生成 ${images.length} 张配图，规格按 ${spec.aspectRatio} 适配 X。填入或发送时会插入发帖框。`);
  } catch (error) {
    if (lastImagePlan) setHint(`配图失败，分镜还在。可点「重配图」重试。${error.message || error}`, true);
    throw error;
  } finally {
    endGenerationLock();
  }
}

function selectedImageCount() {
  const value = Number(els.imageCount?.value);
  if (value === 0) return 0;
  return Math.min(4, Math.max(1, Number.isFinite(value) ? value : 1));
}

async function loadImageCount() {
  let stored = null;
  try {
    stored = previewMode
      ? localStorage.getItem(IMAGE_COUNT_KEY)
      : (await chrome.storage.local.get(IMAGE_COUNT_KEY))[IMAGE_COUNT_KEY];
  } catch {
    stored = null;
  }
  if (els.imageCount && stored !== null && stored !== undefined && stored !== "") {
    const value = String(stored);
    if ([...els.imageCount.options].some((option) => option.value === value)) els.imageCount.value = value;
  }
  syncImageCountLabel();
  if (Number(els.imageCount?.value) === 4) {
    setHint("研究样本里多数高浏览图片帖只用 1 张图。当前仍沿用你保存的 4 张。");
  }
}

async function saveImageCount() {
  const value = String(selectedImageCount());
  if (previewMode) localStorage.setItem(IMAGE_COUNT_KEY, value);
  else await chrome.storage.local.set({ [IMAGE_COUNT_KEY]: value });
}

function bindImageCount() {
  if (!els.imageCount || els.imageCount.dataset.bound === "1") return;
  els.imageCount.dataset.bound = "1";
  els.imageCount.addEventListener("change", () => {
    syncImageCountLabel();
    if (selectedImageCount() === 0) renderDraftImages(null);
    runSafe(saveImageCount);
  });
}

function bindImagePreview() {
  if (!els.imagePreview || els.imagePreview.dataset.bound === "1") return;
  els.imagePreview.dataset.bound = "1";
  els.closeImagePreview?.addEventListener("click", closeImagePreview);
  els.prevImagePreview?.addEventListener("click", () => stepImagePreview(-1));
  els.nextImagePreview?.addEventListener("click", () => stepImagePreview(1));
  els.imagePreview.addEventListener("click", (event) => {
    if (event.target === els.imagePreview) closeImagePreview();
  });
  els.imagePreview.addEventListener("keydown", (event) => trapDialogFocus(els.imagePreview, event));
}

function openImagePreview(index) {
  const images = draftImageState?.images || [];
  if (!images.length || !els.imagePreview) return;
  imagePreviewIndex = Math.min(images.length - 1, Math.max(0, index));
  renderImagePreview();
  els.imagePreview.hidden = false;
  els.closeImagePreview?.focus();
}

function closeImagePreview() {
  if (els.imagePreview) els.imagePreview.hidden = true;
}

function stepImagePreview(delta) {
  const images = draftImageState?.images || [];
  if (images.length < 2) return;
  imagePreviewIndex = (imagePreviewIndex + delta + images.length) % images.length;
  renderImagePreview();
}

function renderImagePreview() {
  const images = draftImageState?.images || [];
  const item = images[imagePreviewIndex];
  if (!item || !els.imagePreviewImg) return;
  els.imagePreviewImg.src = item.src;
  els.imagePreviewImg.alt = item.alt || "二创配图";
  if (els.imagePreviewMeta) {
    els.imagePreviewMeta.textContent = `${imagePreviewIndex + 1} / ${images.length}${item.alt ? ` · ${item.alt}` : ""}`;
  }
  const many = images.length > 1;
  if (els.prevImagePreview) els.prevImagePreview.hidden = !many;
  if (els.nextImagePreview) els.nextImagePreview.hidden = !many;
}

function syncImageCountLabel() {
  if (!els.draftImageCount) return;
  const count = selectedImageCount();
  if (count === 0) {
    els.draftImageCount.textContent = "不生成配图";
    return;
  }
  const shown = draftImageState?.images?.length || 0;
  els.draftImageCount.textContent = shown ? `配图 ${shown} 张` : "二创配图";
}

function previewDraftImages(text) {
  const label = String(text || "二创配图").slice(0, 18).replace(/[<>&]/g, "");
  const count = selectedImageCount();
  const spec = xImageSpec(count, currentContext || {});
  const colors = ["#d3e3fd", "#c2e7ff", "#e1e3e1", "#f0f4f9"];
  return {
    alt: `二创配图示意：${label}`,
    prompt: label,
    images: Array.from({ length: count }, (_, index) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${spec.width}" height="${spec.height}"><rect width="${spec.width}" height="${spec.height}" fill="${colors[index % colors.length]}"/><text x="64" y="${Math.round(spec.height / 2)}" fill="#041e49" font-size="42" font-family="sans-serif">${label} ${index + 1}</text></svg>`;
      return {
        src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
        alt: `二创配图示意 ${index + 1}：${label}`,
      };
    }),
  };
}

function renderDraftImages(state) {
  draftImageState = state;
  if (!els.draftMedia || !els.draftImageList) return;
  const images = state?.images || [];
  if (!images.length) {
    els.draftMedia.hidden = true;
    els.draftImageList.replaceChildren();
    closeImagePreview();
    return;
  }
  els.draftMedia.hidden = false;
  els.draftImageList.classList.toggle("is-square", images.length > 1);
  els.draftImageList.classList.toggle("is-single", images.length === 1);
  els.draftImageList.replaceChildren(
    ...images.map((item, index) => {
      const image = document.createElement("img");
      image.src = item.src;
      image.alt = item.alt || state.alt || "二创配图";
      image.title = "双击全屏预览";
      image.addEventListener("dblclick", () => openImagePreview(index));
      return image;
    })
  );
  syncImageCountLabel();
  if (els.draftImageAlt) els.draftImageAlt.textContent = state.alt || "";
  syncButtonGroups();
  fitDraftHeight();
}

function downloadDraftImage() {
  const images = draftImageState?.images || [];
  if (!images.length) return setHint("还没有可下载的配图。", true);
  images.forEach((item, index) => {
    const link = document.createElement("a");
    link.href = item.src;
    link.download = `xops-recreate-${index + 1}.jpg`;
    link.click();
  });
  setHint(`已开始下载 ${images.length} 张配图。发帖时请手动附上，并补替代文本。`);
}

async function draftImagesForPublish() {
  const images = draftImageState?.images || [];
  const ready = [];
  for (const image of images.slice(0, 4)) {
    if (!image?.src) continue;
    ready.push({ src: await imageSrcToDataUrl(image.src), alt: image.alt || "" });
  }
  if (!previewMode) {
    try {
      await chrome.storage.session.set({ "xops.pendingImages": { savedAt: Date.now(), images: ready } });
    } catch {
      // Older Chrome builds still receive images through the tab message.
    }
  }
  return ready;
}

async function imageSrcToDataUrl(src) {
  if (String(src).startsWith("data:")) return src;
  const response = await fetch(src);
  if (!response.ok) throw new Error("配图读取失败，发布时无法插入图片。");
  const blob = await response.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("配图转换失败，发布时无法插入图片。"));
    reader.readAsDataURL(blob);
  });
}

async function copyDraftImageAlt() {
  const alt = draftImageState?.alt || "";
  if (!alt) return setHint("还没有配图说明。", true);
  await navigator.clipboard.writeText(alt);
  setHint("已复制配图说明。");
}

async function copyDraftImagePrompt() {
  const prompt = lastImagePrompts[0] || draftImageState?.prompt || "";
  if (!prompt) return setHint("还没有配图提示词。可先点「重配图」。", true);
  await navigator.clipboard.writeText(prompt);
  setHint("已复制配图提示词。");
}

function toggleApiKeyVisibility() {
  if (!els.settingsApiKey || !els.toggleApiKeyBtn) return;
  const hidden = els.settingsApiKey.type === "password";
  if (hidden && els.settingsApiKey.dataset.masked === "1") {
    els.settingsApiKey.value = storedApiKey;
    els.settingsApiKey.dataset.masked = "0";
  }
  els.settingsApiKey.type = hidden ? "text" : "password";
  els.toggleApiKeyBtn.textContent = hidden ? "隐藏" : "显示";
  els.toggleApiKeyBtn.setAttribute("aria-pressed", hidden ? "true" : "false");
}

async function clearLocalData() {
  const ok = await confirmAction("清除本机素材和记录？", "会删除素材、收藏、草稿历史、搜索记录、观察、今日清单和上次发帖时间。API Key 和模型设置会保留。");
  if (!ok) return setHint("已取消清除。");
  if (previewMode) return setHint("预览模式不会清除本机数据。");
  await send("CLEAR_LOCAL_DATA");
  await renderLibrary();
  await renderBookmarks();
  await renderOpsHome();
  setHint("已清除本机素材和记录。API Key 仍保留。");
}

function onCommandPaletteKey(event) {
  const buttons = [...(els.commandList?.querySelectorAll("button") || [])];
  if (!buttons.length) return;
  const index = buttons.indexOf(document.activeElement);
  if (event.key === "ArrowDown") {
    event.preventDefault();
    buttons[Math.min(buttons.length - 1, index + 1)]?.focus();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    buttons[Math.max(0, index <= 0 ? 0 : index - 1)]?.focus();
  } else if (event.key === "Enter" && index < 0) {
    event.preventDefault();
    buttons[0]?.click();
  }
}

function isXUrl(url) {
  return /^https:\/\/((www|mobile)\.)?(x|twitter)\.com\//.test(url || "");
}

async function getActiveXTab() {
  const activeTabs = await chrome.tabs.query({ active: true });
  const activeX = activeTabs.filter((tab) => tab?.id && isXUrl(tab.url));
  const reading = activeX.find((tab) => /\/(?:status|article)\//.test(tab.url || ""));
  if (reading) return reading;
  if (activeX[0]) return activeX[0];
  const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (active?.id && isXUrl(active.url)) return active;
  const windowTabs = await chrome.tabs.query({ lastFocusedWindow: true });
  const status = windowTabs.find((tab) => isXUrl(tab.url) && /\/(?:status|article)\//.test(tab.url || ""));
  return status || windowTabs.find((tab) => isXUrl(tab.url)) || active;
}

async function getRefreshTab() {
  if (isContentLocked()) {
    const pinned = lockedPostTabId || postTabId;
    if (pinned) {
      try {
        const tab = await chrome.tabs.get(pinned);
        if (isReadableSourceUrl(tab.url)) return tab;
      } catch {
        lockedPostTabId = null;
      }
    }
    throw new Error("生成中已锁定当前材料，切换标签不会刷新侧栏内容。");
  }
  if (shouldPreserveSource() && sourceTabId) {
    try {
      const source = await chrome.tabs.get(sourceTabId);
      if (isReadableSourceUrl(source.url)) return source;
    } catch {
      sourceTabId = null;
    }
  }
  const active = await getActiveSourceTab();
  if (active?.id && searchTabId && active.id === searchTabId && sourceTabId && currentContext?.sourceKind && currentContext.sourceKind !== "x") {
    try {
      const source = await chrome.tabs.get(sourceTabId);
      if (isReadableSourceUrl(source.url)) return source;
    } catch {
      sourceTabId = null;
    }
  }
  if (active?.id && isReadableSourceUrl(active.url)) {
    sourceTabId = active.id;
    if (isXUrl(active.url)) postTabId = active.id;
    return active;
  }
  return getPostTab();
}

async function getActiveSourceTab() {
  const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (active?.id && isReadableSourceUrl(active.url)) return active;
  const activeTabs = await chrome.tabs.query({ active: true });
  const readable = activeTabs.find((tab) => tab?.id && isReadableSourceUrl(tab.url));
  return readable || null;
}

async function getPostTab() {
  if (isContentLocked() && lockedPostTabId) {
    try {
      const tab = await chrome.tabs.get(lockedPostTabId);
      if (isXUrl(tab.url)) return tab;
    } catch {
      lockedPostTabId = null;
    }
  }
  const active = await getActiveXTab();
  if (active?.id && isXUrl(active.url) && /\/(?:status|article)\//.test(active.url || "")) {
    postTabId = active.id;
    return active;
  }
  if (postTabId) {
    try {
      const tab = await chrome.tabs.get(postTabId);
      if (isXUrl(tab.url)) return tab;
    } catch {
      postTabId = null;
    }
  }
  if (active?.id && isXUrl(active.url)) {
    postTabId = active.id;
    return active;
  }
  const windowTabs = await chrome.tabs.query({ lastFocusedWindow: true });
  const status = windowTabs.find((tab) => isXUrl(tab.url) && /\/(?:status|article)\//.test(tab.url || ""));
  if (status) {
    postTabId = status.id;
    return status;
  }
  const anyX = windowTabs.find((tab) => isXUrl(tab.url));
  if (anyX) {
    postTabId = anyX.id;
    return anyX;
  }
  throw new Error("没有打开的 X 标签页。请先打开 x.com，再填入或发送草稿。");
}

async function ensurePublishTab() {
  try {
    return await getPostTab();
  } catch (error) {
    if (!/没有打开的 X 标签页/.test(error?.message || "")) throw error;
    holdSourceWhileOpeningX();
    const tab = await chrome.tabs.create({ url: "https://x.com/compose/post", active: true });
    postTabId = tab.id;
    await waitForTab(tab.id);
    return tab;
  }
}

async function getSearchTab() {
  if (searchTabId) {
    try {
      const tab = await chrome.tabs.get(searchTabId);
      if (String(tab.url || "").includes("/search")) return tab;
    } catch {
      searchTabId = null;
    }
  }
  const active = await getActiveXTab();
  if (active?.id && String(active.url || "").includes("/search")) {
    searchTabId = active.id;
    return active;
  }
  throw new Error("还没有搜索结果页。请先搜索，或打开 X 的搜索页。");
}

async function sendComposerPayload(tabId, message) {
  return sendToTab(tabId, message);
}

async function ensureSourceAccess(tab, interactive = false) {
  if (!tab?.url || isXUrl(tab.url)) return;
  const origin = sourceOriginPattern(tab.url);
  if (!origin) throw new Error("当前页不能读取。");
  const granted = await chrome.permissions.contains({ origins: [origin] });
  if (granted) return;
  if (!interactive) throw new Error("这个网站还没授权。请点「刷新」并允许访问后再读取。");
  const allowed = await chrome.permissions.request({ origins: [origin] });
  if (!allowed) throw new Error("需要授权后才能读取这个网站。请再点一次刷新并允许访问。");
}

async function sendToTab(tabId, message) {
  const expectedRev = chrome.runtime.getManifest().version;
  const tab = await chrome.tabs.get(tabId);
  const file = isXUrl(tab.url) ? "src/content/content.js" : "src/content/source-reader.js";
  const deliver = async () => {
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch (error) {
      const text = error?.message || String(error);
      if (!/Receiving end does not exist|Could not establish connection/i.test(text)) throw error;
      await chrome.scripting.executeScript({
        target: { tabId },
        files: [file],
      });
      return chrome.tabs.sendMessage(tabId, message);
    }
  };
  let response = await deliver();
  const stale = !response
    || /未知页面请求/.test(response?.error || "")
    || (message?.type === "GET_PAGE_CONTEXT" && response?.result?.rev !== expectedRev);
  if (stale) {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [file],
    });
    response = await chrome.tabs.sendMessage(tabId, message);
  }
  if (message?.type === "GET_PAGE_CONTEXT" && response?.result?.rev && response.result.rev !== expectedRev) {
    setHint("页面脚本版本落后，请刷新当前页后再试。", true);
  }
  return response;
}

async function waitForTab(tabId) {
  for (let i = 0; i < 20; i += 1) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === "complete") {
      await new Promise((resolve) => setTimeout(resolve, 800));
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

function updateBackToPost() {
  if (!els.backToPost) return;
  const external = currentContext?.sourceKind && currentContext.sourceKind !== "x";
  els.backToPost.hidden = previewMode || !postTabId || (!searchTabId && !external);
  if (!els.backToPost.hidden) els.backToPost.textContent = external ? "打开 X 发帖页" : "回到当前帖";
}

function switchTab(name) {
  document.querySelector(`#tabBar button[data-tab="${name}"]`)?.click();
}

function updateCharCount() {
  const text = els.output.value.trim();
  const plan = text ? threadFillPlan(text) : { parts: [], label: "" };
  const isThread = plan.parts.length >= 2;
  const weighted = xWeightedLength(text);
  document.body.dataset.thread = isThread ? "1" : "0";
  if (els.fillNextThreadBtn) els.fillNextThreadBtn.hidden = !(isThread && threadFillStarted);
  if (els.threadProgress) {
    els.threadProgress.hidden = !isThread;
    els.threadProgress.textContent = isThread
      ? threadFillStarted
        ? `线程进度：第 ${Math.min(threadFillIndex + 1, plan.parts.length)} / ${plan.parts.length} 条，还剩 ${Math.max(0, plan.parts.length - threadFillIndex - 1)} 条。`
        : `线程进度：尚未填入，共 ${plan.parts.length} 条。`
      : "";
  }
  syncButtonGroups();
  if (els.charCount) {
    els.charCount.hidden = false;
    const overLimit = Boolean(text) && !isThread && weighted > postLimit;
    els.charCount.textContent = text
      ? `${isThread ? `线程 ${plan.parts.length} 条 · ` : ""}加权 ${weighted} / ${postLimit}${overLimit ? " · 超限" : ""}`
      : "";
    els.charCount.classList.toggle("warn", overLimit);
  }
  renderFoldPreview(text);
  document.body.dataset.draft = text ? "filled" : "empty";
  if (text) {
    const current = Number(document.querySelector("#quickSteps [aria-current='step']")?.dataset.step || 1);
    if (current < 3) setQuickStep(3);
  }
  fitDraftHeight();
  const empty = !text;
  [els.copyBtn, els.fillReplyBtn, els.fillPostBtn, els.fillNextThreadBtn, els.saveBtn, els.sendReplyBtn, els.sendPostBtn].forEach((button) => {
    if (button) button.disabled = empty || busy;
  });
  syncPageActionState();
}

function setStatus(text, kind) {
  els.llmStatus.textContent = text;
  els.llmStatus.classList.toggle("ok", kind === "ok");
  els.llmStatus.classList.toggle("bad", kind === "bad");
}

function setHint(text, isError = false) {
  els.hint.textContent = text;
  els.hint.dataset.locked = "1";
  els.hint.style.color = isError ? "var(--bad)" : "";
  els.hint.setAttribute("aria-live", isError ? "assertive" : "polite");
  if (els.snackbar) {
    els.snackbar.hidden = false;
    els.snackbar.textContent = text;
    els.snackbar.dataset.kind = isError ? "bad" : "ok";
    els.snackbar.setAttribute("aria-live", isError ? "assertive" : "polite");
    clearTimeout(setHint.timer);
    setHint.timer = setTimeout(() => {
      els.snackbar.hidden = true;
    }, 4000);
  }
}

function rememberDraft() {
  const text = els.output.value;
  if (!text.trim() && !draftImageState) return;
  const snapshot = { text, images: draftImageState };
  const last = draftUndoStack[draftUndoStack.length - 1];
  if (last && last.text === text) return;
  draftUndoStack.push(snapshot);
  if (draftUndoStack.length > 20) draftUndoStack.shift();
}

function undoDraft() {
  const previous = draftUndoStack.pop();
  if (previous == null) return setHint("没有可撤销的草稿。", true);
  els.output.value = typeof previous === "string" ? previous : previous.text;
  renderDraftImages(typeof previous === "string" ? draftImageState : previous.images);
  updateCharCount();
  setHint("已回到上一版草稿。");
}

async function rememberDraftHistory(action, text) {
  if (previewMode || !String(text || "").trim()) return;
  const context = activeGenerationContext();
  const before = await send("GET_DRAFT_HISTORY");
  await send("PUSH_DRAFT_HISTORY", {
    action,
    text,
    alt: draftImageState?.alt || "",
    url: context.tweetUrl || context.url || currentContext?.tweetUrl || currentContext?.url || "",
  });
  await renderDraftHistory();
  if (Array.isArray(before) && before.length >= 30) setHint("草稿历史已满 30 条，最旧记录已被裁掉。");
}

async function logOp(action, detail) {
  if (previewMode) return;
  await send("APPEND_OPS_LOG", { action, detail });
  await renderOpsLog();
}

async function copyCurrentLink() {
  if (!(await ensurePageContent())) return;
  const url = currentContext?.tweetUrl || currentContext?.url;
  if (!url) return setHint("还没有可复制的来源链接。", true);
  await navigator.clipboard.writeText(url);
  setHint(isXSource() ? "已复制当前帖链接。" : "已复制当前材料链接。");
}

async function openAuthorProfile() {
  if (!(await ensurePageContent())) return;
  const url = authorProfileUrl(currentContext?.handle || currentContext?.author);
  if (!url) return setHint("当前帖没有识别到作者账号。", true);
  await openUrl(url);
}

async function engageCurrent(kind) {
  if (!(await ensurePageContent())) return;
  const turningOff = kind === "like" ? currentContext?.liked : currentContext?.reposted;
  const label = kind === "like" ? (turningOff ? "取消喜欢" : "喜欢") : turningOff ? "取消转发" : "转发";
  if (previewMode) {
    const ok = await confirmAction(`确认${label}当前帖？`, `预览模式不会真的${label}。`);
    setHint(ok ? `预览模式不会${label}。` : `已取消${label}。`);
    return;
  }
  const ok = await confirmAction(`确认${label}当前帖？`, `这会点击 X 页面上的${label}按钮。`);
  if (!ok) return;
  const tab = await getPostTab();
  const type =
    kind === "like" ? (turningOff ? "UNLIKE_TWEET" : "LIKE_TWEET") : turningOff ? "UNREPOST_TWEET" : "REPOST_TWEET";
  const response = await sendToTab(tab.id, { type });
  if (!response?.ok) throw new Error(response?.error || `${label}失败`);
  if (!response.result?.done) throw new Error(response.result?.reason || `${label}失败`);
  await refreshContext();
  await logOp(label, currentContext?.tweetUrl || "");
  setHint(response.result.already ? `当前帖本来就已${label}。` : `已${label}当前帖。`);
}

function runLocalCheck() {
  const result = localPublishCheck(els.output.value, {
    ...(currentContext || {}),
    postLimit,
    needsRealProof: classifyImageIntent(els.output.value, currentContext || {}).intent === "proof",
  });
  renderInsight(result.ok ? ["本地检查通过，仍建议你再读一遍。"] : result.issues, result.fixes);
  switchTab("ops");
  runSafe(() => markChecklist("preflight"));
  setHint(result.ok ? "本地检查通过。" : `本地检查发现 ${result.issues.length} 个问题。`, !result.ok);
}

function showEntities() {
  const entities = extractEntities(`${currentContext?.tweetText || ""}\n${els.output.value}`);
  renderInsight([
    `链接：${entities.urls.join(" ") || "无"}`,
    `提及：${entities.mentions.join(" ") || "无"}`,
    `话题：${entities.hashtags.join(" ") || "无"}`,
  ]);
  switchTab("ops");
}

function showThreadCards() {
  const parts = splitThread(els.output.value);
  if (!parts.length) return setHint("当前草稿拆不出线程。", true);
  renderInsight(parts.map((part, index) => `${index + 1}/ ${part}`));
  switchTab("ops");
}

function compareDraft() {
  const ratio = overlapRatio(els.output.value, currentContext?.tweetText || "");
  renderInsight([
    `与当前材料重合度 ${(ratio * 100).toFixed(0)}%。`,
    ratio > 0.72 ? "重合偏高，建议再改一版。" : "重合度可接受，仍请人工确认事实。",
  ]);
  switchTab("ops");
}

async function saveWatchNow() {
  if (!(await ensurePageContent())) return;
  lastWatch = {
    tweetUrl: currentContext?.tweetUrl || "",
    tweetText: currentContext?.tweetText || "",
    replyCount: currentContext?.replyCount || 0,
    metrics: currentContext?.metrics || {},
    capturedAt: new Date().toISOString(),
  };
  if (!previewMode && lastWatch.tweetUrl) {
    await send("SAVE_WATCH", { key: lastWatch.tweetUrl, snapshot: lastWatch });
  }
  renderContext(currentContext || {});
  setHint("已记下当前现场，之后刷新可看评论和喜欢的变化。");
}

async function searchAuthorPosts() {
  if (!(await ensurePageContent())) return;
  const handle = currentContext?.handle;
  if (!handle) return setHint("当前帖没有识别到作者账号。", true);
  els.searchInput.value = buildSearchQueryWithOps({
    base: currentSearchQuery() || currentContext?.tweetText?.slice(0, 24) || "",
    exclude: els.excludeInput?.value || "",
    fromHandle: handle,
  });
  searchInputManual = true;
  await searchSimilar();
}

async function searchOwnPosts() {
  els.searchInput.value = buildSearchQueryWithOps({
    base: currentSearchQuery() || "",
    fromHandle: "me",
  });
  searchInputManual = true;
  await searchSimilar();
}

async function searchQuestionPosts() {
  els.searchInput.value = buildSearchQueryWithOps({
    base: currentSearchQuery() || currentContext?.tweetText?.slice(0, 24) || "",
    question: true,
  });
  searchInputManual = true;
  await searchSimilar();
}

function scanMentions() {
  if (!isXSource()) return setHint("提及分类只针对 X 帖子。", true);
  const replies = currentContext?.replies || [];
  if (!replies.length) return setHint("还没有读到评论或提及。", true);
  renderInsight(replies.slice(0, 12).map((item) => `${classifyMention(item.text)} · ${item.author || ""}：${item.text}`));
  switchTab("ops");
}

async function showBookmarkTopics() {
  const items = previewMode ? [{ tweetText: PREVIEW_CONTEXT.tweetText }] : await send("GET_BOOKMARKS");
  const topics = bookmarkTopics(items);
  renderInsight(topics.length ? topics.map((item) => `选题：${item}`) : ["收藏里还提炼不出选题。"]);
  switchTab("ops");
}

async function showBookmarkSentences() {
  const items = previewMode ? [{ tweetText: PREVIEW_CONTEXT.tweetText }] : await send("GET_BOOKMARKS");
  const sentences = reusableSentences(items);
  renderInsight(sentences.length ? sentences : ["收藏里还没有可复用的句子。"]);
  switchTab("ops");
}

function normalizeDraftThread() {
  const next = normalizeThreadNumbers(els.output.value);
  if (!next) return setHint("当前草稿是空的。", true);
  els.output.value = next;
  updateCharCount();
  setHint("已规范线程编号。");
}

function showEngagementShares() {
  const snap = engagementSnapshot(currentContext?.metrics || {});
  renderInsight([
    `回复占比 ${shareLabel(snap.replies, snap.interactions)}`,
    `转发占比 ${shareLabel(snap.reposts, snap.interactions)}`,
    `喜欢占比 ${shareLabel(snap.likes, snap.interactions)}`,
    `收藏 ${snap.bookmarks}，喜欢 ${snap.likes}。收藏和喜欢分开看。`,
  ]);
  switchTab("ops");
}

function showMetricNotes() {
  renderInsight(publicMetricNotes());
  switchTab("ops");
}

function applyUtmToDraft() {
  const entities = extractEntities(els.output.value);
  if (!entities.urls.length) return setHint("草稿里还没有可补 UTM 的链接。", true);
  let next = els.output.value;
  for (const url of entities.urls) {
    try {
      next = next.replace(url, buildUtmUrl(url));
    } catch {
      // keep the original url if it is not absolute
    }
  }
  els.output.value = next;
  setHint("已给草稿链接补上 UTM。");
}

async function searchQuoteDiscussion() {
  if (!isXSource()) return setHint("引用讨论只针对 X 帖子。外部材料请先改写成草稿，再搜索同类。", true);
  const url = currentContext?.tweetUrl || currentContext?.url;
  if (!url) return setHint("还没有当前帖链接。", true);
  els.searchInput.value = quoteSearchQuery(url) || url;
  searchInputManual = true;
  await searchSimilar();
}

async function searchConversation() {
  if (!isXSource()) return setHint("整串对话只针对 X 帖子。", true);
  const query = conversationSearchQuery(currentContext?.tweetUrl || currentContext?.url);
  if (!query) return setHint("还没有当前帖 ID，无法搜索整串对话。", true);
  els.searchInput.value = query;
  searchInputManual = true;
  await searchSimilar();
}

async function saveCurrentSearch() {
  const query = currentSearchQuery();
  if (!query) return setHint("请先填写搜索词。", true);
  if (previewMode) {
    renderSavedSearches([query]);
    setHint("预览模式不会保存搜索。");
    return;
  }
  await send("SAVE_SEARCH", { query });
  await renderSavedSearches();
  setHint("已保存这条搜索。");
}

async function renderSavedSearches(previewItems) {
  if (!els.savedSearchChips) return;
  const items = previewItems || (previewMode ? [] : await send("GET_SAVED_SEARCHES"));
  if (!items.length) {
    els.savedSearchChips.replaceChildren(metaText("还没有保存的搜索。"));
    return;
  }
  els.savedSearchChips.replaceChildren(
    ...items.map((query) =>
      makeButton(query, "tonal", () => {
        els.searchInput.value = query;
        searchInputManual = true;
        runSafe(searchSimilar);
      })
    )
  );
}

async function exportLibrary() {
  const items = previewMode ? [] : await send("GET_LIBRARY");
  const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "xops-library.json";
  link.click();
  URL.revokeObjectURL(url);
  setHint(`已导出 ${items.length} 条素材。`);
}

function renderInsight(lines, fixes = []) {
  if (!els.opsInsight) return;
  els.opsInsight.replaceChildren(
    ...lines.map((line) => {
      const card = document.createElement("article");
      card.className = "ops-card";
      card.append(textEl("p", line));
      const fix = fixes.find((item) => item.issue === line);
      if (fix?.action === "append-source") {
        card.append(makeButton("补上来源", "tonal", () => {
          els.output.value = appendMissingSource(els.output.value, currentContext || {});
          updateCharCount();
        }));
      }
      if (fix?.action === "strip-wechat-url") {
        card.append(makeButton("去掉原文地址", "tonal", () => {
          els.output.value = formatPublishDraft("recreate", els.output.value, currentContext || {});
          updateCharCount();
        }));
      }
      if (fix?.action === "split-link") card.append(makeButton("拆到一楼", "tonal", splitDraftLinks));
      if (fix?.action === "need-list") {
        card.append(makeButton("改成清单体", "tonal", () => {
          els.output.value = toBulletList(els.output.value);
          updateCharCount();
        }));
      }
      if (fix?.action === "need-real-image") {
        card.append(makeButton("改附真图", "tonal", skipProofImages));
      }
      return card;
    })
  );
}

async function renderDraftHistory() {
  if (!els.draftHistory) return;
  const items = previewMode ? [] : await send("GET_DRAFT_HISTORY");
  const needle = draftHistoryFilterText.trim().toLowerCase();
  const visible = items.filter((item) => `${item.action || ""} ${item.text || ""} ${item.url || ""}`.toLowerCase().includes(needle));
  if (!items.length) {
    els.draftHistory.replaceChildren(metaText("还没有草稿历史。生成或发布后会出现在这里。"));
    return;
  }
  if (!visible.length) {
    els.draftHistory.replaceChildren(metaText("没有符合检索条件的草稿历史。"));
    return;
  }
  els.draftHistory.replaceChildren(
    ...visible.slice(0, 30).map((item) => {
      const article = document.createElement("article");
      article.append(
        textEl("p", [item.action || "草稿", item.url || ""].filter(Boolean).join(" · "), "who"),
        textEl("p", item.text),
        actionRow([
          makeButton("放进草稿", "tonal", () => {
            rememberDraft();
            els.output.value = item.text;
            updateCharCount();
          }),
          item.url ? makeButton("打开来源", "outlined", () => runSafe(() => openUrl(item.url))) : null,
        ])
      );
      return article;
    })
  );
}

async function renderChecklist() {
  if (!els.checklist) return;
  const stored = previewMode ? {} : await send("GET_CHECKLIST");
  const scoped = checklistScopeState(stored);
  els.checklist.replaceChildren(
    ...CHECKLIST_ITEMS.map(([id, label]) => {
      const row = document.createElement("label");
      row.className = "checklist-item";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = Boolean(scoped[id]);
      box.addEventListener("change", () =>
        runSafe(async () => {
          if (previewMode) return;
          await send("SAVE_CHECKLIST", writeChecklistScope(stored, { ...scoped, [id]: box.checked }));
        })
      );
      row.append(box, document.createTextNode(label));
      return row;
    })
  );
}

async function renderOpsLog() {
  if (!els.opsLog) return;
  const items = previewMode ? [] : await send("GET_OPS_LOG");
  if (!items.length) {
    els.opsLog.replaceChildren(metaText("还没有本轮记录。"));
    return;
  }
  els.opsLog.replaceChildren(
    ...items.slice(0, 8).map((item) => {
      const article = document.createElement("article");
      article.append(textEl("p", item.action || "操作", "who"), textEl("p", item.detail || item.createdAt || ""));
      return article;
    })
  );
}

function fillFeatureFilters() {
  if (!els.featureDomain || els.featureDomain.options.length) return;
  els.featureDomain.replaceChildren(
    ...[{ id: "", name: "全部领域" }, ...CATALOG_DOMAINS].map((domain) => {
      const option = document.createElement("option");
      option.value = domain.id;
      option.textContent = domain.name;
      return option;
    })
  );
}

function renderFeatureCatalog() {
  if (!els.featureList) return;
  fillFeatureFilters();
  const items = filterCatalog(els.featureFilter?.value || "", els.featureDomain?.value || "", els.featureStatus?.value || "");
  const stats = catalogStats();
  if (els.featureCount) {
    els.featureCount.textContent = `显示 ${Math.min(items.length, 80)} / ${items.length}，目录共 ${stats.total} 条`;
  }
  els.featureList.replaceChildren(
    ...items.slice(0, 80).map((item) => {
      const article = document.createElement("article");
      article.append(textEl("p", `${item.id} · ${item.domainName} · ${item.status}`, "who"), textEl("p", item.name));
      return article;
    })
  );
}

async function renderOpsHome() {
  renderFeatureCatalog();
  await renderDraftHistory();
  await renderChecklist();
  await renderOpsLog();
  await renderSavedSearches();
}

async function restoreWatch() {
  if (previewMode) return;
  const map = await send("GET_WATCH");
  const key = currentContext?.tweetUrl || currentContext?.url || "";
  lastWatch = key && map[key] ? map[key] : null;
}

async function replyToVisibleComment(item) {
  if (previewMode) {
    els.instruction.value = `针对这条评论回复：${item.text}`;
    setHint("预览模式只写入补充要求。");
    return;
  }
  const tab = await getPostTab();
  const response = await sendToTab(tab.id, { type: "REPLY_TO_TWEET", payload: { url: item.url } });
  if (!response?.ok) throw new Error(response?.error || "无法打开这条评论的回复框");
  els.instruction.value = `针对这条评论回复：${item.text}`;
  await persistWritingPrefs();
  setHint(response.result?.ready ? "已打开这条评论的回复框，可生成草稿后确认发送。" : response.result?.reason);
}

async function sendQuote() {
  if (!(await ensurePageContent())) return;
  const text = els.output.value.trim();
  if (!text) return setHint("还没有可发送的引用评语。", true);
  if (xWeightedLength(text) > postLimit) {
    setHint(`当前加权 ${xWeightedLength(text)} / ${postLimit}，超过额度。请先改短引用评语。`, true);
    return;
  }
  const ok = await confirmAction("确认发送这条引用？", previewMode ? "预览模式不会真的发到 X。" : "发送前请再看一遍草稿。将写入引用框后提交。插件不会自动连发。");
  if (!ok) return setHint("已取消发送引用。");
  if (previewMode) return setHint("预览模式不会发送引用。");
  const tab = await getPostTab();
  await focusTab(tab.id);
  const images = await draftImagesForPublish();
  let response = await sendComposerPayload(tab.id, {
    type: "SUBMIT_QUOTE",
    payload: { text, images, alt: draftImageState?.alt || "" },
  });
  if (response?.ok && response.result?.step === "confirm-overwrite") {
    const overwrite = await confirmAction("覆盖引用框里的内容？", response.result.reason || "引用框里已有未发送内容。确认后才会覆盖。");
    if (!overwrite) return setHint("已取消引用。引用框里的原文还在。");
    response = await sendComposerPayload(tab.id, {
      type: "SUBMIT_QUOTE",
      payload: { text, images, alt: draftImageState?.alt || "", overwrite: true },
    });
  }
  if (!response?.ok) throw new Error(response?.error || "引用发送失败");
  lastAttachMode = "quote";
  if (response.result?.submitted) {
    const verified = await verifyComposerSubmit(tab.id, "quote", text);
    if (!verified) showFillRecover(true);
    setHint(verified ? "已提交引用。请在 X 页面确认是否发出。" : "已点发送，但引用框里还留着原文。请到 X 页面确认。", !verified);
    return;
  }
  if (response.result?.filled && images.length && !response.result?.attached) showFillRecover(true);
  setHint(response.result?.reason || "引用已填入，但还没有发出。", true);
}

async function openRepostSource() {
  const url = currentContext?.quoteUrl || currentContext?.tweetUrl;
  if (!url) return setHint("还没有可打开的转帖或引用链接。", true);
  await openUrl(url);
}

async function searchCashTag() {
  const tag = (currentContext?.tweetText || "").match(/\$[A-Za-z]{1,6}/)?.[0] || "$";
  els.searchInput.value = tag;
  searchInputManual = true;
  await searchSimilar();
}

async function searchCompetitor() {
  const handle = els.mentionInput?.value.trim() || currentContext?.handle;
  if (!handle) return setHint("请先填写提及账号，或打开一条帖子。", true);
  els.searchInput.value = buildSearchQueryWithOps({
    base: currentSearchQuery() || "",
    fromHandle: handle,
  });
  searchInputManual = true;
  await searchSimilar();
}

async function searchSpaces() {
  els.searchInput.value = buildSearchQueryWithOps({
    base: currentSearchQuery() || currentContext?.tweetText?.slice(0, 24) || "",
    media: "spaces",
  });
  searchInputManual = true;
  await searchSimilar();
}

async function showBookmarkSignals() {
  const items = previewMode ? [{ tweetText: PREVIEW_CONTEXT.tweetText, tag: "选题" }] : await send("GET_BOOKMARKS");
  const signals = highBookmarkSignals(items);
  renderInsight(signals.length ? signals.map((item) => `选题信号：${item}`) : ["还没有高收藏或已标选题的收藏。"]);
  switchTab("ops");
}

async function cleanInvalidBookmarks() {
  if (previewMode) return setHint("预览模式不会清理收藏。");
  const items = await send("GET_BOOKMARKS");
  const bad = invalidBookmarkUrls(items);
  for (const item of bad) await send("REMOVE_BOOKMARK", { id: item.id });
  await renderBookmarks();
  setHint(bad.length ? `已清理 ${bad.length} 条失效收藏链接。` : "没有发现失效收藏链接。");
}

async function showBaseline() {
  const map = previewMode
    ? {
        a: { tweetUrl: "https://x.com/example/status/8", metrics: { replies: "4", likes: "20", views: "8000", bookmarks: "12" } },
        b: { tweetUrl: "https://x.com/example/status/9", metrics: { replies: "9", likes: "40", views: "12000", bookmarks: "30" } },
        c: { tweetUrl: "https://x.com/example/status/10", metrics: { replies: "2", likes: "10", views: "5000", bookmarks: "6" } },
      }
    : await send("GET_WATCH");
  renderInsight([...observeBaseline(map, currentContext), ...premiumNotes(postLimit), ...grokVerifyNotes(els.output.value)]);
  switchTab("ops");
}

function showMediaCheck() {
  renderInsight(mediaAdvice(currentContext || {}));
  switchTab("ops");
}

function showSafetyScan() {
  renderInsight([...safetyScan(currentContext || {}, els.output.value), ...moneyScan(els.output.value)]);
  switchTab("ops");
}

async function exportAnalysis() {
  const payload = {
    context: currentContext || {},
    draft: els.output.value,
    watch: previewMode ? {} : await send("GET_WATCH"),
    exportedAt: new Date().toISOString(),
  };
  downloadJson("xops-analysis.json", payload);
  setHint("已导出本轮分析。");
}

function showVisiblePosts() {
  const posts = currentContext?.visiblePosts || [];
  renderVisiblePosts(posts);
  renderInsight(posts.length ? posts.slice(0, 8).map((item) => `${item.author || ""}：${item.text}`) : ["当前页没有读到可见帖。首页只读取当前可见内容，不做无限滚动采集，也不自动点赞。"]);
  switchTab("ops");
}

async function queueMentions() {
  const posts = [...(currentContext?.replies || []), ...(currentContext?.visiblePosts || [])];
  const pending = posts.filter((item) => classifyMention(item.text) !== "普通提及");
  renderInsight(pending.length ? pending.map((item) => `${classifyMention(item.text)} · ${item.author || ""}：${item.text}`) : ["没有待处理的提问、投诉、合作或采访。"]);
  if (!previewMode) {
    const stored = await send("GET_CHECKLIST");
    const scoped = checklistScopeState(stored);
    await send("SAVE_CHECKLIST", writeChecklistScope(stored, { ...scoped, mentions: false }));
    await renderChecklist();
  }
  switchTab("ops");
}

async function fillQuote() {
  if (!(await ensurePageContent())) return;
  const text = els.output.value.trim();
  if (!text) return setHint("还没有可填入的引用评语。", true);
  if (xWeightedLength(text) > postLimit) {
    setHint(`当前加权 ${xWeightedLength(text)} / ${postLimit}，超过额度。请先改短引用评语。`, true);
    return;
  }
  const images = await draftImagesForPublish();
  const ok = await confirmAction(
    "确认写入引用框？",
    previewMode ? "预览模式不会真的写入 X。目标：引用框。" : images.length ? `将写入引用框。\n\n${text}\n\n将同时把 ${images.length} 张配图插入引用框。` : `将写入引用框。\n\n${text}`
  );
  if (!ok) return setHint("已取消引用。");
  if (previewMode) return setHint("预览模式不会打开引用框。");
  const tab = await getPostTab();
  await focusTab(tab.id);
  let response = await sendComposerPayload(tab.id, { type: "OPEN_QUOTE", payload: { text, images, alt: draftImageState?.alt || "" } });
  if (response?.ok && response.result?.step === "confirm-overwrite") {
    const overwrite = await confirmAction("覆盖引用框里的内容？", response.result.reason || "引用框里已有未发送内容。确认后才会覆盖。");
    if (!overwrite) return setHint("已取消引用。引用框里的原文还在。");
    response = await sendComposerPayload(tab.id, { type: "OPEN_QUOTE", payload: { text, images, alt: draftImageState?.alt || "", overwrite: true } });
  }
  if (!response?.ok) throw new Error(response?.error || "引用失败");
  lastAttachMode = "quote";
  showFillRecover(Boolean(response.result?.filled && images.length && !response.result?.attached) || response.result?.filled === false);
  setHint(
    response.result?.opened
      ? response.result?.filled === false
        ? `${response.result?.reason || "引用框没有写入完整草稿。"}可点「复制」后手动粘贴。`
        : response.result?.attached
          ? `已写入引用框，并插入 ${response.result.attached} 张配图。请你再确认是否发送。`
          : "已写入引用框，请你再确认是否发送。"
      : response.result?.reason,
    Boolean(response.result?.opened && response.result?.filled === false)
  );
}

async function copyProfileLink() {
  const url = authorProfileUrl(currentContext?.handle || currentContext?.author);
  if (!url) return setHint("当前页没有识别到作者账号。", true);
  await navigator.clipboard.writeText(url);
  setHint("已复制主页链接。");
}

function showLengthAdvice() {
  const advice = draftLengthAdvice(els.output.value, postLimit);
  renderInsight([
    `加权长度 ${advice.weighted} / ${advice.limit}`,
    ...(advice.advice.length ? advice.advice : ["长度与提及位置目前没有额外风险。"]),
  ]);
  switchTab("ops");
}

async function exportWatchLog() {
  const map = previewMode ? {} : await send("GET_WATCH");
  downloadJson("xops-watch.json", map);
  setHint("已导出观察记录。");
}

async function exportBookmarks() {
  const items = previewMode ? [] : await send("GET_BOOKMARKS");
  downloadJson("xops-bookmarks.json", items);
  setHint(`已导出 ${items.length} 条收藏。`);
}

async function importBookmarksFile() {
  const file = els.importBookmarksFile?.files?.[0];
  if (!file) return;
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    els.importBookmarksFile.value = "";
    throw new Error("收藏文件不是合法 JSON，请重新选择文件。");
  }
  const items = Array.isArray(parsed) ? parsed : parsed.items || [];
  if (previewMode) {
    setHint("预览模式不会导入收藏。");
    return;
  }
  await send("IMPORT_BOOKMARKS", { items });
  await renderBookmarks();
  setHint(`已导入 ${items.length} 条收藏。`);
  els.importBookmarksFile.value = "";
}

async function importLibraryFile() {
  const file = els.importLibraryFile?.files?.[0];
  if (!file) return;
  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    els.importLibraryFile.value = "";
    throw new Error("素材文件不是合法 JSON，请重新选择文件。");
  }
  const items = Array.isArray(parsed) ? parsed : parsed.items || [];
  if (previewMode) {
    setHint("预览模式不会导入素材。");
    return;
  }
  await send("IMPORT_LIBRARY", { items });
  await renderLibrary();
  setHint(`已导入 ${items.length} 条素材。`);
  els.importLibraryFile.value = "";
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function metaText(text) {
  return textEl("p", text, "meta");
}

function textEl(tag, text, className = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text || "";
  return node;
}

function makeButton(label, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className || "tonal";
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function labeledField(label, control) {
  const field = document.createElement("label");
  field.className = "field";
  const caption = document.createElement("span");
  caption.textContent = label;
  field.append(caption, control);
  return field;
}

function actionRow(buttons) {
  const row = document.createElement("div");
  row.className = "btn-group connected";
  row.setAttribute("role", "group");
  const items = buttons.filter(Boolean);
  row.append(...items);
  items.forEach((button, index) => {
    button.dataset.edge = items.length === 1 ? "both" : index === 0 ? "start" : index === items.length - 1 ? "end" : "middle";
  });
  return row;
}

function renderFoldPreview(text = els.output.value) {
  const preview = foldPreview(text);
  if (els.foldMeta) els.foldMeta.textContent = preview.notes.join(" ");
  if (els.foldMobile) {
    els.foldMobile.textContent = preview.mobileVisible || "（空）";
    if (preview.mobileHidden) els.foldMobile.textContent += `\n—— 显示更多 ——\n${preview.mobileHidden}`;
  }
  if (els.foldDesktop) {
    els.foldDesktop.textContent = preview.desktopVisible || "（空）";
    if (preview.desktopHidden) els.foldDesktop.textContent += `\n—— 显示更多 ——\n${preview.desktopHidden}`;
  }
}

function showFoldPreview() {
  renderFoldPreview();
  if (els.foldPreview) els.foldPreview.open = true;
  renderInsight(foldPreview(els.output.value).notes);
  switchTab("ops");
  runSafe(() => markChecklist("preflight"));
  setHint("已估算折叠线。这是按字宽预演，发出前仍以 X 页面为准。");
}

function showFirstLineCheck() {
  const result = firstLineCheck(els.output.value);
  renderInsight([
    result.first ? `第一行：${result.first}` : "还没有第一行。",
    ...(result.notes.length ? result.notes : ["第一行已有具体工具、问题、数字或判断。"]),
  ]);
  switchTab("ops");
  runSafe(() => markChecklist("preflight"));
}

function showStructureCheck() {
  renderInsight(reusableStructureNotes(els.output.value));
  switchTab("ops");
}

function splitDraftLinks() {
  const result = splitLinksToFirstReply(els.output.value);
  if (!result.urls.length) return setHint("草稿里还没有可拆到一楼的链接。", true);
  rememberDraft();
  els.output.value = result.main;
  firstReplyDraft = result.reply;
  updateCharCount();
  if (els.firstReplyMeta) {
    els.firstReplyMeta.hidden = false;
    els.firstReplyMeta.textContent = `一楼草稿：${result.reply}`;
  }
  if (els.copyFirstReplyBtn) els.copyFirstReplyBtn.hidden = false;
  if (els.fillFirstReplyBtn) els.fillFirstReplyBtn.hidden = false;
  syncButtonGroups();
  renderInsight([
    "主帖已去掉外链，结论留在草稿里。",
    `一楼草稿：${result.reply}`,
    "请先确认主帖，再单独填入或复制一楼。插件不会自动连发。",
  ]);
  switchTab("ops");
  setHint("已拆出主帖和一楼草稿。");
}

async function copyFirstReply() {
  if (!firstReplyDraft) return setHint("还没有一楼草稿。", true);
  await navigator.clipboard.writeText(firstReplyDraft);
  setHint("已复制一楼草稿。");
}

async function fillFirstReply() {
  if (!firstReplyDraft) return setHint("还没有一楼草稿。", true);
  const previous = els.output.value;
  els.output.value = firstReplyDraft;
  try {
    await fillComposer("reply");
  } finally {
    els.output.value = previous;
    updateCharCount();
  }
}

function currentAnglePosts() {
  const seen = new Set();
  const posts = [];
  for (const item of [...(lastSearchResults || []), ...(currentContext?.searchResults || []), ...(currentContext?.visiblePosts || [])]) {
    const key = item.url || item.tweetUrl || item.text || item.tweetText || "";
    if (!key || seen.has(key)) continue;
    seen.add(key);
    posts.push(item);
  }
  return posts;
}

function showAngleGap() {
  renderInsight(angleGapNotes(currentAnglePosts(), els.output.value || currentContext?.tweetText || ""));
  switchTab("ops");
}

async function showHookLibrary() {
  const bookmarks = previewMode
    ? PREVIEW_CONTEXT.searchResults.map((item) => ({ tweetText: item.text }))
    : await send("GET_BOOKMARKS");
  const library = previewMode ? [] : await send("GET_LIBRARY");
  const hooks = hookLibrary([...bookmarks, ...library]);
  renderInsight(hooks.length ? hooks.map((item) => `可复用开头：${item}`) : ["收藏和素材里还没有可复用的开头。先收藏几条高信息帖。"]);
  switchTab("ops");
}

async function goldenWindowHidden() {
  if (previewMode) return localStorage.getItem("xops.hideGolden") === "1";
  const stored = await chrome.storage.local.get("xops.hideGolden");
  if (stored["xops.hideGolden"] === true) return true;
  if (localStorage.getItem("xops.hideGolden") === "1") {
    await chrome.storage.local.set({ "xops.hideGolden": true });
    localStorage.removeItem("xops.hideGolden");
    return true;
  }
  return false;
}

async function setGoldenWindowHidden(hidden) {
  if (previewMode) {
    if (hidden) localStorage.setItem("xops.hideGolden", "1");
    else localStorage.removeItem("xops.hideGolden");
    return;
  }
  await chrome.storage.local.set({ "xops.hideGolden": Boolean(hidden) });
}

async function showGoldenWindow() {
  if (await goldenWindowHidden()) {
    renderInsight(["黄金窗口提醒已关闭。"]);
    const card = document.createElement("article");
    card.className = "ops-card";
    card.append(makeButton("重新打开黄金窗口提醒", "outlined", () => {
      runSafe(async () => {
        await setGoldenWindowHidden(false);
        await showGoldenWindow();
      });
    }));
    els.opsInsight?.append(card);
    switchTab("ops");
    return;
  }
  renderInsight([...goldenWindowNotes(currentContext || {}), "如需关闭此提醒，可点下方按钮。"]);
  const card = document.createElement("article");
  card.className = "ops-card";
  card.append(makeButton("关闭黄金窗口提醒", "outlined", () => {
    runSafe(async () => {
      await setGoldenWindowHidden(true);
      setHint("已关闭黄金窗口提醒。");
    });
  }));
  els.opsInsight?.append(card);
  switchTab("ops");
}

async function showPostingInterval() {
  if (!previewMode) lastPostAt = await send("GET_LAST_POST_AT");
  renderInsight(postingIntervalNotes(previewMode ? new Date(Date.now() - 90 * 60 * 1000).toISOString() : lastPostAt));
  switchTab("ops");
}

async function markChecklist(id) {
  if (previewMode) return;
  const stored = await send("GET_CHECKLIST");
  const scoped = checklistScopeState(stored);
  await send("SAVE_CHECKLIST", writeChecklistScope(stored, { ...scoped, [id]: true }));
  await renderChecklist();
}

function splitCandidates(text) {
  const source = String(text || "").trim();
  const numbered = source
    .split(/(?:^|\n)\s*\d+[\.\/、\)]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (numbered.length >= 2) return numbered;
  return source
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function firstVariant(text) {
  return splitCandidates(text)[0] || "";
}

function renderVariantChips(text) {
  if (!els.variantChips) return;
  const items = splitCandidates(text);
  els.variantChips.hidden = !items.length;
  els.variantChips.replaceChildren(
    ...items.map((item, index) =>
      makeButton(`候选 ${index + 1}`, "tonal", () => {
        rememberDraft();
        const hookOnly = /^(hook|headlines)$/.test(document.body.dataset.lastAction || "");
        els.output.value = hookOnly && els.output.value.trim()
          ? replaceFirstLine(els.output.value, item.split("\n")[0])
          : formatPublishDraft("recreate", item, currentContext || {});
        updateCharCount();
      })
    )
  );
}

function replaceFirstLine(draft, line) {
  const lines = String(draft || "").split("\n");
  const index = lines.findIndex((item) => item.trim());
  if (index < 0) return line;
  lines[index] = line;
  return lines.join("\n");
}

function toBulletList(text) {
  const lines = String(text || "").split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return String(text || "");
  const [first, ...rest] = lines;
  const footer = /^(开源地址|项目地址|GitHub|GitLab|Gitee|Source|Project|链接)[:：]/.test(rest.at(-1) || "") ? rest.pop() : "";
  const bullets = rest.map((line) => (/^[-•*]\s+/.test(line) ? line : `- ${line}`));
  return [first, "", ...bullets, footer ? `\n${footer}` : ""].filter((line, index, all) => line || all[index - 1]).join("\n").trim();
}

function appendMissingSource(text, context = {}) {
  const drafted = formatPublishDraft("recreate", text, context);
  if (context.sourceKind === "wechat") return drafted;
  const url = String(context.tweetUrl || context.url || "").trim();
  if (!url || drafted.includes(url) || drafted.includes(url.replace(/^https?:\/\//, ""))) return drafted;
  return `${drafted}\n\n来源：${url}`;
}

async function writeAnalysisAsDraft() {
  const analysis = els.analysisPane?.textContent.trim();
  if (!analysis) return setHint("还没有可改写的分析。", true);
  els.instruction.value = `根据这段分析写一条可发布草稿：${analysis.slice(0, 400)}`;
  await generate("recreate");
}

function skipProofImages() {
  renderDraftImages(null);
  if (els.imageCount) els.imageCount.value = "0";
  if (els.skipProofImageBtn) els.skipProofImageBtn.hidden = true;
  syncButtonGroups();
  setHint("已跳过生图。请下载或附上真实截图后再发。");
}

function applyVoicePreset() {
  const value = els.voicePreset?.value || "";
  if (value === "tech-zh") {
    els.tone.value = "builder";
    els.instruction.value = "面向中文科技读者，少营销，保留术语，来源可核对。";
    runSafe(persistWritingPrefs);
    return;
  }
  const custom = [...(els.voicePreset?.options || [])].find((option) => option.value === value);
  if (custom?.dataset.instruction) {
    els.instruction.value = custom.dataset.instruction;
    if (custom.dataset.tone) els.tone.value = custom.dataset.tone;
    runSafe(persistWritingPrefs);
  }
}

async function compressImageSrc(src, spec) {
  if (!src || previewMode) return src;
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = spec?.width || image.width;
    canvas.height = spec?.height || image.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.86);
  } catch {
    return src;
  }
}

async function exportFullBackup() {
  const payload = previewMode ? {} : await send("EXPORT_BACKUP");
  payload.version = globalThis.chrome?.runtime?.getManifest?.().version || "0.30.0";
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "xops-backup.json";
  link.click();
  URL.revokeObjectURL(url);
  setHint("已导出本机备份，不含 API Key。");
}

async function importFullBackup() {
  const file = els.importBackupFile?.files?.[0];
  if (!file) return;
  const raw = await file.text();
  if (raw.length > 8_000_000) throw new Error("备份文件过大，已停止导入。");
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    els.importBackupFile.value = "";
    throw new Error("备份文件不是合法 JSON，请重新选择文件。");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("备份文件格式不对。");
  const exportedAt = payload.exportedAt ? `导出时间 ${payload.exportedAt}` : "没有导出时间";
  const ok = await confirmAction("确认导入这份备份？", `${backupSummary(payload)}\n${exportedAt}\n导入会覆盖本机素材、收藏和草稿。API Key 不会被改掉。`);
  if (!ok) {
    els.importBackupFile.value = "";
    setHint("已取消导入备份。");
    return;
  }
  const result = await send("IMPORT_BACKUP", payload);
  els.importBackupFile.value = "";
  await renderLibrary();
  await renderBookmarks();
  setHint(`已导入备份：素材 ${result?.library || 0} 条，收藏 ${result?.bookmarks || 0} 条，草稿 ${result?.drafts || 0} 条。API Key 仍使用本机现有设置。`);
}

const USAGE_KEY = "xops.usageLog";
const SNAPSHOT_KEY = "xops.materialSnapshots";

async function rememberUsage(action, result = {}) {
  if (previewMode) return;
  const stored = await chrome.storage.local.get(USAGE_KEY);
  const entries = Array.isArray(stored[USAGE_KEY]) ? stored[USAGE_KEY] : [];
  const tokens = Number(result.usage?.total_tokens || result.usage?.totalTokens || 0);
  entries.unshift({ action, model: result.model || "", tokens, ok: true, at: new Date().toISOString() });
  await chrome.storage.local.set({ [USAGE_KEY]: entries.slice(0, 80) });
}

async function rememberMaterialSnapshot(context = currentContext) {
  if (previewMode || !context) return "";
  const key = context.tweetUrl || context.url || "";
  if (!key) return "";
  const stored = await chrome.storage.local.get(SNAPSHOT_KEY);
  const map = stored[SNAPSHOT_KEY] && typeof stored[SNAPSHOT_KEY] === "object" ? stored[SNAPSHOT_KEY] : {};
  const previous = map[key];
  const text = String(context.tweetText || context.pageText || "");
  map[key] = { text, capturedAt: new Date().toISOString(), kind: materialKind(context) };
  await chrome.storage.local.set({ [SNAPSHOT_KEY]: map });
  if (previous?.text && previous.text !== text) return "材料正文和上次读取相比有变化。";
  if (previous?.text) return "材料正文和上次读取一致。";
  return "已记下这次材料快照。";
}

async function showMaterialAudit() {
  const context = currentContext || {};
  const snapshotNote = await rememberMaterialSnapshot(context);
  const library = previewMode ? [] : await send("GET_LIBRARY");
  renderInsight([
    ...relationNotes(context),
    materialCompleteness(context).label,
    `材料评分 ${materialScore(context)}。`,
    `分段 ${splitMaterialSections(context.tweetText || context.pageText || "").length} 段。`,
    extractKeyData(context.tweetText || context.pageText || "").length
      ? `关键数据：${extractKeyData(context.tweetText || context.pageText || "").join("、")}`
      : "没有抽出关键数字。",
    `与素材库重复 ${findDuplicateSafe(library, context)} 条。`,
    snapshotNote,
    context.readError || "读取没有报错。需要重试时点「刷新」。",
    context.selection ? "已保留选中文本，可只针对这段解释或改写。" : "没有选中文本。",
  ]);
  switchTab("ops");
}

function findDuplicateSafe(library, context) {
  const url = context.tweetUrl || context.url || "";
  return library.filter((item) => (url && item.url === url) || (item.text && context.tweetText && item.text.slice(0, 40) === String(context.tweetText).slice(0, 40))).length;
}

function showReplyValue() {
  const replies = currentContext?.replies || [];
  const rows = highValueReplies(replies, currentContext?.tweetText || "");
  renderInsight(rows.length ? rows.map((item) => `${item.intent} · ${item.score} 分 · ${item.author || "评论"}：${item.text}`) : ["还没有高价值评论。先打开帖子详情并刷新。"]);
  switchTab("ops");
}

function showSearchResearch() {
  const words = expandSearchTerms(selectedKeywords.length ? selectedKeywords : aiKeywords);
  const tags = classifySearchTags(words).map((item) => `${item.kind}：${item.word}`);
  renderInsight([...searchResearchNotes(lastSearchResults || currentContext?.searchResults || [], words), ...tags.slice(0, 8)]);
  switchTab("ops");
}

function showDraftScore() {
  const draft = els.output.value.trim();
  const quality = draftQuality(draft, currentContext || {});
  renderInsight([`草稿质量分 ${quality.score}。`, ...quality.notes, ...threadLogicNotes(draft), ...mediaRiskNotes(currentContext || {}, draft)]);
  switchTab("ops");
}

async function showOpsOverview() {
  const drafts = previewMode ? [] : await send("GET_DRAFT_HISTORY");
  const library = previewMode ? [] : await send("GET_LIBRARY");
  const bookmarks = previewMode ? [] : await send("GET_BOOKMARKS");
  const log = previewMode ? [] : await send("GET_OPS_LOG");
  renderInsight(opsOverview({ drafts, library, bookmarks, log }));
  switchTab("ops");
}

async function showDiagnose() {
  const settings = previewMode ? {} : await send("GET_SETTINGS");
  const usage = previewMode ? [] : ((await chrome.storage.local.get(USAGE_KEY))[USAGE_KEY] || []);
  let storageNote = "预览模式不读取本机存储占用。";
  if (!previewMode) {
    const stored = await send("GET_STORAGE_USAGE");
    if (stored?.bytes != null) storageNote = `本机存储约 ${Math.round(stored.bytes / 1024)} KB。`;
  }
  renderInsight([...diagnoseNotes({ context: currentContext || {}, settings }), usageSummary(usage), storageNote]);
  switchTab("ops");
}

async function showOptimizeAudit() {
  const library = previewMode ? [] : await send("GET_LIBRARY");
  const rows = runOptimizeAudit({
    context: currentContext || {},
    draft: els.output.value.trim(),
    library,
    posts: lastSearchResults || currentContext?.searchResults || [],
  });
  renderInsight(rows.map((item) => `${String(item.id).padStart(3, "0")} ${item.title}：${item.detail}`));
  switchTab("ops");
}

async function showWeeklyRecap() {
  const drafts = previewMode ? [] : await send("GET_DRAFT_HISTORY");
  const log = previewMode ? [] : await send("GET_OPS_LOG");
  const published = drafts.filter((item) => item.action === "published").length;
  const recreates = drafts.filter((item) => item.action === "recreate").length;
  renderInsight([
    `本机草稿 ${drafts.length} 条，其中标记已提交 ${published} 条，二创或改写 ${recreates} 条。`,
    `最近操作 ${Math.min(log.length, 8)} 条：${log.slice(0, 8).map((item) => item.action).join("、") || "无"}`,
    "复盘只统计本机记录，不是 X 后台数据。",
  ]);
  switchTab("ops");
}

const COMMANDS = [
  ["折叠预演", showFoldPreview],
  ["拆到一楼", splitDraftLinks],
  ["首行检查", showFirstLineCheck],
  ["结构体检", showStructureCheck],
  ["切口对照", showAngleGap],
  ["钩子库", () => runSafe(showHookLibrary)],
  ["黄金窗口", () => runSafe(showGoldenWindow)],
  ["连发间隔", () => runSafe(showPostingInterval)],
  ["本地检查", runLocalCheck],
  ["观察基线", () => runSafe(showBaseline)],
  ["刷新当前材料", () => (previewMode ? applyContext(PREVIEW_CONTEXT) : runSafe(() => refreshContext({ interactive: true })))],
  ["收入当前材料", () => runSafe(saveCurrentMaterial)],
  ["改写成 X", () => runSafe(() => generate("recreate"))],
  ["搜索同类帖", () => runSafe(searchSimilar)],
  ["打开设置", () => runSafe(openSettingsDialog)],
  ["分析当前材料", () => runSafe(() => generate("analyze"))],
  ["填入发帖", () => runSafe(() => fillComposer("post"))],
  ["复制草稿", () => runSafe(copyOutput)],
  ["打开来源页", () => runSafe(() => openUrl(currentContext?.tweetUrl || currentContext?.url))],
  ["停止生成", cancelGeneration],
  ["每周复盘", () => runSafe(showWeeklyRecap)],
  ["材料体检", () => runSafe(showMaterialAudit)],
  ["评论价值", showReplyValue],
  ["搜索研究", showSearchResearch],
  ["草稿评分", showDraftScore],
  ["运营总览", () => runSafe(showOpsOverview)],
  ["异常诊断", () => runSafe(showDiagnose)],
  ["百项对照", () => runSafe(showOptimizeAudit)],
];

function openCommandPalette() {
  if (!els.commandOverlay) return;
  lastDialogTrigger = document.activeElement;
  els.commandOverlay.hidden = false;
  if (els.commandInput) els.commandInput.value = "";
  renderCommandList();
  els.commandInput?.focus();
}

function closeCommandPalette() {
  if (els.commandOverlay) els.commandOverlay.hidden = true;
  lastDialogTrigger?.focus?.();
}

function renderCommandList() {
  if (!els.commandList) return;
  const needle = String(els.commandInput?.value || "").trim().toLowerCase();
  const shortcuts = {
    刷新当前材料: "Ctrl/Cmd+R",
    "改写成 X": "Ctrl/Cmd+G",
    搜索同类帖: "Ctrl/Cmd+Enter",
    复制草稿: "Ctrl/Cmd+C",
  };
  const items = COMMANDS.filter(([label]) => !needle || label.toLowerCase().includes(needle) || (shortcuts[label] || "").toLowerCase().includes(needle));
  els.commandList.replaceChildren(
    ...items.map(([label, run]) =>
      makeButton(shortcuts[label] ? `${label} · ${shortcuts[label]}` : label, "tonal", () => {
        closeCommandPalette();
        run();
      })
    )
  );
}

function maskApiKey(key) {
  const value = String(key || "");
  if (!value) return "";
  if (value.length <= 4) return "••••";
  return `${"•".repeat(Math.min(12, value.length - 4))}${value.slice(-4)}`;
}

function readApiKeyField() {
  const typed = els.settingsApiKey?.value.trim() || "";
  if (els.settingsApiKey?.dataset.masked === "1") return storedApiKey;
  return typed;
}

function showFillRecover(show) {
  if (els.retryAttachBtn) els.retryAttachBtn.hidden = !show;
  if (els.copyDraftRecoverBtn) els.copyDraftRecoverBtn.hidden = !show;
  if (els.fillRecoverGroup) els.fillRecoverGroup.hidden = !show;
  syncButtonGroups();
}

function clearAnalysisPane() {
  if (els.analysisPane) {
    els.analysisPane.hidden = true;
    els.analysisPane.textContent = "";
  }
  if (els.analysisToDraftBtn) els.analysisToDraftBtn.hidden = true;
  if (els.copyAnalysisBtn) els.copyAnalysisBtn.hidden = true;
}

async function copyAnalysisText() {
  const text = els.analysisPane?.textContent.trim() || "";
  if (!text) return setHint("还没有可复制的分析。", true);
  await navigator.clipboard.writeText(text);
  setHint("已复制分析。");
}

async function retryAttachImages() {
  if (previewMode) return setHint("预览模式不会插入配图。");
  const images = await draftImagesForPublish();
  if (!images.length) return setHint("还没有可插入的配图。", true);
  const tab = lastAttachMode === "quote" ? await getPostTab() : await ensurePublishTab();
  await focusTab(tab.id);
  const response = await sendComposerPayload(tab.id, {
    type: "ATTACH_IMAGES",
    payload: { mode: lastAttachMode, images, alt: draftImageState?.alt || "" },
  });
  if (!response?.ok) throw new Error(response?.error || "重试插入配图失败");
  if (response.result?.attached) {
    showFillRecover(false);
    setHint(`已重新插入 ${response.result.attached} 张配图。`);
  } else {
    setHint(response.result?.reason || "配图仍未插入，请在发帖框里手动添加。", true);
  }
}

function checklistScopeKey() {
  return currentContext?.tweetUrl || currentContext?.url || "global";
}

function checklistScopeState(stored = {}) {
  const key = checklistScopeKey();
  if (stored[key] && typeof stored[key] === "object") return stored[key];
  if (stored.read || stored.draft || stored.search || stored.mentions) {
    return {
      read: Boolean(stored.read),
      draft: Boolean(stored.draft),
      search: Boolean(stored.search),
      mentions: Boolean(stored.mentions),
    };
  }
  return {};
}

function writeChecklistScope(stored = {}, scoped = {}) {
  const next = { ...stored, [checklistScopeKey()]: scoped };
  delete next.read;
  delete next.draft;
  delete next.search;
  delete next.save;
  delete next.mentions;
  const keys = Object.keys(next);
  if (keys.length > 40) {
    keys
      .filter((key) => key !== checklistScopeKey() && key !== "global")
      .slice(0, keys.length - 40)
      .forEach((key) => delete next[key]);
  }
  return next;
}

async function resetChecklist() {
  if (previewMode) return;
  const stored = await send("GET_CHECKLIST");
  await send("SAVE_CHECKLIST", writeChecklistScope(stored, {}));
  await renderChecklist();
  setHint("已清空当前材料的今日清单勾选。");
}

function fillVoicePresetSelect(presets = []) {
  if (!els.voicePreset) return;
  const current = els.voicePreset.value;
  els.voicePreset.replaceChildren(
    new Option("当前补充要求", ""),
    new Option("中文科技号", "tech-zh"),
    ...presets.map((item) => {
      const option = new Option(item.name, item.id);
      option.dataset.instruction = item.instruction || "";
      option.dataset.tone = item.tone || "";
      return option;
    })
  );
  els.voicePreset.value = [...els.voicePreset.options].some((option) => option.value === current) ? current : "";
}

async function saveCurrentVoicePreset() {
  const name = els.voicePresetName?.value.trim() || "";
  if (!name) return setHint("请先填写口吻名称。", true);
  const settings = previewMode ? { voicePresets: [] } : await send("GET_SETTINGS");
  const presets = Array.isArray(settings.voicePresets) ? settings.voicePresets : [];
  if (presets.length >= 12) return setHint("自建口吻已到 12 条上限，请先删除旧项。", true);
  const next = [
    {
      id: `custom-${Date.now()}`,
      name,
      instruction: els.instruction.value.trim(),
      tone: els.tone.value,
    },
    ...presets,
  ];
  if (!previewMode) await send("SAVE_SETTINGS", { voicePresets: next });
  fillVoicePresetSelect(next);
  if (els.voicePreset) els.voicePreset.value = next[0].id;
  setHint("已保存当前口吻预设。");
}

async function renameCurrentVoicePreset() {
  const id = els.voicePreset?.value || "";
  const name = els.voicePresetName?.value.trim() || "";
  if (!id || id === "tech-zh") return setHint("请先选择一个自建口吻预设。", true);
  if (!name) return setHint("请先填写新的口吻名称。", true);
  const settings = previewMode ? { voicePresets: [] } : await send("GET_SETTINGS");
  const next = (settings.voicePresets || []).map((item) => (item.id === id ? { ...item, name } : item));
  if (!previewMode) await send("SAVE_SETTINGS", { voicePresets: next });
  fillVoicePresetSelect(next);
  if (els.voicePreset) els.voicePreset.value = id;
  setHint("已重命名当前口吻预设。");
}

async function deleteCurrentVoicePreset() {
  const id = els.voicePreset?.value || "";
  if (!id || id === "tech-zh") return setHint("请先选择一个自建口吻预设。", true);
  const ok = await confirmAction("删除这个口吻预设？", "删除后不能恢复。");
  if (!ok) return setHint("已取消删除口吻。");
  const settings = previewMode ? { voicePresets: [] } : await send("GET_SETTINGS");
  const next = (settings.voicePresets || []).filter((item) => item.id !== id);
  if (!previewMode) await send("SAVE_SETTINGS", { voicePresets: next });
  fillVoicePresetSelect(next);
  setHint("已删除当前口吻预设。");
}

async function showGrantedOrigins() {
  if (!els.grantedOrigins || previewMode) return;
  const origins = await send("LIST_GRANTED_ORIGINS");
  els.grantedOrigins.textContent = origins?.length ? `已授权接口：${origins.join("、")}` : "还没有额外授权模型接口域名。";
}

if (previewMode) {
  setStatus("预览模式");
  if (els.setupBanner) els.setupBanner.hidden = true;
  bindPreview();
  applyContext(PREVIEW_CONTEXT);
  syncPageActionState();
  renderKeywords([]);
  renderLibrary();
  renderBookmarks();
  renderOpsHome();
  updateCharCount();
  updateViewChrome("post");
  loadTheme();
  loadPreviewPrefs();
  loadComposerHeight();
  bindComposerResize();
  bindFoldPreviewLayout();
  loadImageCount();
  bindImageCount();
  bindImagePreview();
} else {
  init().catch((error) => setStatus(error.message, "bad"));
}

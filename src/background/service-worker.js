import { chatCompletion, testConnection } from "../lib/llm.js";
import { buildMessages } from "../lib/prompts.js";
import {
  loadBookmarks,
  loadLibrary,
  loadSettings,
  originFromBaseUrl,
  removeBookmark,
  updateBookmark,
  removeLibraryItem,
  saveBookmark,
  saveLibraryItem,
  saveSettings,
  loadDraftHistory,
  pushDraftHistory,
  loadSavedSearches,
  saveSearchQuery,
  loadOpsLog,
  appendOpsLog,
  loadChecklist,
  saveChecklist,
  loadWatchMap,
  saveWatchSnapshot,
  loadLastPostAt,
  saveLastPostAt,
  updateLibraryItem,
  importLibrary,
  importBookmarks,
  exportBackup,
  importBackup,
  clearLocalData,
  storageUsage,
} from "../lib/storage.js";

function enableSidePanelOnAction() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}

chrome.runtime.onInstalled.addListener(enableSidePanelOnAction);
chrome.runtime.onStartup.addListener(enableSidePanelOnAction);

chrome.action.onClicked.addListener(async (tab) => {
  if (tab?.id) {
    await chrome.sidePanel.open({ tabId: tab.id });
  }
});

const CONTENT_MESSAGE_TYPES = new Set([
  "PING",
  "GET_PAGE_CONTEXT",
  "GET_SEARCH_RESULTS",
  "FILL_COMPOSER",
  "SUBMIT_COMPOSER",
  "BOOKMARK_TWEET",
  "UNBOOKMARK_TWEET",
  "LIKE_TWEET",
  "UNLIKE_TWEET",
  "REPOST_TWEET",
  "UNREPOST_TWEET",
  "REPLY_TO_TWEET",
  "OPEN_QUOTE",
  "SUBMIT_QUOTE",
  "ATTACH_IMAGES",
  "VERIFY_COMPOSER",
  "PAGE_CONTEXT_UPDATED",
]);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender?.id && sender.id !== chrome.runtime.id) return;
  if (CONTENT_MESSAGE_TYPES.has(message?.type)) {
    return;
  }
  if (!message?.type) return;
  handleMessage(message)
    .then((result) => sendResponse({ ok: true, result }))
    .catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));
  return true;
});

async function handleMessage(message) {
  switch (message?.type) {
    case "GET_SETTINGS":
      return loadSettings();
    case "LIST_GRANTED_ORIGINS":
      return listGrantedOrigins();
    case "SAVE_SETTINGS":
      return saveSettings(message.payload || {});
    case "TEST_LLM":
      return testLlm(message.payload);
    case "GENERATE":
      return generate(message.payload || {});
    case "GET_LIBRARY":
      return loadLibrary();
    case "SAVE_LIBRARY_ITEM":
      return saveLibraryItem(message.payload || {});
    case "REMOVE_LIBRARY_ITEM":
      return removeLibraryItem(message.payload?.id);
    case "UPDATE_LIBRARY_ITEM":
      return updateLibraryItem(message.payload?.id, message.payload?.patch || {});
    case "IMPORT_LIBRARY":
      return importLibrary(message.payload?.items || []);
    case "IMPORT_BOOKMARKS":
      return importBookmarks(message.payload?.items || []);
    case "GET_BOOKMARKS":
      return loadBookmarks();
    case "SAVE_BOOKMARK":
      return saveBookmark(message.payload || {});
    case "REMOVE_BOOKMARK":
      return removeBookmark(message.payload?.id);
    case "UPDATE_BOOKMARK":
      return updateBookmark(message.payload?.id, message.payload?.patch || {});
    case "SEARCH_X":
      return searchX(message.payload || {});
    case "OPEN_URL":
      return openUrl(message.payload || {});
    case "FOCUS_TAB":
      return focusTab(message.payload || {});
    case "GET_DRAFT_HISTORY":
      return loadDraftHistory();
    case "PUSH_DRAFT_HISTORY":
      return pushDraftHistory(message.payload || {});
    case "GET_SAVED_SEARCHES":
      return loadSavedSearches();
    case "SAVE_SEARCH":
      return saveSearchQuery(message.payload?.query);
    case "GET_OPS_LOG":
      return loadOpsLog();
    case "APPEND_OPS_LOG":
      return appendOpsLog(message.payload || {});
    case "GET_CHECKLIST":
      return loadChecklist();
    case "SAVE_CHECKLIST":
      return saveChecklist(message.payload || {});
    case "GET_WATCH":
      return loadWatchMap();
    case "SAVE_WATCH":
      return saveWatchSnapshot(message.payload?.key, message.payload?.snapshot || {});
    case "GET_LAST_POST_AT":
      return loadLastPostAt();
    case "SAVE_LAST_POST_AT":
      return saveLastPostAt(message.payload?.value);
    case "EXPORT_BACKUP":
      return exportBackup();
    case "IMPORT_BACKUP":
      return importBackup(message.payload || {});
    case "CLEAR_LOCAL_DATA":
      return clearLocalData();
    case "GET_STORAGE_USAGE":
      return storageUsage();
    default:
      throw new Error("未知请求");
  }
}

async function ensureApiPermission(baseUrl) {
  const origin = originFromBaseUrl(baseUrl);
  const has = await chrome.permissions.contains({ origins: [origin] });
  if (!has) {
    throw new Error(`请先在「设置」里保存并授权：${origin}`);
  }
}

async function testLlm(override) {
  const settings = { ...(await loadSettings()), ...(override || {}) };
  await ensureApiPermission(settings.baseUrl);
  return testConnection(settings);
}

async function generate(payload) {
  const keepAlive = setInterval(() => {
    chrome.runtime.getPlatformInfo(() => {});
  }, 20000);
  try {
    const settings = await loadSettings();
    await ensureApiPermission(settings.baseUrl);
    const messages = buildMessages({
      action: payload.action,
      settings,
      context: payload.context || {},
      instruction: payload.instruction || "",
    });
    return await chatCompletion(settings, messages);
  } finally {
    clearInterval(keepAlive);
  }
}

async function searchX(payload) {
  const query = String(payload.query || "").trim();
  if (!query) throw new Error("请先填写搜索词。");
  const latest = payload.latest !== false;
  const url = `https://x.com/search?q=${encodeURIComponent(query)}&src=typed_query${latest ? "&f=live" : "&f=top"}`;
  const tab = await chrome.tabs.create({ url, active: payload.active !== false });
  return { url, query, tabId: tab.id };
}

async function listGrantedOrigins() {
  const current = await chrome.permissions.getAll();
  const settings = await loadSettings();
  let modelHost = "";
  try {
    modelHost = new URL(settings.baseUrl).hostname;
  } catch {
    modelHost = "";
  }
  return (current.origins || []).filter((origin) => {
    if (/x\.com|twitter\.com/.test(origin)) return false;
    try {
      const host = new URL(origin.replace(/\/\*$/, "")).hostname;
      return Boolean(modelHost) && (host === modelHost || host.endsWith(`.${modelHost}`) || modelHost.endsWith(`.${host}`));
    } catch {
      return false;
    }
  });
}

async function openUrl(payload) {
  const url = String(payload.url || "").trim();
  if (!/^https?:\/\//i.test(url)) throw new Error("只打开 http 或 https 链接。");
  const tab = await chrome.tabs.create({ url, active: true });
  return { tabId: tab.id, url };
}

async function focusTab(payload) {
  const tabId = payload.tabId;
  if (!tabId) throw new Error("没有找到要回到的标签页。");
  const tab = await chrome.tabs.get(tabId);
  await chrome.tabs.update(tabId, { active: true });
  if (tab.windowId) await chrome.windows.update(tab.windowId, { focused: true });
  return { tabId };
}

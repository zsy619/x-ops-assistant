import { DEFAULT_SETTINGS } from "./defaults.js";
import { migrateWritingSelection } from "./formats.js";

const SETTINGS_KEY = "xops.settings";
const LIBRARY_KEY = "xops.library";
const BOOKMARKS_KEY = "xops.bookmarks";
const DRAFTS_KEY = "xops.draftHistory";
const SEARCHES_KEY = "xops.savedSearches";
const LOG_KEY = "xops.opsLog";
const CHECKLIST_KEY = "xops.checklist";
const WATCH_KEY = "xops.watch";
const LAST_POST_KEY = "xops.lastPostAt";

export async function loadSettings() {
  const data = await chrome.storage.local.get(SETTINGS_KEY);
  const saved = data[SETTINGS_KEY] || {};
  return { ...DEFAULT_SETTINGS, ...saved, ...migrateWritingSelection(saved) };
}

export async function saveSettings(partial) {
  const current = await loadSettings();
  const merged = { ...current, ...partial };
  const next = { ...merged, ...migrateWritingSelection(merged) };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export async function loadLibrary() {
  const data = await chrome.storage.local.get(LIBRARY_KEY);
  return Array.isArray(data[LIBRARY_KEY]) ? data[LIBRARY_KEY] : [];
}

export async function saveLibraryItem(item) {
  const library = await loadLibrary();
  const key = libraryKey(item);
  const existing = library.find((entry) => libraryKey(entry) === key);
  const nextItem = {
    id: existing?.id || crypto.randomUUID(),
    createdAt: existing?.createdAt || new Date().toISOString(),
    status: item.status || existing?.status || "待改写",
    ...item,
  };
  const rest = library.filter((entry) => entry.id !== nextItem.id && libraryKey(entry) !== key);
  const next = [nextItem, ...rest].slice(0, 200);
  await chrome.storage.local.set({ [LIBRARY_KEY]: next });
  next.trimmed = library.length >= 200 && !existing;
  return next;
}

export async function removeLibraryItem(id) {
  const library = await loadLibrary();
  const next = library.filter((item) => item.id !== id);
  await chrome.storage.local.set({ [LIBRARY_KEY]: next });
  return next;
}

export async function updateLibraryItem(id, patch = {}) {
  const library = await loadLibrary();
  const next = library.map((item) => (item.id === id ? { ...item, ...patch, id: item.id } : item));
  await chrome.storage.local.set({ [LIBRARY_KEY]: next });
  return next;
}

export async function importLibrary(items) {
  const incoming = Array.isArray(items) ? items : [];
  const library = await loadLibrary();
  const seen = new Set(library.map((item) => libraryKey(item)));
  const merged = [...library];
  for (const item of incoming) {
    const text = String(item?.text || "").trim();
    const key = libraryKey({ ...item, text });
    if (!text || seen.has(key)) continue;
    seen.add(key);
    merged.unshift({
      id: item.id || crypto.randomUUID(),
      createdAt: item.createdAt || new Date().toISOString(),
      text,
      url: item.url || "",
      author: item.author || "",
      source: item.source || "",
      tag: item.tag || "",
      status: item.status || "待改写",
    });
  }
  const next = merged.slice(0, 200);
  await chrome.storage.local.set({ [LIBRARY_KEY]: next });
  return next;
}

export async function loadBookmarks() {
  const data = await chrome.storage.local.get(BOOKMARKS_KEY);
  return Array.isArray(data[BOOKMARKS_KEY]) ? data[BOOKMARKS_KEY] : [];
}

export async function saveBookmark(item) {
  const bookmarks = await loadBookmarks();
  const key = item.tweetUrl || item.url || item.tweetText;
  const exists = bookmarks.find((entry) => (entry.tweetUrl || entry.url || entry.tweetText) === key);
  const next = [
    {
      id: exists?.id || crypto.randomUUID(),
      createdAt: exists?.createdAt || new Date().toISOString(),
      ...exists,
      ...item,
    },
    ...bookmarks.filter((entry) => entry.id !== exists?.id),
  ].slice(0, 200);
  await chrome.storage.local.set({ [BOOKMARKS_KEY]: next });
  return next;
}

export async function removeBookmark(id) {
  const bookmarks = await loadBookmarks();
  const next = bookmarks.filter((item) => item.id !== id);
  await chrome.storage.local.set({ [BOOKMARKS_KEY]: next });
  return next;
}

export async function updateBookmark(id, patch = {}) {
  const bookmarks = await loadBookmarks();
  const next = bookmarks.map((item) => (item.id === id ? { ...item, ...patch, id: item.id } : item));
  await chrome.storage.local.set({ [BOOKMARKS_KEY]: next });
  return next;
}

export async function loadDraftHistory() {
  const data = await chrome.storage.local.get(DRAFTS_KEY);
  return Array.isArray(data[DRAFTS_KEY]) ? data[DRAFTS_KEY] : [];
}

export async function pushDraftHistory(item) {
  const history = await loadDraftHistory();
  const next = [
    {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      ...item,
    },
    ...history,
  ].slice(0, 30);
  if (history.length >= 30) next.trimmed = true;
  await chrome.storage.local.set({ [DRAFTS_KEY]: next });
  return next;
}

export async function loadSavedSearches() {
  const data = await chrome.storage.local.get(SEARCHES_KEY);
  return Array.isArray(data[SEARCHES_KEY]) ? data[SEARCHES_KEY] : [];
}

export async function saveSearchQuery(query) {
  const value = String(query || "").trim();
  if (!value) return loadSavedSearches();
  const searches = await loadSavedSearches();
  const next = [value, ...searches.filter((item) => item !== value)].slice(0, 20);
  await chrome.storage.local.set({ [SEARCHES_KEY]: next });
  return next;
}

export async function loadOpsLog() {
  const data = await chrome.storage.local.get(LOG_KEY);
  return Array.isArray(data[LOG_KEY]) ? data[LOG_KEY] : [];
}

export async function appendOpsLog(entry) {
  const log = await loadOpsLog();
  const next = [
    {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      action: entry.action || "",
      detail: redactLogDetail(entry.detail || ""),
    },
    ...log,
  ].slice(0, 80);
  await chrome.storage.local.set({ [LOG_KEY]: next });
  return next;
}

export async function loadChecklist() {
  const data = await chrome.storage.local.get(CHECKLIST_KEY);
  return data[CHECKLIST_KEY] && typeof data[CHECKLIST_KEY] === "object" ? data[CHECKLIST_KEY] : {};
}

export async function saveChecklist(next) {
  await chrome.storage.local.set({ [CHECKLIST_KEY]: next || {} });
  return next || {};
}

export async function loadWatchMap() {
  const data = await chrome.storage.local.get(WATCH_KEY);
  return data[WATCH_KEY] && typeof data[WATCH_KEY] === "object" ? data[WATCH_KEY] : {};
}

export async function saveWatchSnapshot(key, snapshot) {
  const map = await loadWatchMap();
  map[key] = snapshot;
  const keys = Object.keys(map);
  if (keys.length > 80) {
    keys
      .sort((a, b) => String(map[a]?.capturedAt || "").localeCompare(String(map[b]?.capturedAt || "")))
      .slice(0, keys.length - 80)
      .forEach((old) => delete map[old]);
  }
  await chrome.storage.local.set({ [WATCH_KEY]: map });
  return map;
}

export async function exportBackup() {
  const data = await chrome.storage.local.get(null);
  const settings = { ...(data[SETTINGS_KEY] || {}) };
  delete settings.apiKey;
  return {
    exportedAt: new Date().toISOString(),
    settings,
    library: data[LIBRARY_KEY] || [],
    bookmarks: data[BOOKMARKS_KEY] || [],
    drafts: data[DRAFTS_KEY] || [],
    searches: data[SEARCHES_KEY] || [],
    log: data[LOG_KEY] || [],
    checklist: data[CHECKLIST_KEY] || {},
    watch: data[WATCH_KEY] || {},
    lastPostAt: data[LAST_POST_KEY] || "",
  };
}

export async function importBackup(payload = {}) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("备份文件格式不对。");
  }
  const current = await loadSettings();
  if (payload.settings) await saveSettings({ ...payload.settings, apiKey: current.apiKey });
  if (payload.library != null && !Array.isArray(payload.library)) throw new Error("备份里的素材格式不对。");
  if (payload.bookmarks != null && !Array.isArray(payload.bookmarks)) throw new Error("备份里的收藏格式不对。");
  if (payload.drafts != null && !Array.isArray(payload.drafts)) throw new Error("备份里的草稿格式不对。");
  if (Array.isArray(payload.library)) await chrome.storage.local.set({ [LIBRARY_KEY]: payload.library.slice(0, 200) });
  if (Array.isArray(payload.bookmarks)) await chrome.storage.local.set({ [BOOKMARKS_KEY]: payload.bookmarks.slice(0, 200) });
  if (Array.isArray(payload.drafts)) await chrome.storage.local.set({ [DRAFTS_KEY]: payload.drafts.slice(0, 30) });
  if (Array.isArray(payload.searches)) await chrome.storage.local.set({ [SEARCHES_KEY]: payload.searches.slice(0, 20) });
  if (Array.isArray(payload.log)) await chrome.storage.local.set({ [LOG_KEY]: payload.log.slice(0, 80) });
  if (payload.searches != null && !Array.isArray(payload.searches)) throw new Error("备份里的搜索格式不对。");
  if (payload.log != null && !Array.isArray(payload.log)) throw new Error("备份里的记录格式不对。");
  if (payload.watch != null && (typeof payload.watch !== "object" || Array.isArray(payload.watch))) throw new Error("备份里的观察格式不对。");
  if (payload.checklist != null && (typeof payload.checklist !== "object" || Array.isArray(payload.checklist))) throw new Error("备份里的清单格式不对。");
  if (payload.watch && typeof payload.watch === "object" && !Array.isArray(payload.watch)) await chrome.storage.local.set({ [WATCH_KEY]: payload.watch });
  if (payload.checklist && typeof payload.checklist === "object" && !Array.isArray(payload.checklist)) await chrome.storage.local.set({ [CHECKLIST_KEY]: payload.checklist });
  if (typeof payload.lastPostAt === "string") await chrome.storage.local.set({ [LAST_POST_KEY]: payload.lastPostAt });
  return {
    library: Array.isArray(payload.library) ? Math.min(payload.library.length, 200) : 0,
    bookmarks: Array.isArray(payload.bookmarks) ? Math.min(payload.bookmarks.length, 200) : 0,
    drafts: Array.isArray(payload.drafts) ? Math.min(payload.drafts.length, 30) : 0,
  };
}

export async function storageUsage() {
  if (!chrome.storage.local.getBytesInUse) return { bytes: 0, quota: 0 };
  const bytes = await chrome.storage.local.getBytesInUse(null);
  return { bytes, quota: chrome.storage.local.QUOTA_BYTES || 10485760 };
}

export async function clearLocalData() {
  await chrome.storage.local.remove([LIBRARY_KEY, BOOKMARKS_KEY, DRAFTS_KEY, SEARCHES_KEY, LOG_KEY, CHECKLIST_KEY, WATCH_KEY, LAST_POST_KEY]);
  return true;
}

function libraryKey(item = {}) {
  return `${String(item.url || "").trim()}|${String(item.text || "").trim()}`;
}

function redactLogDetail(detail) {
  return String(detail || "")
    .replace(/sk-[A-Za-z0-9_-]+/g, "[key]")
    .replace(/Bearer\s+\S+/gi, "Bearer [key]")
    .replace(/(api[_-]?key|token|secret)\s*[:=]\s*\S+/gi, "$1=[key]")
    .slice(0, 180);
}

export async function loadLastPostAt() {
  const data = await chrome.storage.local.get(LAST_POST_KEY);
  return typeof data[LAST_POST_KEY] === "string" ? data[LAST_POST_KEY] : "";
}

export async function saveLastPostAt(value) {
  const next = String(value || new Date().toISOString());
  await chrome.storage.local.set({ [LAST_POST_KEY]: next });
  return next;
}

export async function importBookmarks(items) {
  const incoming = Array.isArray(items) ? items : [];
  let bookmarks = await loadBookmarks();
  for (const item of incoming) {
    bookmarks = await saveBookmark(item);
  }
  return bookmarks;
}

export function originFromBaseUrl(baseUrl) {
  const url = new URL(baseUrl);
  return `${url.origin}/*`;
}

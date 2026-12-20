import { DEFAULT_SETTINGS } from "./defaults.js";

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
  return { ...DEFAULT_SETTINGS, ...(data[SETTINGS_KEY] || {}) };
}

export async function saveSettings(partial) {
  const current = await loadSettings();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export async function loadLibrary() {
  const data = await chrome.storage.local.get(LIBRARY_KEY);
  return Array.isArray(data[LIBRARY_KEY]) ? data[LIBRARY_KEY] : [];
}

export async function saveLibraryItem(item) {
  const library = await loadLibrary();
  const next = [
    {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      ...item,
    },
    ...library,
  ].slice(0, 200);
  await chrome.storage.local.set({ [LIBRARY_KEY]: next });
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
  const seen = new Set(library.map((item) => item.text));
  const merged = [...library];
  for (const item of incoming) {
    const text = String(item?.text || "").trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    merged.unshift({
      id: item.id || crypto.randomUUID(),
      createdAt: item.createdAt || new Date().toISOString(),
      text,
      url: item.url || "",
      author: item.author || "",
      source: item.source || "",
      tag: item.tag || "",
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
      ...entry,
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
  await chrome.storage.local.set({ [WATCH_KEY]: map });
  return map;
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

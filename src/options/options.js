import { PROVIDER_PRESETS } from "../lib/defaults.js";
import { readSavedTemperature } from "../lib/generation.js";
import { originFromBaseUrl } from "../lib/storage.js";

const els = {
  provider: document.getElementById("provider"),
  baseUrl: document.getElementById("baseUrl"),
  apiKey: document.getElementById("apiKey"),
  model: document.getElementById("model"),
  temperature: document.getElementById("temperature"),
  imageModel: document.getElementById("imageModel"),
  postLimit: document.getElementById("postLimit"),
  saveBtn: document.getElementById("saveBtn"),
  testBtn: document.getElementById("testBtn"),
  toggleApiKeyBtn: document.getElementById("toggleApiKeyBtn"),
  themeSwitch: document.getElementById("themeSwitch"),
  grantedOrigins: document.getElementById("grantedOrigins"),
  appVersion: document.getElementById("appVersion"),
  status: document.getElementById("status"),
};

let storedApiKey = "";

if (!globalThis.chrome?.runtime?.sendMessage) {
  fillProviders();
  setStatus("这是页面预览。请在 Chrome 扩展管理页打开本设置页。", true);
} else {
  init().catch((error) => setStatus(error.message, true));
}

async function init() {
  const stored = await chrome.storage.local.get("xops.theme");
  const theme = stored["xops.theme"] || "system";
  document.documentElement.dataset.theme = theme;
  els.themeSwitch?.querySelectorAll("button[data-theme-choice]").forEach((button) => {
    button.classList.toggle("active", button.dataset.themeChoice === theme);
  });
  fillProviders();
  const settings = await send("GET_SETTINGS");
  applySettings(settings);
  els.provider.addEventListener("change", applyPreset);
  els.saveBtn.addEventListener("click", save);
  els.testBtn.addEventListener("click", test);
  els.toggleApiKeyBtn?.addEventListener("click", toggleApiKeyVisibility);
  bindMaskedApiKeyInput(els.apiKey);
  els.themeSwitch?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-theme-choice]");
    if (!button) return;
    document.documentElement.dataset.theme = button.dataset.themeChoice;
    chrome.storage.local.set({ "xops.theme": button.dataset.themeChoice });
    els.themeSwitch.querySelectorAll("button").forEach((item) => item.classList.toggle("active", item === button));
  });
  const version = chrome.runtime.getManifest().version;
  if (els.appVersion) els.appVersion.textContent = `v${version}`;
  const origins = await send("LIST_GRANTED_ORIGINS");
  if (els.grantedOrigins) els.grantedOrigins.textContent = origins?.length ? `已授权接口：${origins.join("、")}` : "还没有额外授权模型接口域名。";
}

function toggleApiKeyVisibility() {
  if (!els.apiKey || !els.toggleApiKeyBtn) return;
  const hidden = els.apiKey.type === "password";
  if (hidden && els.apiKey.dataset.masked === "1") {
    els.apiKey.value = storedApiKey;
    els.apiKey.dataset.masked = "0";
  }
  els.apiKey.type = hidden ? "text" : "password";
  els.toggleApiKeyBtn.textContent = hidden ? "隐藏" : "显示";
  els.toggleApiKeyBtn.setAttribute("aria-pressed", hidden ? "true" : "false");
}

function fillProviders() {
  els.provider.replaceChildren(
    ...Object.entries(PROVIDER_PRESETS).map(([id, preset]) => {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = preset.label;
      return option;
    })
  );
}

function applySettings(settings) {
  els.provider.value = settings.provider || "openai";
  els.baseUrl.value = settings.baseUrl || "";
  storedApiKey = settings.apiKey || "";
  els.apiKey.value = storedApiKey ? `${"•".repeat(Math.min(12, Math.max(0, storedApiKey.length - 4)))}${storedApiKey.slice(-4)}` : "";
  els.apiKey.dataset.masked = storedApiKey ? "1" : "0";
  els.model.value = settings.model || "";
  els.temperature.value = settings.temperature ?? 0.7;
  if (els.imageModel) els.imageModel.value = settings.imageModel || "";
  if (els.postLimit) els.postLimit.value = String(settings.postLimit || 280);
}

function applyPreset() {
  const preset = PROVIDER_PRESETS[els.provider.value];
  if (!preset) return;
  els.baseUrl.value = preset.baseUrl;
  els.model.value = preset.model;
  if (els.imageModel) els.imageModel.value = preset.imageModel || "";
}

function readForm() {
  return {
    provider: els.provider.value,
    baseUrl: els.baseUrl.value.trim(),
    apiKey: els.apiKey.dataset.masked === "1" ? storedApiKey : els.apiKey.value.trim(),
    model: els.model.value.trim(),
    temperature: readSavedTemperature(els.temperature.value),
    imageModel: els.imageModel?.value.trim() || "",
    postLimit: Number(els.postLimit?.value) === 25000 ? 25000 : 280,
  };
}

async function save() {
  try {
    const payload = readForm();
    await authorize(payload.baseUrl);
    const saved = await send("SAVE_SETTINGS", payload);
    applySettings(saved || payload);
    setStatus("已保存。接口授权完成后，回到侧栏即可生成草稿。");
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
}

async function test() {
  try {
    const payload = readForm();
    await authorize(payload.baseUrl);
    await send("SAVE_SETTINGS", payload);
    setStatus("正在测试连接…");
    const result = await send("TEST_LLM", payload);
    applySettings({ ...payload, apiKey: payload.apiKey });
    setStatus(`连接成功：${result.model} 返回「${result.text}」`);
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
}

async function authorize(baseUrl) {
  if (!baseUrl) throw new Error("请先填写接口地址。");
  const origin = originFromBaseUrl(baseUrl);
  const has = await chrome.permissions.contains({ origins: [origin] });
  if (has) return;
  const granted = await chrome.permissions.request({ origins: [origin] });
  if (!granted) throw new Error(`接口地址已填写，但还没有授权访问：${origin}。请在弹出的权限框里允许，或检查地址是否写错。`);
}

async function send(type, payload) {
  const response = await chrome.runtime.sendMessage({ type, payload });
  if (!response?.ok) throw new Error(response?.error || "插件后台没有响应");
  return response.result;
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

function setStatus(text, isError = false) {
  els.status.textContent = text;
  els.status.style.color = isError ? "var(--bad, #dc2626)" : "var(--ok, #16a34a)";
}

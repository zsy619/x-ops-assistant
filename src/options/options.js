import { PROVIDER_PRESETS } from "../lib/defaults.js";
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
  status: document.getElementById("status"),
};

if (!globalThis.chrome?.runtime?.sendMessage) {
  fillProviders();
  setStatus("这是页面预览。请在 Chrome 扩展管理页打开本设置页。", true);
} else {
  init().catch((error) => setStatus(error.message, true));
}

async function init() {
  const stored = await chrome.storage.local.get("xops.theme");
  document.documentElement.dataset.theme = stored["xops.theme"] || "system";
  fillProviders();
  const settings = await send("GET_SETTINGS");
  applySettings(settings);
  els.provider.addEventListener("change", applyPreset);
  els.saveBtn.addEventListener("click", save);
  els.testBtn.addEventListener("click", test);
  els.toggleApiKeyBtn?.addEventListener("click", toggleApiKeyVisibility);
}

function toggleApiKeyVisibility() {
  if (!els.apiKey || !els.toggleApiKeyBtn) return;
  const hidden = els.apiKey.type === "password";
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
  els.apiKey.value = settings.apiKey || "";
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
    apiKey: els.apiKey.value.trim(),
    model: els.model.value.trim(),
    temperature: Number(els.temperature.value) || 0.7,
    imageModel: els.imageModel?.value.trim() || "",
    postLimit: Number(els.postLimit?.value) === 25000 ? 25000 : 280,
  };
}

async function save() {
  try {
    const payload = readForm();
    await authorize(payload.baseUrl);
    await send("SAVE_SETTINGS", payload);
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

function setStatus(text, isError = false) {
  els.status.textContent = text;
  els.status.style.color = isError ? "var(--bad, #dc2626)" : "var(--ok, #16a34a)";
}

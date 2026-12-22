export async function chatCompletion(settings, messages, options = {}) {
  assertSettings(settings);

  const endpoint = joinUrl(normalizeBaseUrl(settings.baseUrl), "/chat/completions");
  const timeout = createRequestTimeout({ idleMs: 120000, overallMs: 600000 });
  const signal = mergeSignals(options.signal, timeout.signal);
  const payload = {
    model: settings.model,
    temperature: finiteTemperature(options.temperature ?? settings.temperature),
    messages,
    stream: true,
  };
  let response;
  try {
    response = await postChat(endpoint, settings, { ...payload, stream_options: { include_usage: true } }, signal);
    if (!response.ok && (response.status === 400 || response.status === 422)) {
      await response.text();
      timeout.bump();
      response = await postChat(endpoint, settings, payload, signal);
    }
  } catch (error) {
    timeout.clear();
    if (error?.message?.startsWith("大模型接口返回")) throw error;
    throw normalizeAbortError(error, options.signal, timeout);
  }

  if (!response.ok) {
    timeout.clear();
    const raw = await response.text();
    throw new Error(`大模型接口返回 ${response.status}：${readErrorDetail(raw, response.statusText)}`);
  }

  let result;
  try {
    timeout.bump();
    result = await readCompletion(response, settings.model, options.onDelta, signal, timeout.bump);
  } catch (error) {
    throw normalizeAbortError(error, options.signal, timeout);
  } finally {
    timeout.clear();
  }
  if (!result.text) {
    throw new Error("大模型接口没有返回可用文本。请检查模型名和接口兼容性。");
  }
  return result;
}

export async function generateImage(settings, prompt, count = 1, options = {}) {
  assertSettings(settings);
  const text = String(prompt || "").trim();
  if (!text) throw new Error("还没有可用于生图的提示词。");
  const total = Math.min(4, Math.max(1, Number(count) || 1));
  const spec = options.spec || null;
  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  const timeout = AbortSignal.timeout(180000);
  let images;
  try {
    images = isMiniMaxBase(baseUrl)
      ? await generateMiniMaxImage(settings, baseUrl, text, total, spec, options.signal, timeout)
      : await generateOpenAiImage(settings, baseUrl, text, total, spec, options.signal, timeout);
  } catch (error) {
    throw normalizeAbortError(error, options.signal, timeout);
  }
  if (!images.length) throw new Error("生图接口没有返回可用图片。");
  return { images, prompt: text };
}

async function generateMiniMaxImage(settings, baseUrl, prompt, count, spec, userSignal, timeout) {
  const response = await fetch(joinUrl(baseUrl, "/image_generation"), {
    method: "POST",
    headers: requestHeaders(settings),
    signal: mergeSignals(userSignal, timeout),
    body: JSON.stringify({
      model: settings.imageModel || "image-01",
      prompt: prompt.slice(0, 1500),
      ...(spec?.width && spec?.height
        ? { width: spec.width, height: spec.height }
        : { aspect_ratio: spec?.aspectRatio || "16:9" }),
      response_format: "base64",
      n: count,
      prompt_optimizer: false,
    }),
  });
  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`生图接口返回 ${response.status}：${readErrorDetail(raw, response.statusText)}`);
  }
  let data = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error("生图接口没有返回可用 JSON。请检查接口地址和生图模型。");
  }
  if (data?.base_resp && data.base_resp.status_code !== 0) {
    throw new Error(data.base_resp.status_msg || "生图接口没有成功返回图片。");
  }
  const encoded = Array.isArray(data?.data?.image_base64) ? data.data.image_base64 : [];
  const urls = Array.isArray(data?.data?.image_urls) ? data.data.image_urls : [];
  const images = [
    ...encoded.filter(Boolean).map((item) => ({ src: `data:image/jpeg;base64,${item}` })),
    ...urls.filter(Boolean).map((item) => ({ src: item })),
  ];
  if (!images.length) throw new Error("生图接口没有返回可用图片。");
  return images.slice(0, count);
}

async function generateOpenAiImage(settings, baseUrl, prompt, count, spec, userSignal, timeout) {
  const model = settings.imageModel || (/dall-e|gpt-image|image/i.test(settings.model) ? settings.model : "dall-e-3");
  const batch = /dall-e-3/i.test(model) ? 1 : count;
  const images = [];
  while (images.length < count) {
    const response = await fetch(joinUrl(baseUrl, "/images/generations"), {
      method: "POST",
      headers: requestHeaders(settings),
      signal: mergeSignals(userSignal, timeout),
      body: JSON.stringify({
        model,
        prompt: prompt.slice(0, 1500),
        size: spec?.openAiSize || "1792x1024",
        response_format: "b64_json",
        n: Math.min(batch, count - images.length),
      }),
    });
    const raw = await response.text();
    if (!response.ok) {
      throw new Error(`生图接口返回 ${response.status}：${readErrorDetail(raw, response.statusText)}`);
    }
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error("生图接口没有返回可用 JSON。请检查接口地址和生图模型。");
    }
    const rows = Array.isArray(data?.data) ? data.data : [];
    for (const item of rows) {
      if (item.b64_json) images.push({ src: `data:image/png;base64,${item.b64_json}` });
      else if (item.url) images.push({ src: item.url });
    }
    if (!rows.length) break;
  }
  if (!images.length) {
    throw new Error("当前接口没有返回可用图片。可改用支持生图的服务，或先复制配图提示词。");
  }
  return images.slice(0, count);
}

function isMiniMaxBase(baseUrl) {
  try {
    return /minimax/i.test(new URL(baseUrl).hostname);
  } catch {
    return false;
  }
}

export async function testConnection(settings) {
  const result = await chatCompletion(settings, [
    { role: "system", content: "You are a connection tester. Reply with OK only." },
    { role: "user", content: "ping" },
  ]);
  return result;
}

async function readCompletion(response, fallbackModel, onDelta, signal, onActivity) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json") && !contentType.includes("event-stream")) {
    return parseJsonCompletion(await response.text(), fallbackModel);
  }
  if (!response.body) {
    return parseMaybeSse(await response.text(), fallbackModel);
  }
  return readSseCompletion(response.body, fallbackModel, onDelta, signal, onActivity);
}

async function readSseCompletion(body, fallbackModel, onDelta, signal, onActivity) {
  const options = { signal };
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let raw = "";
  let content = "";
  let model = fallbackModel;
  let usage = null;

  while (true) {
    if (options.signal?.aborted) {
      try {
        await reader.cancel();
      } catch {
        // reader may already be closed
      }
      throw abortErrorFrom(options.signal);
    }
    const { done, value } = await reader.read();
    if (done) break;
    if (typeof onActivity === "function") onActivity();
    const chunk = decoder.decode(value, { stream: true });
    raw += chunk;
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const line of lines) {
      const parsed = consumeSseLine(line);
      if (!parsed) continue;
      model = parsed.model || model;
      usage = parsed.usage || usage;
      content += parsed.content;
      if (parsed.content && typeof onDelta === "function") onDelta(content);
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    const parsed = consumeSseLine(buffer);
    if (parsed) {
      model = parsed.model || model;
      usage = parsed.usage || usage;
      content += parsed.content;
      if (parsed.content && typeof onDelta === "function") onDelta(content);
    }
  }

  const text = content.trim();
  if (text) return { text, model, usage };
  return parseMaybeSse(raw, fallbackModel);
}

function parseMaybeSse(raw, fallbackModel) {
  const text = String(raw || "");
  if (text.trimStart().startsWith("data:")) {
    let content = "";
    let model = fallbackModel;
    for (const line of text.split(/\r?\n/)) {
      const parsed = consumeSseLine(line);
      if (!parsed) continue;
      model = parsed.model || model;
      content += parsed.content;
    }
    return { text: content.trim(), model, usage: null };
  }
  return parseJsonCompletion(text, fallbackModel);
}

function consumeSseLine(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed.startsWith("data:")) return null;
  const payload = trimmed.slice(5).trim();
  if (!payload || payload === "[DONE]") return null;
  let data = null;
  try {
    data = JSON.parse(payload);
  } catch {
    return null;
  }
  const choice = data?.choices?.[0] || {};
  const delta = choice.delta || {};
  const message = choice.message || {};
  return {
    model: data?.model || "",
    usage: data?.usage || null,
    content: normalizeContent(delta.content) || (!delta.content && message.content ? normalizeContent(message.content) : ""),
  };
}

function parseJsonCompletion(raw, fallbackModel) {
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  const message = data?.choices?.[0]?.message || {};
  return {
    text: normalizeContent(message.content).trim(),
    model: data?.model || fallbackModel,
    usage: data?.usage || null,
  };
}

function normalizeContent(content) {
  if (!content) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("");
  }
  return "";
}

function readErrorDetail(raw, statusText) {
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  return data?.error?.message || data?.message || String(raw || "").slice(0, 280) || statusText;
}

export function requestHeaders(settings = {}) {
  const headers = { "Content-Type": "application/json" };
  const key = String(settings.apiKey || "").trim();
  if (key) headers.Authorization = `Bearer ${key}`;
  return headers;
}

function assertSettings(settings) {
  if (!settings?.baseUrl) throw new Error("请先填写大模型接口地址。");
  if (!settings?.model) throw new Error("请先填写模型名。");
  try {
    new URL(settings.baseUrl);
  } catch {
    throw new Error("接口地址不是合法 URL。");
  }
}

function normalizeBaseUrl(baseUrl) {
  const url = new URL(baseUrl);
  if ((url.hostname === "api.minimax.cn" || url.hostname === "api.minimax.io") && (url.pathname === "/" || url.pathname === "")) {
    url.pathname = "/v1";
  }
  return url.toString().replace(/\/+$/, "");
}

function joinUrl(baseUrl, path) {
  return `${String(baseUrl).replace(/\/+$/, "")}${path}`;
}

function finiteTemperature(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0.7;
}

async function postChat(endpoint, settings, body, signal) {
  return fetch(endpoint, {
    method: "POST",
    headers: requestHeaders(settings),
    body: JSON.stringify(body),
    signal,
  });
}

function mergeSignals(userSignal, timeout) {
  if (!userSignal) return timeout;
  const controller = new AbortController();
  const abortFrom = (source) => controller.abort(source?.reason);
  if (userSignal.aborted) abortFrom(userSignal);
  else if (timeout.aborted) abortFrom(timeout);
  userSignal.addEventListener("abort", () => abortFrom(userSignal), { once: true });
  timeout.addEventListener("abort", () => abortFrom(timeout), { once: true });
  return controller.signal;
}

function createRequestTimeout({ idleMs = 120000, overallMs = 600000 } = {}) {
  const controller = new AbortController();
  let idleTimer = 0;
  let overallTimer = 0;
  const timeoutError = () => new DOMException("The operation timed out.", "TimeoutError");
  const clear = () => {
    clearTimeout(idleTimer);
    clearTimeout(overallTimer);
  };
  const bump = () => {
    if (controller.signal.aborted) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => controller.abort(timeoutError()), idleMs);
  };
  overallTimer = setTimeout(() => controller.abort(timeoutError()), overallMs);
  bump();
  controller.signal.addEventListener("abort", clear, { once: true });
  return {
    signal: controller.signal,
    get aborted() {
      return controller.signal.aborted;
    },
    get reason() {
      return controller.signal.reason;
    },
    bump,
    clear,
  };
}

function abortErrorFrom(signal) {
  if (signal?.reason instanceof Error) return signal.reason;
  return new DOMException("signal is aborted without reason", "AbortError");
}

function normalizeAbortError(error, userSignal, timeout) {
  if (userSignal?.aborted) return new Error("已停止生成。");
  if (timeout?.aborted || error?.name === "TimeoutError" || timeout?.reason?.name === "TimeoutError") {
    return new Error("大模型接口长时间没有返回新内容。请检查网络、模型名，或稍后再试。");
  }
  if (error?.name === "AbortError" || /aborted without reason|The operation was aborted/i.test(error?.message || "")) {
    return new Error("生成被中断，请再试一次。");
  }
  return error;
}

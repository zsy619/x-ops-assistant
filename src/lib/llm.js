export async function chatCompletion(settings, messages) {
  assertSettings(settings);

  const endpoint = joinUrl(normalizeBaseUrl(settings.baseUrl), "/chat/completions");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`,
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: Number(settings.temperature) || 0.7,
      messages,
      stream: true,
    }),
  });

  if (!response.ok) {
    const raw = await response.text();
    throw new Error(`大模型接口返回 ${response.status}：${readErrorDetail(raw, response.statusText)}`);
  }

  const result = await readCompletion(response, settings.model);
  if (!result.text) {
    throw new Error("大模型接口没有返回可用文本。请检查模型名和接口兼容性。");
  }
  return result;
}

export async function testConnection(settings) {
  const result = await chatCompletion(settings, [
    { role: "system", content: "You are a connection tester. Reply with OK only." },
    { role: "user", content: "ping" },
  ]);
  return result;
}

async function readCompletion(response, fallbackModel) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json") && !contentType.includes("event-stream")) {
    return parseJsonCompletion(await response.text(), fallbackModel);
  }
  if (!response.body) {
    return parseMaybeSse(await response.text(), fallbackModel);
  }
  return readSseCompletion(response.body, fallbackModel);
}

async function readSseCompletion(body, fallbackModel) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let raw = "";
  let content = "";
  let model = fallbackModel;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    raw += chunk;
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const line of lines) {
      const parsed = consumeSseLine(line);
      if (!parsed) continue;
      model = parsed.model || model;
      content += parsed.content;
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    const parsed = consumeSseLine(buffer);
    if (parsed) {
      model = parsed.model || model;
      content += parsed.content;
    }
  }

  const text = content.trim();
  if (text) return { text, model, usage: null };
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

function assertSettings(settings) {
  if (!settings?.baseUrl) throw new Error("请先填写大模型接口地址。");
  if (!settings?.apiKey) throw new Error("请先填写 API Key。");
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

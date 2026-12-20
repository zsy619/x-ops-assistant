export const DEFAULT_SETTINGS = {
  provider: "openai",
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-4o-mini",
  temperature: 0.7,
  language: "zh",
  tone: "builder",
  instruction: "",
  postLimit: 280,
};

export const PROVIDER_PRESETS = {
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
  },
  deepseek: {
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
  },
  minimax: {
    label: "MiniMax",
    baseUrl: "https://api.minimax.cn/v1",
    model: "MiniMax-M3.1-Flash",
  },
  custom: {
    label: "自定义 OpenAI 兼容接口",
    baseUrl: "http://127.0.0.1:11434/v1",
    model: "llama3.1",
  },
};

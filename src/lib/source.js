const SOURCE_HOSTS = [
  { kind: "x", label: "X", hosts: ["x.com", "twitter.com"] },
  { kind: "wechat", label: "公众号", hosts: ["mp.weixin.qq.com"] },
  { kind: "github", label: "GitHub", hosts: ["github.com"] },
  { kind: "zhihu", label: "知乎", hosts: ["zhihu.com", "zhuanlan.zhihu.com"] },
  { kind: "juejin", label: "掘金", hosts: ["juejin.cn"] },
  { kind: "segmentfault", label: "思否", hosts: ["segmentfault.com"] },
  { kind: "weibo", label: "微博", hosts: ["weibo.com", "m.weibo.cn"] },
  { kind: "jike", label: "即刻", hosts: ["okjike.com", "web.okjike.com", "m.okjike.com"] },
  { kind: "medium", label: "Medium", hosts: ["medium.com"] },
  { kind: "substack", label: "Substack", hosts: ["substack.com"] },
  { kind: "arxiv", label: "arXiv", hosts: ["arxiv.org"] },
  { kind: "huggingface", label: "Hugging Face", hosts: ["huggingface.co"] },
  { kind: "gitlab", label: "GitLab", hosts: ["gitlab.com"] },
  { kind: "gitee", label: "Gitee", hosts: ["gitee.com"] },
  { kind: "hackernews", label: "Hacker News", hosts: ["news.ycombinator.com"] },
  { kind: "bilibili", label: "Bilibili", hosts: ["bilibili.com"] },
  { kind: "youtube", label: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  { kind: "xiaohongshu", label: "小红书", hosts: ["xiaohongshu.com"] },
  { kind: "linkedin", label: "LinkedIn", hosts: ["linkedin.com"] },
  { kind: "reddit", label: "Reddit", hosts: ["reddit.com"] },
  { kind: "producthunt", label: "Product Hunt", hosts: ["producthunt.com"] },
  { kind: "csdn", label: "CSDN", hosts: ["csdn.net"] },
  { kind: "cnblogs", label: "博客园", hosts: ["cnblogs.com"] },
  { kind: "stackoverflow", label: "Stack Overflow", hosts: ["stackoverflow.com"] },
  { kind: "npm", label: "npm", hosts: ["npmjs.com"] },
  { kind: "pypi", label: "PyPI", hosts: ["pypi.org"] },
  { kind: "yuque", label: "语雀", hosts: ["yuque.com"] },
  { kind: "notion", label: "Notion", hosts: ["notion.so", "notion.site"] },
  { kind: "feishu", label: "飞书", hosts: ["feishu.cn", "larksuite.com"] },
];

export const DEDICATED_SOURCE_MATCHES = [
  "https://x.com/*",
  "https://twitter.com/*",
  "https://mp.weixin.qq.com/*",
  "https://github.com/*",
  "https://www.github.com/*",
  "https://zhihu.com/*",
  "https://www.zhihu.com/*",
  "https://zhuanlan.zhihu.com/*",
  "https://juejin.cn/*",
  "https://www.juejin.cn/*",
  "https://segmentfault.com/*",
  "https://www.segmentfault.com/*",
  "https://weibo.com/*",
  "https://www.weibo.com/*",
  "https://m.weibo.cn/*",
  "https://web.okjike.com/*",
  "https://m.okjike.com/*",
  "https://medium.com/*",
  "https://*.medium.com/*",
  "https://*.substack.com/*",
  "https://arxiv.org/*",
  "https://www.arxiv.org/*",
  "https://huggingface.co/*",
  "https://www.huggingface.co/*",
  "https://gitlab.com/*",
  "https://www.gitlab.com/*",
  "https://gitee.com/*",
  "https://www.gitee.com/*",
  "https://news.ycombinator.com/*",
  "https://bilibili.com/*",
  "https://www.bilibili.com/*",
  "https://m.bilibili.com/*",
  "https://youtube.com/*",
  "https://www.youtube.com/*",
  "https://m.youtube.com/*",
  "https://youtu.be/*",
  "https://xiaohongshu.com/*",
  "https://www.xiaohongshu.com/*",
  "https://linkedin.com/*",
  "https://www.linkedin.com/*",
  "https://reddit.com/*",
  "https://www.reddit.com/*",
  "https://old.reddit.com/*",
  "https://producthunt.com/*",
  "https://www.producthunt.com/*",
  "https://blog.csdn.net/*",
  "https://www.csdn.net/*",
  "https://cnblogs.com/*",
  "https://www.cnblogs.com/*",
  "https://*.cnblogs.com/*",
  "https://stackoverflow.com/*",
  "https://www.stackoverflow.com/*",
  "https://npmjs.com/*",
  "https://www.npmjs.com/*",
  "https://pypi.org/*",
  "https://www.pypi.org/*",
  "https://yuque.com/*",
  "https://www.yuque.com/*",
  "https://*.yuque.com/*",
  "https://*.notion.site/*",
  "https://notion.so/*",
  "https://www.notion.so/*",
  "https://*.feishu.cn/*",
  "https://*.larksuite.com/*",
];

export function detectSourceKind(url = "") {
  const host = hostnameOf(url);
  if (!host) return "";
  const matched = SOURCE_HOSTS.find((item) => item.hosts.some((entry) => host === entry || host.endsWith(`.${entry}`)));
  if (matched) return matched.kind;
  if (/^https?:\/\//.test(String(url || ""))) return "web";
  return "";
}

export function sourceLabel(kind = "") {
  if (kind === "web") return "网页文章";
  return SOURCE_HOSTS.find((item) => item.kind === kind)?.label || "";
}

export function isReadableSourceUrl(url = "") {
  const value = String(url || "");
  if (!/^https?:\/\//.test(value)) return false;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(value)) return false;
  return Boolean(detectSourceKind(value));
}

export function sourceOriginPattern(url = "") {
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) return "";
    return `${parsed.protocol}//${parsed.host}/*`;
  } catch {
    return "";
  }
}

export function parseGithubUrl(url = "") {
  return parseRepoUrl(url, "github.com");
}

export function githubOpenSourceUrl(url = "") {
  return repoHomeUrl(url, "github.com", "https://github.com");
}

export function repoHomeUrl(url = "", host = "", origin = "") {
  const info = parseRepoUrl(url, host);
  if (!info?.owner || !info?.repo) return "";
  return `${origin}/${info.owner}/${info.repo}`;
}

export function sourceHomeUrl(url = "", kind = "") {
  if (kind === "github") return githubOpenSourceUrl(url) || url;
  if (kind === "gitlab") return repoHomeUrl(url, "gitlab.com", "https://gitlab.com") || url;
  if (kind === "gitee") return repoHomeUrl(url, "gitee.com", "https://gitee.com") || url;
  return String(url || "").trim();
}

export function parseRepoUrl(url = "", expectedHost = "") {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\./, "");
  if (expectedHost && host !== expectedHost && !host.endsWith(`.${expectedHost}`)) return null;
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  let [owner, repo, section, ...rest] = parts;
  if (section === "-") {
    section = rest[0] || "";
    rest = rest.slice(1);
  }
  if (!owner || !repo || ["settings", "orgs", "explore", "dashboard"].includes(owner)) return null;
  if (!section) return { owner, repo, kind: "readme", ref: "", path: "", number: "" };
  if (section === "blob" || section === "blame" || section === "raw" || section === "src") {
    const refAndPath = splitRepoRef(rest);
    return { owner, repo, kind: "file", ref: refAndPath.ref, path: refAndPath.path, number: "" };
  }
  if (section === "issues" && rest[0]) return { owner, repo, kind: "issue", ref: "", path: "", number: rest[0] };
  if (section === "discussions" && rest[0]) return { owner, repo, kind: "discussion", ref: "", path: "", number: rest[0] };
  if (section === "wiki" || section === "wikis") return { owner, repo, kind: "wiki", ref: "", path: rest.join("/"), number: "" };
  if ((section === "pull" || section === "pulls" || section === "merge_requests") && rest[0]) {
    return { owner, repo, kind: "pr", ref: "", path: "", number: rest[0] };
  }
  if (section === "releases" && rest[0] === "tag" && rest[1]) {
    return { owner, repo, kind: "release", ref: "", path: "", number: decodeURIComponent(rest.slice(1).join("/")) };
  }
  if (section === "releases" && rest[0]) {
    return { owner, repo, kind: "release", ref: "", path: "", number: decodeURIComponent(rest[0]) };
  }
  if (section === "tree" || section === "src") return { owner, repo, kind: "readme", ref: rest[0] || "", path: rest.slice(1).join("/"), number: "" };
  return { owner, repo, kind: "other", ref: "", path: "", number: "" };
}

export function clipSourceText(text, max = 12000) {
  const value = String(text || "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (value.length <= max) return value;
  return `${value.slice(0, max).trim()}\n…（后文已截断）`;
}

function hostnameOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function splitRepoRef(parts) {
  if (!parts.length) return { ref: "", path: "" };
  if (parts[0] === "refs" && parts[1] === "heads" && parts[2]) {
    return { ref: parts.slice(0, 3).join("/"), path: parts.slice(3).join("/") };
  }
  if (parts[0] === "branch" || parts[0] === "tag" || parts[0] === "commit") {
    return { ref: parts.slice(0, 2).join("/"), path: parts.slice(2).join("/") };
  }
  return { ref: parts[0] || "", path: parts.slice(1).join("/") };
}

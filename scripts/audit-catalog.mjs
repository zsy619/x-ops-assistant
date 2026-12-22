import { readFileSync, writeFileSync } from "node:fs";
import { FEATURE_CATALOG, catalogStats } from "../src/lib/catalog.js";

const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));

const sidepanel = readFileSync(new URL("../src/sidepanel/sidepanel.html", import.meta.url), "utf8");
const buttons = [...sidepanel.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((item) => item[1].trim());
const stats = catalogStats();
const delivered = FEATURE_CATALOG.filter((item) => item.status === "已交付");
const unmatched = delivered.filter((item) => !buttons.some((label) => item.name.includes(label) || label.includes(item.name))).slice(0, 40);

const lines = [
  "# 目录对账",
  "",
  `盘点版本：${manifest.version}`,
  "",
  `- 目录合计：${stats.total}`,
  `- 已交付：${stats.byStatus["已交付"] || 0}`,
  `- 未做：${stats.byStatus["未做"] || 0}`,
  `- 平台：${stats.byStatus["平台"] || 0}`,
  `- 侧栏可见按钮：${buttons.length}`,
  "",
  "「已交付」含读取、提示、打开页面等非按钮能力，数量会大于侧栏按钮数。下面列出名称对不上侧栏按钮的已交付项，供人工复核。",
  "",
  ...unmatched.map((item) => `- ${item.id}. ${item.name}`),
  "",
];

writeFileSync(new URL("../docs/catalog-audit.md", import.meta.url), lines.join("\n"));
console.log("catalog audit", stats.byStatus, "buttons", buttons.length, "unmatched sample", unmatched.length);

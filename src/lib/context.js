export function pageBodyText(context = {}) {
  if (context?.sourceKind && context.sourceKind !== "x") return String(context?.pageText || context?.tweetText || "").trim();
  return String(context?.tweetText || context?.pageText || "").trim();
}

export function hasPageContent(context = {}) {
  return Boolean(pageBodyText(context) || String(context?.selection || "").trim());
}

export function samePageContext(left = {}, right = {}) {
  return Boolean(
    (left.tweetUrl || left.url) &&
      (left.tweetUrl || left.url) === (right.tweetUrl || right.url) &&
      (left.pageKind || "") === (right.pageKind || "")
  );
}

export function normalizePageContext(context = {}) {
  const next = { ...(context || {}) };
  if (!next.tweetText && next.pageText) next.tweetText = next.pageText;
  if (!next.pageText && next.tweetText) next.pageText = next.tweetText;
  if (!next.tweetUrl && next.url) next.tweetUrl = next.url;
  if (!next.url && next.tweetUrl) next.url = next.tweetUrl;
  if (!next.sourceKind && next.url) next.sourceKind = "x";
  return next;
}

export function isXSource(context = {}) {
  return !context?.sourceKind || context.sourceKind === "x";
}

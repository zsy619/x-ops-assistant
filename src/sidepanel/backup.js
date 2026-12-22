export function backupSummary(payload = {}) {
  return [
    payload.version ? `版本 ${payload.version}` : "",
    `素材 ${Array.isArray(payload.library) ? payload.library.length : 0} 条`,
    `收藏 ${Array.isArray(payload.bookmarks) ? payload.bookmarks.length : 0} 条`,
    `草稿 ${Array.isArray(payload.drafts) ? payload.drafts.length : 0} 条`,
    `搜索 ${Array.isArray(payload.searches) ? payload.searches.length : 0} 条`,
  ]
    .filter(Boolean)
    .join(" · ");
}

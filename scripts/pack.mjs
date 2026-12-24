import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "dist/unpacked");

rmSync(join(dest, "src"), { recursive: true, force: true });
mkdirSync(join(dest, "scripts"), { recursive: true });
mkdirSync(join(dest, "icons"), { recursive: true });
mkdirSync(join(dest, "docs"), { recursive: true });
mkdirSync(join(dest, "test/fixtures"), { recursive: true });
cpSync(join(root, "src"), join(dest, "src"), { recursive: true });
cpSync(join(root, "icons"), join(dest, "icons"), { recursive: true });
for (const file of ["manifest.json", "package.json", "README.md", "CHANGELOG.md"]) {
  cpSync(join(root, file), join(dest, file));
}
for (const file of ["check.mjs", "build-catalog.mjs", "audit-catalog.mjs", "pack.mjs"]) {
  cpSync(join(root, "scripts", file), join(dest, "scripts", file));
}
for (const file of ["ops-features.md", "permissions.md", "qa-smoke.md", "catalog-audit.md", "material-3-optimization.md", "juejin-material-spec.md", "writing-styles.md", "content-build.md", "reply-quality.md", "optimize-100.md"]) {
  cpSync(join(root, "docs", file), join(dest, "docs", file));
}
cpSync(join(root, "test/fixtures"), join(dest, "test/fixtures"), { recursive: true });
console.log("packed", dest);

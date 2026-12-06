import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const required = [
  "VERSION",
  "frontend/package.json",
  "frontend/package-lock.json",
  "frontend/vercel.json",
  "backend/package.json",
  "backend/render.yaml",
  "backend/.env.example",
  "desktop/package.json",
  "desktop/.env.example",
  "packages/sdk/package.json",
  "packages/react-sdk/package.json",
  "packages/python-sdk/pyproject.toml",
  "integrations/figma/manifest.json",
  "docs/README.md",
  "CONTRIBUTING.md",
  "SECURITY.md"
];
const failures = [];
if (fs.existsSync(path.join(root, "package.json"))) failures.push("Do not add a root package.json; app package boundaries are intentional.");
for (const entry of required) {
  if (!fs.existsSync(path.join(root, entry))) failures.push(`Missing required repository file: ${entry}`);
}

const vercel = JSON.parse(fs.readFileSync(path.join(root, "frontend/vercel.json"), "utf8"));
const apiRewrite = (vercel.rewrites || []).some((rule) =>
  rule.source === "/api/v1/:path*" && rule.destination === "https://arcdraw.onrender.com/api/v1/:path*"
);
if (!apiRewrite) failures.push("Vercel API rewrite no longer points at the configured Render API.");

const renderText = fs.readFileSync(path.join(root, "backend/render.yaml"), "utf8");
if (!/^\s+rootDir:\s*backend\s*$/m.test(renderText)) failures.push("Render Blueprint rootDir must remain backend.");
if (!/^\s+startCommand:\s*npm start\s*$/m.test(renderText)) failures.push("Render startCommand must remain npm start.");

const releaseVersion = fs.readFileSync(path.join(root, "VERSION"), "utf8").trim();
if (!/^\d+\.\d+\.\d+$/.test(releaseVersion)) failures.push("VERSION must contain a semantic version such as 1.1.0.");

const appPackages = {};
for (const dir of ["frontend", "backend", "desktop"]) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, dir, "package.json"), "utf8"));
  appPackages[dir] = pkg;
  if (pkg.engines?.node !== "22.x") failures.push(`${dir}/package.json should pin the supported Node 22 LTS major.`);
}
if (appPackages.frontend?.version !== appPackages.desktop?.version) {
  failures.push("Frontend and desktop release versions must stay aligned.");
}
if (appPackages.frontend?.version !== releaseVersion || appPackages.desktop?.version !== releaseVersion) {
  failures.push("VERSION, frontend/package.json and desktop/package.json must stay aligned.");
}
const frontendLock = JSON.parse(fs.readFileSync(path.join(root, "frontend/package-lock.json"), "utf8"));
if (frontendLock.version !== appPackages.frontend.version || frontendLock.packages?.[""]?.version !== appPackages.frontend.version) {
  failures.push("Frontend package-lock.json version must match frontend/package.json.");
}

const forbiddenDirs = new Set(["node_modules", "dist", ".vite", "__pycache__", ".pytest_cache"]);
function walk(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (item.name === ".git") continue;
    const full = path.join(dir, item.name);
    if (item.isDirectory()) {
      if (forbiddenDirs.has(item.name)) failures.push(`Generated directory must not be committed: ${path.relative(root, full)}`);
      else walk(full);
    } else if (/^\.env(?!\.example$)/.test(item.name)) {
      failures.push(`Local environment file must not be committed: ${path.relative(root, full)}`);
    }
  }
}
walk(root);

if (failures.length) {
  console.error("ArcDraw repository check failed:\n- " + failures.join("\n- "));
  process.exitCode = 1;
} else {
  console.log("ArcDraw repository checks passed. Deployment roots remain frontend (Vercel) and backend (Render).");
}

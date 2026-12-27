import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const ROOT = path.resolve(import.meta.dirname, "..");
const CHROME_DIR = path.join(ROOT, "dist-chrome");
const FIREFOX_DIR = path.join(ROOT, "dist-firefox");

function cleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else if (!entry.name.startsWith("_tmp_")) fs.copyFileSync(s, d);
  }
}

const HOST_PERMISSIONS = [
  "https://api.crossref.org/*",
  "https://api.openalex.org/*",
  "https://inspirehep.net/*",
  "https://api.datacite.org/*",
  "https://export.arxiv.org/*",
  "https://api.creem.io/*",
];

const CONTENT_MATCHES = [
  "https://scholar.google.com/*",
  "https://scholar.google.co.uk/*",
  "https://scholar.google.de/*",
  "https://scholar.google.ca/*",
  "https://arxiv.org/abs/*",
  "https://arxiv.org/list/*",
  "https://arxiv.org/search/*",
  "https://ieeexplore.ieee.org/document/*",
  "https://ieeexplore.ieee.org/search/*",
  "https://pubmed.ncbi.nlm.nih.gov/*",
  "https://www.overleaf.com/project/*",
];

function makeBaseManifest() {
  return {
    manifest_version: 3,
    name: "CiteGuard — BibTeX Auditor & Retraction Checker",
    short_name: "CiteGuard",
    version: "1.0.3",
    description:
      "100% browser-local BibTeX one-click auditor: detect retracted papers, AI-hallucinated DOIs, and arXiv preprints with published versions.",
    icons: {
      16: "icons/icon-16.png",
      32: "icons/icon-32.png",
      48: "icons/icon-48.png",
      128: "icons/icon-128.png",
    },
    action: {
      default_title: "CiteGuard — Audit BibTeX & Check Retractions",
      default_popup: "src/popup/index.html",
      default_icon: {
        16: "icons/icon-16.png",
        32: "icons/icon-32.png",
        48: "icons/icon-48.png",
      },
    },
    permissions: ["storage", "activeTab"],
    host_permissions: HOST_PERMISSIONS,
    content_scripts: [
      {
        matches: CONTENT_MATCHES,
        js: ["content.js"],
        run_at: "document_idle",
      },
    ],
  };
}

function makeChromeManifest() {
  return {
    ...makeBaseManifest(),
    background: {
      service_worker: "background.js",
      type: "module",
    },
    side_panel: {
      default_path: "src/popup/index.html",
    },
  };
}

function makeFirefoxManifest() {
  return {
    ...makeBaseManifest(),
    background: {
      scripts: ["background.js"],
      type: "module",
    },
    sidebar_action: {
      default_title: "CiteGuard",
      default_panel: "src/popup/index.html",
      default_icon: {
        32: "icons/icon-32.png",
      },
    },
    browser_specific_settings: {
      gecko: {
        id: "citeguard@draftledger.dev",
        strict_min_version: "121.0",
        data_collection_permissions: {
          required: ["none"],
        },
      },
    },
  };
}

cleanDir(CHROME_DIR);
cleanDir(FIREFOX_DIR);

// 1. Build Popup UI into dist-chrome
await build({
  root: ROOT,
  base: "./",
  plugins: [react()],
  build: {
    outDir: CHROME_DIR,
    emptyOutDir: false,
    rollupOptions: {
      input: {
        popup: path.join(ROOT, "src/popup/index.html"),
      },
    },
  },
  logLevel: "warn",
});

// 2. Build Background worker as self-contained ES bundle
await build({
  root: ROOT,
  build: {
    outDir: CHROME_DIR,
    emptyOutDir: false,
    lib: {
      entry: path.join(ROOT, "src/background/index.ts"),
      name: "CiteGuardBackground",
      formats: ["es"],
      fileName: () => "background.js",
    },
  },
  logLevel: "warn",
});

// 3. Build Content script as self-contained IIFE bundle
await build({
  root: ROOT,
  build: {
    outDir: CHROME_DIR,
    emptyOutDir: false,
    lib: {
      entry: path.join(ROOT, "src/content/index.ts"),
      name: "CiteGuardContent",
      formats: ["iife"],
      fileName: () => "content.js",
    },
  },
  logLevel: "warn",
});

// 4. Copy icons into dist-chrome
copyDir(path.join(ROOT, "public/icons"), path.join(CHROME_DIR, "icons"));

// 5. Mirror dist-chrome -> dist-firefox before writing browser-specific manifests
copyDir(CHROME_DIR, FIREFOX_DIR);

fs.writeFileSync(
  path.join(CHROME_DIR, "manifest.json"),
  JSON.stringify(makeChromeManifest(), null, 2) + "\n"
);
fs.writeFileSync(
  path.join(FIREFOX_DIR, "manifest.json"),
  JSON.stringify(makeFirefoxManifest(), null, 2) + "\n"
);

console.log("Built dist-chrome/ and dist-firefox/ successfully.");

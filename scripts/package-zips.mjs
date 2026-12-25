import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const RELEASES = path.join(ROOT, "releases");
fs.mkdirSync(RELEASES, { recursive: true });

function zipDir(srcDir, outZip) {
  fs.rmSync(outZip, { force: true });
  execFileSync("python3", [
    "-c",
    `import os, sys, zipfile
src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for root, _, files in os.walk(src):
        for f in sorted(files):
            full = os.path.join(root, f)
            rel = os.path.relpath(full, src)
            zf.write(full, rel)
`,
    srcDir,
    outZip,
  ]);
  const stat = fs.statSync(outZip);
  console.log(`Packaged ${outZip} (${stat.size} bytes)`);
}

zipDir(path.join(ROOT, "dist-chrome"), path.join(RELEASES, "citeguard-v1.0.0-chrome.zip"));
zipDir(path.join(ROOT, "dist-firefox"), path.join(RELEASES, "citeguard-v1.0.0-firefox.zip"));

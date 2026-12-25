import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const svgPath = path.join(ROOT, "public/icons/citeguard.svg");
const outDir = path.join(ROOT, "public/icons");
const svgContent = fs.readFileSync(svgPath, "utf8");

const sizes = [16, 32, 48, 128, 512];

for (const size of sizes) {
  const htmlPath = path.join(outDir, `_tmp_icon_${size}.html`);
  const pngPath = path.join(outDir, `icon-${size}.png`);
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{margin:0;padding:0;box-sizing:border-box}
    html,body{width:${size}px;height:${size}px;background:transparent;overflow:hidden}
    svg{width:${size}px;height:${size}px;display:block}
  </style></head><body>${svgContent}</body></html>`;

  fs.writeFileSync(htmlPath, html, "utf8");
  execFileSync("/usr/bin/google-chrome", [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--default-background-color=00000000",
    "--hide-scrollbars",
    `--window-size=${size},${size}`,
    "--force-device-scale-factor=1",
    `--screenshot=${pngPath}`,
    `file://${htmlPath}`,
  ], { stdio: "pipe" });
  fs.unlinkSync(htmlPath);
  console.log(`Rendered ${pngPath} (${fs.statSync(pngPath).size} bytes)`);
}

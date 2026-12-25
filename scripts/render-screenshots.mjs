import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const ASSETS = path.join(ROOT, "store-assets");
const HTML_DIR = path.join(ASSETS, "html");
fs.mkdirSync(HTML_DIR, { recursive: true });

const svgIcon = fs.readFileSync(path.join(ROOT, "public/icons/citeguard.svg"), "utf8");
const iconDataUri = "data:image/svg+xml;base64," + Buffer.from(svgIcon).toString("base64");

const BASE_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1280px;height:800px;overflow:hidden}
body{
  font-family:Inter,"Noto Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  color:#d6dbe3;background:#0a0e14;position:relative;
  background-image:
    radial-gradient(760px 440px at 8% -10%, rgba(16,185,129,.26), transparent 70%),
    radial-gradient(680px 420px at 100% 8%, rgba(59,130,246,.20), transparent 70%),
    radial-gradient(600px 360px at 50% 112%, rgba(16,185,129,.14), transparent 70%);
}
.mono{font-family:"JetBrains Mono","DejaVu Sans Mono",ui-monospace,monospace}
.hdr{position:absolute;left:48px;right:48px;top:28px;height:68px;display:flex;align-items:center;gap:16px}
.hdr img{width:54px;height:54px;border-radius:12px}
.hdr h1{font-size:32px;font-weight:800;color:#fff;letter-spacing:-.5px;line-height:1.12}
.hdr .tag{font-size:15.5px;color:#94a3b8;margin-top:4px}
.pill{margin-left:auto;border:1px solid rgba(52,211,153,.38);background:rgba(16,185,129,.18);color:#6ee7b7;border-radius:999px;padding:8px 16px;font-size:13.5px;font-weight:600;white-space:nowrap}
.pill b{color:#d1fae5;font-weight:700}
.win{position:absolute;left:48px;top:116px;width:1184px;height:616px;background:#111722;border:1px solid #263348;border-radius:14px;overflow:hidden;box-shadow:0 28px 60px rgba(0,0,0,.55)}
.tbar{height:38px;background:#171f2e;display:flex;align-items:center;padding:0 16px;border-bottom:1px solid #232f42;position:relative}
.dot{width:11px;height:11px;border-radius:50%;display:inline-block;margin-right:7px}
.urlbar{position:absolute;left:50%;transform:translateX(-50%);background:#0c111b;border:1px solid #263348;border-radius:6px;padding:4px 18px;font-size:12.5px;color:#94a3b8;white-space:nowrap}
.tstat{margin-left:auto;font-size:12.5px;color:#34d399;font-weight:600}
.ftr{position:absolute;left:48px;right:48px;bottom:0;height:60px;display:flex;align-items:center;gap:26px;font-size:14px;color:#cbd5e1;white-space:nowrap}
.ftr .ck{color:#34d399;margin-right:6px;font-weight:800}
.ftr .r{margin-left:auto;color:#64748b;font-size:13.5px}
.badge{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;border:1px solid}
.b-ok{background:rgba(16,185,129,.15);border-color:rgba(52,211,153,.45);color:#6ee7b7}
.b-red{background:rgba(239,68,68,.18);border-color:rgba(248,113,113,.5);color:#fca5a5}
.b-amb{background:rgba(245,158,11,.18);border-color:rgba(251,191,36,.5);color:#fde68a}
.b-blu{background:rgba(59,130,246,.16);border-color:rgba(96,165,250,.45);color:#93c5fd}
`;

const slide1 = `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}
.grid{display:grid;grid-template-columns:1.22fr .98fr;height:578px}
.left{padding:24px 26px;border-right:1px solid #232f42;background:#0d131d;display:flex;flex-direction:column;gap:14px}
.right{padding:18px 20px;background:#0b1018;display:flex;flex-direction:column;gap:11px}
.site-tag{font-size:11.5px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#60a5fa}
.paper-title{font-size:21px;font-weight:700;color:#f8fafc;line-height:1.3}
.authors{font-size:13.5px;color:#94a3b8}
.abs{font-size:13px;color:#cbd5e1;line-height:1.58;background:#131b28;border:1px solid #232f42;border-radius:10px;padding:14px}
.meta-row{display:flex;gap:10px;flex-wrap:wrap}
.chip{background:#172030;border:1px solid #2a3952;border-radius:8px;padding:6px 11px;font-size:12px;color:#cbd5e1}
.float-pill{margin-top:auto;align-self:flex-end;display:inline-flex;align-items:center;gap:9px;background:#0f172a;border:1.5px solid #34d399;border-radius:999px;padding:9px 16px;color:#fff;font-size:13px;font-weight:700;box-shadow:0 12px 28px rgba(16,185,129,.22)}
.pop-hdr{display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid #1e293b}
.pop-brand{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700;color:#fff}
.kpi4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.kpi{background:#131b28;border:1px solid #232f42;border-radius:9px;padding:8px;text-align:center}
.kpi .v{font-size:19px;font-weight:800}
.kpi .l{font-size:10.5px;color:#8b9bb4;margin-top:2px}
.card{background:#131b28;border:1px solid #232f42;border-radius:10px;padding:11px 13px}
.card-h{display:flex;align-items:center;justify-content:space-between;margin-bottom:5px}
.card-t{font-size:13px;font-weight:700;color:#f8fafc}
.card-d{font-size:11.8px;color:#94a3b8;line-height:1.45;margin-top:4px}
.btn-row{display:flex;gap:8px;margin-top:8px}
.btn{padding:6px 11px;border-radius:7px;font-size:11.5px;font-weight:700;border:1px solid #334155;background:#1e293b;color:#f1f5f9}
.btn.pri{background:#059669;border-color:#10b981;color:#fff}
</style></head><body>
<div class="hdr">
  <img src="${iconDataUri}" alt="CiteGuard"/>
  <div>
    <h1>CiteGuard</h1>
    <div class="tag">One-Click BibTeX Auditor, Retraction Checker &amp; arXiv Preprint Upgrader</div>
  </div>
  <div class="pill"><b>100% Browser-Local</b> • Zero Backend</div>
</div>
<div class="win">
  <div class="tbar">
    <span class="dot" style="background:#ef4444"></span>
    <span class="dot" style="background:#f59e0b"></span>
    <span class="dot" style="background:#10b981"></span>
    <div class="urlbar mono">arxiv.org/abs/2310.05512 — Scholar • arXiv • IEEE • PubMed • Overleaf</div>
    <div class="tstat">● Crossref + OpenAlex Live</div>
  </div>
  <div class="grid">
    <div class="left">
      <div class="site-tag">arXiv.org • Computer Science &gt; Machine Learning</div>
      <div class="paper-title">Sparse Attention Routing for Long-Context Reasoning in Transformer Architectures</div>
      <div class="authors">Maya Lin, Rohan Patel, Elena Novak • Submitted Oct 2023 • arXiv:2310.05512</div>
      <div class="meta-row">
        <span class="chip mono">DOI: 10.48550/arXiv.2310.05512</span>
        <span class="chip">cs.LG</span>
        <span class="chip">cs.CL</span>
      </div>
      <div class="abs">
        <b>Abstract:</b> Long-context reasoning in large language models remains constrained by quadratic attention complexity. We introduce Sparse Attention Routing (SAR), a deterministic block-sparse routing mechanism that preserves 99.4% retrieval accuracy at 128k context length while reducing GPU memory bandwidth by 3.8× across standard benchmarks.
      </div>
      <div class="float-pill">
        <span style="width:9px;height:9px;border-radius:50%;background:#34d399;display:inline-block"></span>
        CiteGuard • Published ICML 2024 Version Found
      </div>
    </div>
    <div class="right">
      <div class="pop-hdr">
        <div class="pop-brand">
          <img src="${iconDataUri}" style="width:24px;height:24px;border-radius:6px"/>
          CiteGuard Popup
        </div>
        <span class="badge b-ok">PRO • Unlimited</span>
      </div>
      <div class="kpi4">
        <div class="kpi"><div class="v" style="color:#34d399">14</div><div class="l">Verified</div></div>
        <div class="kpi"><div class="v" style="color:#f87171">1</div><div class="l">Retracted</div></div>
        <div class="kpi"><div class="v" style="color:#fbbf24">2</div><div class="l">Mismatch</div></div>
        <div class="kpi"><div class="v" style="color:#60a5fa">3</div><div class="l">Upgradable</div></div>
      </div>
      <div class="card" style="border-color:rgba(251,191,36,.4)">
        <div class="card-h"><span class="mono" style="font-size:12px;color:#93c5fd">@misc{lin2023sparse}</span><span class="badge b-amb">Published Version</span></div>
        <div class="card-t">Sparse Attention Routing for Long-Context Reasoning</div>
        <div class="card-d">Peer-reviewed version found in <b>ICML 2024</b> (DOI: 10.1145/3613904.3642100).</div>
        <div class="btn-row"><span class="btn pri">Upgrade to ICML 2024 BibTeX</span><span class="btn">Copy Clean</span></div>
      </div>
      <div class="card" style="border-color:rgba(248,113,113,.45)">
        <div class="card-h"><span class="mono" style="font-size:12px;color:#fca5a5">@article{miller2022assay}</span><span class="badge b-red">RETRACTED</span></div>
        <div class="card-t">Synthetic Biomarker Discovery in High-Throughput Assays</div>
        <div class="card-d">Retraction Notice (2024-03-15) confirmed by Crossref &amp; OpenAlex.</div>
      </div>
      <div class="card" style="border-color:rgba(52,211,153,.35)">
        <div class="card-h"><span class="mono" style="font-size:12px;color:#6ee7b7">@inproceedings{vaswani2017}</span><span class="badge b-ok">Verified</span></div>
        <div class="card-t">Attention Is All You Need</div>
        <div class="card-d">DOI, title, authors &amp; year match Crossref. Acronyms auto-braced.</div>
      </div>
    </div>
  </div>
</div>
<div class="ftr">
  <span><span class="ck">✓</span>Live Crossref + OpenAlex Verification</span>
  <span><span class="ck">✓</span>Catch Retracted &amp; Hallucinated DOIs</span>
  <span><span class="ck">✓</span>1-Click arXiv → Published Upgrade</span>
  <span class="r">Chrome • Firefox • Edge (MV3)</span>
</div>
</body></html>`;

const slide2 = `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}
.split{display:grid;grid-template-columns:1.02fr .98fr;height:578px}
.codepane{background:#0b0f17;border-right:1px solid #232f42;padding:20px 22px;font-size:12.5px;line-height:1.58;display:flex;flex-direction:column;gap:12px}
.reportpane{background:#0e141f;padding:20px 22px;display:flex;flex-direction:column;gap:12px}
.sec-lbl{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;color:#94a3b8}
.bib-block{background:#121926;border:1px solid #232f42;border-left:4px solid #334155;border-radius:8px;padding:11px 13px;white-space:pre;color:#cbd5e1;font-size:12px;line-height:1.5}
.bib-block.err{border-left-color:#ef4444;background:rgba(239,68,68,.07)}
.bib-block.warn{border-left-color:#f59e0b;background:rgba(245,158,11,.07)}
.alert-card{background:#131b28;border:1px solid #263348;border-radius:10px;padding:13px 15px}
.alert-card.red{border-color:rgba(248,113,113,.45);background:linear-gradient(180deg,rgba(239,68,68,.09),#131b28)}
.alert-card.amb{border-color:rgba(251,191,36,.45);background:linear-gradient(180deg,rgba(245,158,11,.08),#131b28)}
.alert-card h3{font-size:14.5px;color:#fff;margin:6px 0 4px}
.alert-card p{font-size:12.5px;color:#cbd5e1;line-height:1.5}
.exp-bar{margin-top:auto;display:flex;align-items:center;justify-content:space-between;background:#131b28;border:1px solid #263348;border-radius:10px;padding:10px 14px}
.exp-btns{display:flex;gap:7px}
.eb{padding:5px 10px;border-radius:6px;background:#1d283a;border:1px solid #33445f;color:#e2e8f0;font-size:11.5px;font-weight:700}
</style></head><body>
<div class="hdr">
  <img src="${iconDataUri}" alt="CiteGuard"/>
  <div>
    <h1>Catch Retracted &amp; AI-Hallucinated Citations</h1>
    <div class="tag">Audit entire .bib files in seconds before submitting to IEEE, ACM, Springer, or Overleaf</div>
  </div>
  <div class="pill"><b>Zero False Confidence</b> • Live DOI Check</div>
</div>
<div class="win">
  <div class="tbar">
    <span class="dot" style="background:#ef4444"></span>
    <span class="dot" style="background:#f59e0b"></span>
    <span class="dot" style="background:#10b981"></span>
    <div class="urlbar mono">CiteGuard Batch Auditor — references.bib (24 entries audited in 1.8s)</div>
    <div class="tstat">3 Critical Issues Caught</div>
  </div>
  <div class="split">
    <div class="codepane">
      <div class="sec-lbl">Input Bibliography (references.bib)</div>
      <div class="bib-block err mono">@article{miller2022assay,
  author  = {Miller, Dana and Park, Joon},
  title   = {Synthetic Biomarker Discovery in High-Throughput Assays},
  journal = {Journal of Synthetic Biology},
  year    = {2022},
  doi     = {10.1000/retracted.2022.99}   % &lt;-- RETRACTED 2024-03-15
}</div>
      <div class="bib-block err mono">@article{ghost2025quantum,
  author  = {Ghost, Elena},
  title   = {Quantum-Entangled Transformer Kernels for Mars Rovers},
  journal = {Nature Imaginary Robotics},
  year    = {2025},
  doi     = {10.9999/hallucinated.2025.404}  % &lt;-- 404 NOT FOUND
}</div>
      <div class="bib-block warn mono">@article{chen2023protein,
  author  = {Chen, Wei},
  title   = {Zero-Shot Graph Neural Networks for Protein Folding},
  year    = {2023},
  doi     = {10.1000/different.paper.123}  % &lt;-- TITLE MISMATCH
}</div>
    </div>
    <div class="reportpane">
      <div class="sec-lbl">CiteGuard Live Audit Diagnostics</div>
      <div class="alert-card red">
        <span class="badge b-red">CRITICAL • RETRACTED PAPER</span>
        <h3>miller2022assay — Retraction Notice Confirmed</h3>
        <p>Flagged as <b>retracted (2024-03-15)</b> in both Crossref <span class="mono">updated-by</span> and OpenAlex <span class="mono">is_retracted: true</span>. Remove before journal submission.</p>
      </div>
      <div class="alert-card red">
        <span class="badge b-red">CRITICAL • HALLUCINATED DOI (404)</span>
        <h3>ghost2025quantum — Non-Existent DOI</h3>
        <p>DOI <span class="mono">10.9999/hallucinated.2025.404</span> returned 404 from Crossref &amp; OpenAlex. Typical signature of an LLM-hallucinated reference.</p>
      </div>
      <div class="alert-card amb">
        <span class="badge b-amb">WARNING • DOI METADATA MISMATCH</span>
        <h3>chen2023protein — Wrong Paper Linked</h3>
        <p>DOI resolves to <i>"Coastal Sediment Transport Under Tidal Currents"</i> (2018), not <i>"Zero-Shot Graph Neural Networks"</i>.</p>
      </div>
      <div class="exp-bar">
        <span style="font-size:12.5px;font-weight:700;color:#e2e8f0">Export Audit Report &amp; Clean BibTeX</span>
        <div class="exp-btns">
          <span class="eb">BIB</span><span class="eb">CSV</span><span class="eb">JSON</span><span class="eb">APA</span><span class="eb">IEEE</span><span class="eb">RIS</span>
        </div>
      </div>
    </div>
  </div>
</div>
<div class="ftr">
  <span><span class="ck">✓</span>Crossref update-to &amp; OpenAlex is_retracted</span>
  <span><span class="ck">✓</span>Title, Year &amp; Author Cross-Check</span>
  <span><span class="ck">✓</span>Duplicate Key &amp; Acronym Bracing</span>
  <span class="r">100% Local • No Data Leaves Your Browser</span>
</div>
</body></html>`;

const slide3 = `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}
.stage{height:578px;padding:30px 32px;display:flex;flex-direction:column;gap:22px;background:#0d131d}
.diff{display:grid;grid-template-columns:1fr 120px 1fr;align-items:center;gap:14px;flex:1}
.pane{height:100%;background:#121926;border:1px solid #263348;border-radius:12px;padding:20px;display:flex;flex-direction:column;gap:12px}
.pane.after{border-color:rgba(52,211,153,.5);background:linear-gradient(180deg,rgba(16,185,129,.08),#121926)}
.pane-h{display:flex;align-items:center;justify-content:space-between}
.pane-title{font-size:15px;font-weight:700;color:#fff}
.code{background:#090d14;border:1px solid #1f2b3e;border-radius:9px;padding:15px;font-size:12.5px;line-height:1.68;color:#cbd5e1;white-space:pre;flex:1}
.hl-old{background:rgba(245,158,11,.18);color:#fde68a;padding:1px 4px;border-radius:4px}
.hl-new{background:rgba(16,185,129,.22);color:#6ee7b7;padding:1px 4px;border-radius:4px}
.mid{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center}
.arrow-btn{width:68px;height:68px;border-radius:50%;background:linear-gradient(135deg,#059669,#10b981);display:flex;align-items:center;justify-content:center;color:#fff;font-size:30px;font-weight:800;box-shadow:0 12px 28px rgba(16,185,129,.35)}
.mid-lbl{font-size:12px;font-weight:700;color:#6ee7b7}
.fixes{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.fix-card{background:#121926;border:1px solid #232f42;border-radius:10px;padding:13px 15px}
.fix-card b{color:#fff;font-size:13.5px;display:block;margin-bottom:4px}
.fix-card span{color:#94a3b8;font-size:12.2px}
</style></head><body>
<div class="hdr">
  <img src="${iconDataUri}" alt="CiteGuard"/>
  <div>
    <h1>1-Click arXiv Preprint → Published Upgrade</h1>
    <div class="tag">Automatically replace stale arXiv citations with official peer-reviewed journal &amp; conference BibTeX</div>
  </div>
  <div class="pill"><b>Auto-Hygiene</b> • Acronym Bracing Included</div>
</div>
<div class="win">
  <div class="tbar">
    <span class="dot" style="background:#ef4444"></span>
    <span class="dot" style="background:#f59e0b"></span>
    <span class="dot" style="background:#10b981"></span>
    <div class="urlbar mono">CiteGuard Preprint Upgrader — arXiv:2310.05512 → ICML 2024 Proceedings</div>
    <div class="tstat">✓ Exact Match (98% Confidence)</div>
  </div>
  <div class="stage">
    <div class="diff">
      <div class="pane">
        <div class="pane-h">
          <span class="pane-title">Before — Stale Preprint</span>
          <span class="badge b-amb">arXiv Preprint</span>
        </div>
        <div class="code mono"><span class="hl-old">@misc{lin2023sparse,</span>
  author  = {Lin, Maya; Patel, Rohan},
  title   = {Sparse Attention Routing for
             LLM Long-Context Reasoning},
  <span class="hl-old">journal = {arXiv preprint arXiv:2310.05512},</span>
  eprint  = {2310.05512},
  <span class="hl-old">year    = {2023}</span>
}</div>
      </div>
      <div class="mid">
        <div class="arrow-btn">→</div>
        <div class="mid-lbl">1-Click<br/>Upgrade</div>
      </div>
      <div class="pane after">
        <div class="pane-h">
          <span class="pane-title">After — Peer-Reviewed BibTeX</span>
          <span class="badge b-ok">Verified • ICML 2024</span>
        </div>
        <div class="code mono"><span class="hl-new">@inproceedings{lin2023sparse,</span>
  author    = {Lin, Maya <span class="hl-new">and</span> Patel, Rohan},
  title     = {Sparse Attention Routing for
               <span class="hl-new">{LLM}</span> Long-Context Reasoning},
  <span class="hl-new">booktitle = {Proceedings of ICML 2024},</span>
  <span class="hl-new">pages     = {4120--4134},</span>
  <span class="hl-new">year      = {2024},</span>
  <span class="hl-new">doi       = {10.1145/3613904.3642100}</span>
}</div>
      </div>
    </div>
    <div class="fixes">
      <div class="fix-card">
        <b>Venue &amp; DOI Upgraded</b>
        <span>Swaps @misc arXiv entries to @article / @inproceedings with official pages &amp; DOI.</span>
      </div>
      <div class="fix-card">
        <b>BibTeX Hygiene Fixed</b>
        <span>Auto-braces {LLM}, {IEEE}, {GPU}, {3D} so LaTeX styles never lowercase acronyms.</span>
      </div>
      <div class="fix-card">
        <b>Batch Bibliography Ready</b>
        <span>Upgrade dozens of stale arXiv preprints across an entire Overleaf .bib file in one click.</span>
      </div>
    </div>
  </div>
</div>
<div class="ftr">
  <span><span class="ck">✓</span>Works on Google Scholar, arXiv, IEEE, PubMed &amp; Overleaf</span>
  <span><span class="ck">✓</span>Zero Manual Re-Typing</span>
  <span class="r">CiteGuard v1.0.0</span>
</div>
</body></html>`;

const slide4 = `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}
.wrap{height:578px;padding:30px 40px;display:flex;flex-direction:column;gap:20px;background:#0d131d}
.plans{display:grid;grid-template-columns:1fr 1.15fr;gap:24px;flex:1}
.pcard{background:#121926;border:1px solid #263348;border-radius:14px;padding:26px 28px;display:flex;flex-direction:column;gap:14px}
.pcard.pro{border:1.5px solid rgba(52,211,153,.55);background:linear-gradient(180deg,rgba(16,185,129,.10),#121926)}
.pname{font-size:21px;font-weight:800;color:#fff;display:flex;align-items:center;justify-content:space-between}
.pprice{font-size:40px;font-weight:800;color:#fff;letter-spacing:-1px}
.pprice span{font-size:16px;font-weight:500;color:#94a3b8;letter-spacing:0}
.plist{list-style:none;display:flex;flex-direction:column;gap:11px;margin-top:4px;font-size:14.5px;color:#dbe4f0}
.plist li{display:flex;align-items:center;gap:10px}
.ck2{color:#34d399;font-weight:800;font-size:16px}
.cta-row{margin-top:auto;display:flex;gap:12px}
.cta{flex:1;text-align:center;padding:12px 16px;border-radius:10px;font-size:14px;font-weight:700;border:1px solid #33445f;background:#1a2436;color:#e2e8f0}
.cta.pri{background:#059669;border-color:#10b981;color:#fff}
.trust{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.titem{background:#121926;border:1px solid #232f42;border-radius:10px;padding:12px 16px;font-size:13px;color:#cbd5e1}
.titem b{color:#fff}
</style></head><body>
<div class="hdr">
  <img src="${iconDataUri}" alt="CiteGuard"/>
  <div>
    <h1>Start Free. Upgrade Once for Unlimited Audits.</h1>
    <div class="tag">Built for PhD students, faculty &amp; research labs — 100% browser-local with Creem License Key</div>
  </div>
  <div class="pill"><b>No Account Required</b> • Instant Activation</div>
</div>
<div class="win">
  <div class="tbar">
    <span class="dot" style="background:#ef4444"></span>
    <span class="dot" style="background:#f59e0b"></span>
    <span class="dot" style="background:#10b981"></span>
    <div class="urlbar mono">CiteGuard Pricing — Free Forever vs. Pro ($15 Lifetime / $29/yr)</div>
    <div class="tstat">✓ 7-Day Offline Grace</div>
  </div>
  <div class="wrap">
    <div class="plans">
      <div class="pcard">
        <div class="pname">CiteGuard Free <span class="badge b-blu">Forever Free</span></div>
        <div class="pprice">$0 <span>no login needed</span></div>
        <ul class="plist">
          <li><span class="ck2">✓</span>1-click single-paper BibTeX extraction</li>
          <li><span class="ck2">✓</span>Live DOI &amp; retraction check (up to 10/day)</li>
          <li><span class="ck2">✓</span>Google Scholar, arXiv, IEEE Xplore &amp; PubMed</li>
          <li><span class="ck2">✓</span>Auto acronym bracing &amp; clean BibTeX copy</li>
          <li><span class="ck2">✓</span>100% browser-local privacy (zero tracking)</li>
        </ul>
        <div class="cta-row"><div class="cta">Install Free in 1 Click</div></div>
      </div>
      <div class="pcard pro">
        <div class="pname">CiteGuard Pro <span class="badge b-ok">Most Popular</span></div>
        <div class="pprice">$15 <span>one-time lifetime • or $29/yr</span></div>
        <ul class="plist">
          <li><span class="ck2">✓</span><b>Unlimited</b> full-page &amp; batch .bib audits</li>
          <li><span class="ck2">✓</span>Full-page Scholar / Overleaf bibliography scan</li>
          <li><span class="ck2">✓</span>1-click batch arXiv → Published auto-upgrade</li>
          <li><span class="ck2">✓</span>Custom format export: <b>CSV, JSON, APA, IEEE, RIS</b></li>
          <li><span class="ck2">✓</span>Creem License Key with 7-day offline grace</li>
        </ul>
        <div class="cta-row">
          <div class="cta pri">Unlock Pro — $15 Lifetime</div>
          <div class="cta">Annual — $29/yr</div>
        </div>
      </div>
    </div>
    <div class="trust">
      <div class="titem"><b>Zero Backend Servers:</b> Queries go directly from your browser to public Crossref &amp; OpenAlex APIs.</div>
      <div class="titem"><b>Zero Telemetry:</b> Your unpublished manuscripts &amp; .bib files never touch third-party storage.</div>
      <div class="titem"><b>Cross-Browser MV3:</b> Works identically on Chrome, Firefox &amp; Microsoft Edge.</div>
    </div>
  </div>
</div>
<div class="ftr">
  <span><span class="ck">✓</span>Instant Creem License Activation</span>
  <span><span class="ck">✓</span>No Subscription Lock-In</span>
  <span class="r">github.com/hakuitachi/citeguard</span>
</div>
</body></html>`;

const slides = [
  { name: "01-hero", html: slide1 },
  { name: "02-retraction-audit", html: slide2 },
  { name: "03-arxiv-upgrade", html: slide3 },
  { name: "04-free-vs-pro", html: slide4 },
];

for (const s of slides) {
  const htmlPath = path.join(HTML_DIR, `${s.name}.html`);
  const pngPath = path.join(ASSETS, `${s.name}.png`);
  fs.writeFileSync(htmlPath, s.html, "utf8");
  execFileSync("/usr/bin/google-chrome", [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
    "--window-size=1280,800",
    "--force-device-scale-factor=1",
    `--screenshot=${pngPath}`,
    `file://${htmlPath}`,
  ], { stdio: "pipe" });
  console.log(`Rendered ${pngPath} (${fs.statSync(pngPath).size} bytes)`);
}


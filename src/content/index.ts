import { AuditResult } from "../core/auditor";
import { serializeBibTeX } from "../core/bibtexParser";
import { extractEntriesFromDocument } from "../core/pageExtractor";

const HOST_ID = "citeguard-shadow-host";

function statusColor(status: AuditResult["status"]): { bg: string; border: string; text: string; label: string } {
  switch (status) {
    case "verified":
      return { bg: "rgba(16, 185, 129, 0.16)", border: "#10b981", text: "#6ee7b7", label: "Verified" };
    case "retracted":
      return { bg: "rgba(239, 68, 68, 0.18)", border: "#ef4444", text: "#fca5a5", label: "RETRACTED" };
    case "hallucinated":
      return { bg: "rgba(239, 68, 68, 0.18)", border: "#f87171", text: "#fca5a5", label: "Invalid DOI" };
    case "mismatch":
      return { bg: "rgba(249, 115, 22, 0.18)", border: "#f97316", text: "#fdba74", label: "DOI Mismatch" };
    case "preprint_upgradable":
      return { bg: "rgba(245, 158, 11, 0.18)", border: "#f59e0b", text: "#fde68a", label: "Published Version Found" };
    default:
      return { bg: "rgba(148, 163, 184, 0.16)", border: "#64748b", text: "#cbd5e1", label: "Hygiene Check" };
  }
}

function mountFloatingBadge() {
  if (document.getElementById(HOST_ID)) return;
  const extracted = extractEntriesFromDocument(document, window.location.href);
  if (extracted.entries.length === 0) return;

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.cssText = "position:fixed;bottom:20px;right:20px;z-index:2147483647;font-family:Inter,system-ui,-apple-system,sans-serif;";
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    .cg-pill {
      display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:999px;
      background:#0f172a;color:#f8fafc;border:1px solid #334155;cursor:pointer;
      box-shadow:0 12px 32px rgba(0,0,0,0.38);font-size:13px;font-weight:600;
      transition:transform .15s ease,border-color .15s ease;
    }
    .cg-pill:hover { transform:translateY(-1px); border-color:#34d399; }
    .cg-dot { width:8px;height:8px;border-radius:50%;background:#34d399; }
    .cg-card {
      width:360px;background:#0b1120;color:#e2e8f0;border:1px solid #1e293b;
      border-radius:14px;padding:14px;box-shadow:0 20px 48px rgba(0,0,0,0.55);
      margin-bottom:10px;display:none;
    }
    .cg-card.open { display:block; }
    .cg-hdr { display:flex;align-items:center;justify-content:space-between;margin-bottom:10px; }
    .cg-title { font-size:13px;font-weight:700;color:#fff; }
    .cg-close { background:none;border:none;color:#94a3b8;cursor:pointer;font-size:16px; }
    .cg-badge { display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;border:1px solid; }
    .cg-meta { font-size:12px;color:#cbd5e1;margin:8px 0;line-height:1.45; }
    .cg-actions { display:flex;gap:8px;margin-top:10px;flex-wrap:wrap; }
    .cg-btn {
      flex:1;padding:7px 10px;border-radius:8px;border:1px solid #334155;
      background:#1e293b;color:#f1f5f9;font-size:12px;font-weight:600;cursor:pointer;
    }
    .cg-btn.pri { background:#059669;border-color:#10b981;color:#fff; }
    .cg-btn:hover { opacity:0.92; }
  `;
  shadow.appendChild(style);

  const card = document.createElement("div");
  card.className = "cg-card";
  shadow.appendChild(card);

  const pill = document.createElement("button");
  pill.className = "cg-pill";
  pill.innerHTML = `<span class="cg-dot"></span><span>CiteGuard • ${extracted.entries.length === 1 ? "Audit Paper" : `${extracted.entries.length} Papers`}</span>`;
  shadow.appendChild(pill);

  let loaded = false;

  const renderResult = (res: AuditResult) => {
    const tone = statusColor(res.status);
    const activeEntry = res.upgradedEntry || res.fixedEntry;
    const issueHtml = res.issues.slice(0, 2).map((i) => `<div style="margin-top:6px;font-size:11.5px;color:#cbd5e1;">• <b>${i.title}:</b> ${i.detail}</div>`).join("");

    card.innerHTML = `
      <div class="cg-hdr">
        <span class="cg-title">CiteGuard Audit</span>
        <button class="cg-close" aria-label="Close">×</button>
      </div>
      <span class="cg-badge" style="background:${tone.bg};border-color:${tone.border};color:${tone.text};">${tone.label}</span>
      <div class="cg-meta"><b>${(activeEntry.fields.title || "").replace(/[{}]/g, "")}</b></div>
      ${issueHtml}
      <div class="cg-actions">
        <button class="cg-btn pri" id="cg-copy">${res.upgradedEntry ? "Copy Upgraded BibTeX" : "Copy Clean BibTeX"}</button>
      </div>
    `;

    card.querySelector(".cg-close")?.addEventListener("click", () => card.classList.remove("open"));
    card.querySelector("#cg-copy")?.addEventListener("click", async () => {
      await navigator.clipboard.writeText(serializeBibTeX(activeEntry));
      const btn = card.querySelector("#cg-copy");
      if (btn) btn.textContent = "Copied!";
    });
  };

  pill.addEventListener("click", () => {
    card.classList.toggle("open");
    if (loaded) return;
    loaded = true;
    card.innerHTML = `<div class="cg-hdr"><span class="cg-title">CiteGuard Audit</span><button class="cg-close">×</button></div><div class="cg-meta">Checking Crossref & OpenAlex…</div>`;
    card.querySelector(".cg-close")?.addEventListener("click", () => card.classList.remove("open"));

    chrome.runtime.sendMessage(
      { type: "AUDIT_ENTRIES", entries: [extracted.entries[0]] },
      (resp) => {
        if (resp?.ok && Array.isArray(resp.results) && resp.results[0]) {
          renderResult(resp.results[0]);
        } else {
          card.innerHTML = `<div class="cg-hdr"><span class="cg-title">CiteGuard</span><button class="cg-close">×</button></div><div class="cg-meta">${resp?.error || "Open the CiteGuard popup to inspect this page."}</div>`;
          card.querySelector(".cg-close")?.addEventListener("click", () => card.classList.remove("open"));
        }
      }
    );
  });

  document.documentElement.appendChild(host);
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "EXTRACT_PAGE_ENTRIES") {
    const data = extractEntriesFromDocument(document, window.location.href);
    sendResponse({ ok: true, data });
    return true;
  }
  return false;
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountFloatingBadge);
} else {
  mountFloatingBadge();
}

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Globe,
  History,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { CREEM_PLANS } from "../config/creem";
import { AuditResult } from "../core/auditor";
import { BibTeXEntry, parseBibTeX, serializeBibTeX } from "../core/bibtexParser";
import { ExportFormat, exportAuditResults } from "../core/exporter";
import { ExtractedPageData } from "../core/pageExtractor";
import { LicenseStatusReport, QuotaCheckResult } from "../license/licenseManager";

type TabId = "page" | "audit" | "history" | "pro";

const SAMPLE_BIBTEX = `@article{vaswani2017attention,
  author  = {Vaswani, Ashish and Shazeer, Noam and Parmar, Niki},
  title   = {Attention Is All You Need for NLP and LLM Scaling},
  journal = {Advances in Neural Information Processing Systems},
  year    = {2017},
  doi     = {10.48550/arXiv.1706.03762}
}`;

function statusLabel(status: AuditResult["status"]): string {
  switch (status) {
    case "verified": return "Verified";
    case "retracted": return "RETRACTED";
    case "hallucinated": return "Invalid DOI";
    case "mismatch": return "DOI Mismatch";
    case "preprint_upgradable": return "Published Version";
    case "hygiene_warning": return "Hygiene Check";
    default: return "Unverified";
  }
}

function sendBg<T>(msg: unknown): Promise<T> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (resp: T) => resolve(resp));
  });
}

function downloadFile(content: string, mimeType: string, filename: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const App: React.FC = () => {
  const [tab, setTab] = useState<TabId>("page");
  const [license, setLicense] = useState<LicenseStatusReport | null>(null);
  const [quota, setQuota] = useState<QuotaCheckResult | null>(null);
  const [pageData, setPageData] = useState<ExtractedPageData | null>(null);
  const [bibInput, setBibInput] = useState("");
  const [results, setResults] = useState<AuditResult[]>([]);
  const [history, setHistory] = useState<AuditResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [licenseKeyInput, setLicenseKeyInput] = useState("");
  const [licenseMsg, setLicenseMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const isPro = Boolean(license?.isPro);

  const refreshState = async () => {
    const [licResp, quotaResp, histResp] = await Promise.all([
      sendBg<{ ok: boolean; status?: LicenseStatusReport }>({ type: "GET_LICENSE_STATUS" }),
      sendBg<{ ok: boolean; quota?: QuotaCheckResult }>({ type: "GET_QUOTA" }),
      sendBg<{ ok: boolean; history?: AuditResult[] }>({ type: "GET_HISTORY" }),
    ]);
    if (licResp?.ok && licResp.status) setLicense(licResp.status);
    if (quotaResp?.ok && quotaResp.quota) setQuota(quotaResp.quota);
    if (histResp?.ok && histResp.history) setHistory(histResp.history);
  };

  const detectActiveTab = async () => {
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) return;
      chrome.tabs.sendMessage(activeTab.id, { type: "EXTRACT_PAGE_ENTRIES" }, (resp) => {
        if (chrome.runtime.lastError) return;
        if (resp?.ok && resp.data) setPageData(resp.data as ExtractedPageData);
      });
    } catch {
      // Non-supported tab
    }
  };

  useEffect(() => {
    refreshState();
    detectActiveTab();
  }, []);

  const runAudit = async (entries: BibTeXEntry[]) => {
    if (entries.length === 0) {
      setErrorMsg("No valid BibTeX entries found.");
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    const resp = await sendBg<{
      ok: boolean;
      results?: AuditResult[];
      quota?: QuotaCheckResult;
      error?: string;
      requiresPro?: boolean;
    }>({ type: "AUDIT_ENTRIES", entries });
    setLoading(false);

    if (resp?.ok && resp.results) {
      setResults(resp.results);
      if (resp.quota) setQuota(resp.quota);
      refreshState();
    } else {
      setErrorMsg(resp?.error || "Audit failed.");
      if (resp?.requiresPro) setTab("pro");
    }
  };

  const handleAuditBibInput = () => {
    const parsed = parseBibTeX(bibInput);
    if (parsed.entries.length === 0) {
      setErrorMsg("Paste at least one @article / @inproceedings / @misc BibTeX entry.");
      return;
    }
    runAudit(parsed.entries);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setBibInput(String(reader.result || ""));
    reader.readAsText(file);
  };

  const handleCopy = async (entry: BibTeXEntry, id: string) => {
    await navigator.clipboard.writeText(serializeBibTeX(entry));
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleExport = (fmt: ExportFormat) => {
    if (!isPro && fmt !== "bibtex") {
      setErrorMsg("Custom format export (CSV, JSON, APA, IEEE, RIS) requires CiteGuard Pro.");
      setTab("pro");
      return;
    }
    const { content, mimeType, filename } = exportAuditResults(results, fmt, { useUpgraded: true });
    downloadFile(content, mimeType, filename);
  };

  const handleActivate = async () => {
    if (!licenseKeyInput.trim()) return;
    setLoading(true);
    setLicenseMsg(null);
    const resp = await sendBg<{ ok: boolean; status?: LicenseStatusReport }>({
      type: "ACTIVATE_LICENSE",
      key: licenseKeyInput.trim(),
    });
    setLoading(false);
    if (resp?.ok && resp.status) {
      setLicense(resp.status);
      setLicenseMsg({ ok: resp.status.isPro, text: resp.status.message });
      if (resp.status.isPro) {
        setLicenseKeyInput("");
        refreshState();
      }
    }
  };

  const handleDeactivate = async () => {
    setLoading(true);
    const resp = await sendBg<{ ok: boolean; status?: LicenseStatusReport }>({ type: "DEACTIVATE_LICENSE" });
    setLoading(false);
    if (resp?.ok && resp.status) {
      setLicense(resp.status);
      setLicenseMsg({ ok: true, text: resp.status.message });
      refreshState();
    }
  };

  const counts = {
    verified: results.filter((r) => r.status === "verified" || r.status === "hygiene_warning").length,
    retracted: results.filter((r) => r.status === "retracted").length,
    invalid: results.filter((r) => r.status === "hallucinated" || r.status === "mismatch").length,
    upgradable: results.filter((r) => r.status === "preprint_upgradable").length,
  };

  const renderResultCard = (r: AuditResult, idx: number) => {
    const active = r.upgradedEntry || r.fixedEntry;
    const copyId = `${r.fixedEntry.key}-${idx}`;
    return (
      <div key={copyId} className="card">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
          <span className="mono" style={{ fontSize: 11.5, color: "#93c5fd" }}>@{active.type}{"{"}{active.key}{"}"}</span>
          <span className={`badge badge-${r.status}`}>{statusLabel(r.status)}</span>
        </div>
        <div className="card-title">{(active.fields.title || "Untitled").replace(/[{}]/g, "")}</div>
        <div className="muted" style={{ marginBottom: 6 }}>
          {(active.fields.author || "Unknown author").replace(/[{}]/g, "").slice(0, 90)}
          {active.fields.year ? ` • ${active.fields.year}` : ""}
        </div>
        {r.issues.map((iss, i) => (
          <div key={i} className={`issue-item ${iss.severity}`}>
            <b>{iss.title}:</b> {iss.detail}
          </div>
        ))}
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn btn-sm btn-pri" onClick={() => handleCopy(active, copyId)}>
            <Copy size={12} />
            {copiedKey === copyId ? "Copied!" : r.upgradedEntry ? "Copy Upgraded BibTeX" : "Copy Clean BibTeX"}
          </button>
          {r.upgradedEntry && (
            <button className="btn btn-sm" onClick={() => handleCopy(r.fixedEntry, `orig-${copyId}`)}>
              Original Preprint
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="app">
      <header className="hdr">
        <div className="brand">
          <div style={{ width: 28, height: 28, borderRadius: 8, background: "linear-gradient(135deg,#059669,#10b981)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <ShieldCheck size={17} color="#fff" />
          </div>
          <div>
            <div className="brand-name">CiteGuard</div>
            <div className="brand-sub">BibTeX Auditor &amp; Retraction Checker</div>
          </div>
        </div>
        <span className={`tier-pill ${isPro ? "pro" : ""}`}>
          {isPro ? (
            <>
              <Sparkles size={11} /> PRO
            </>
          ) : (
            `FREE • ${quota?.remaining ?? 10}/${quota?.dailyLimit ?? 10} left`
          )}
        </span>
      </header>

      <nav className="tabs">
        <button className={`tab-btn ${tab === "page" ? "active" : ""}`} onClick={() => setTab("page")}>
          <Globe size={13} /> Page
        </button>
        <button className={`tab-btn ${tab === "audit" ? "active" : ""}`} onClick={() => setTab("audit")}>
          <FileText size={13} /> Audit .bib
        </button>
        <button className={`tab-btn ${tab === "history" ? "active" : ""}`} onClick={() => setTab("history")}>
          <History size={13} /> History
        </button>
        <button className={`tab-btn ${tab === "pro" ? "active" : ""}`} onClick={() => setTab("pro")}>
          <KeyRound size={13} /> Pro
        </button>
      </nav>

      <main className="main">
        {errorMsg && <div className="alert alert-err">{errorMsg}</div>}

        {tab === "page" && (
          <>
            <div className="card">
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
                <div className="card-title" style={{ marginBottom: 0 }}>Active Scholarly Page</div>
                <button className="btn btn-sm" onClick={detectActiveTab}>
                  <RefreshCw size={11} /> Rescan
                </button>
              </div>
              {pageData && pageData.entries.length > 0 ? (
                <>
                  <div className="muted" style={{ marginBottom: 8 }}>
                    Detected <b>{pageData.entries.length}</b> paper{pageData.entries.length > 1 ? "s" : ""} on{" "}
                    <span className="mono">{pageData.site.replace("_", " ")}</span>.
                  </div>
                  <div className="row">
                    <button
                      className="btn btn-pri"
                      disabled={loading}
                      onClick={() => runAudit([pageData.entries[0]])}
                    >
                      <ShieldCheck size={13} />
                      {loading ? "Auditing…" : "Audit Primary Paper"}
                    </button>
                    {pageData.entries.length > 1 && (
                      <button
                        className="btn"
                        disabled={loading}
                        onClick={() => runAudit(pageData.entries)}
                      >
                        <Sparkles size={13} />
                        Batch Audit All ({pageData.entries.length}) {!isPro ? "• Pro" : ""}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="muted">
                  Open a paper on <b>Google Scholar</b>, <b>arXiv</b>, <b>IEEE Xplore</b>, <b>PubMed</b>, or{" "}
                  <b>Overleaf</b> for 1-click BibTeX extraction &amp; retraction auditing—or switch to{" "}
                  <b>Audit .bib</b> to paste citations directly.
                </div>
              )}
            </div>
            {results.map(renderResultCard)}
          </>
        )}

        {tab === "audit" && (
          <>
            <div className="card">
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
                <div className="card-title" style={{ marginBottom: 0 }}>Paste or Upload .bib Bibliography</div>
                <div className="row">
                  <button className="btn btn-sm" onClick={() => setBibInput(SAMPLE_BIBTEX)}>Sample</button>
                  <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                    <Upload size={11} /> .bib
                    <input type="file" accept=".bib,.txt" style={{ display: "none" }} onChange={handleFileUpload} />
                  </label>
                </div>
              </div>
              <textarea
                className="textarea mono"
                placeholder="@article{key2025, author={...}, title={...}, doi={10.1109/...}}"
                value={bibInput}
                onChange={(e) => setBibInput(e.target.value)}
              />
              <div className="row" style={{ marginTop: 8, justifyContent: "space-between" }}>
                <span className="muted">Live Crossref + OpenAlex check</span>
                <button className="btn btn-pri" disabled={loading || !bibInput.trim()} onClick={handleAuditBibInput}>
                  <ShieldAlert size={13} />
                  {loading ? "Auditing…" : "Run Live Audit"}
                </button>
              </div>
            </div>

            {results.length > 0 && (
              <>
                <div className="kpi-grid">
                  <div className="kpi">
                    <div className="kpi-val" style={{ color: "var(--emerald)" }}>{counts.verified}</div>
                    <div className="kpi-lbl">Verified</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-val" style={{ color: "var(--crimson)" }}>{counts.retracted}</div>
                    <div className="kpi-lbl">Retracted</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-val" style={{ color: "var(--amber)" }}>{counts.invalid}</div>
                    <div className="kpi-lbl">Mismatch/404</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-val" style={{ color: "var(--blue)" }}>{counts.upgradable}</div>
                    <div className="kpi-lbl">Upgradable</div>
                  </div>
                </div>

                <div className="card">
                  <div className="row-wrap" style={{ justifyContent: "space-between" }}>
                    <span className="muted" style={{ fontWeight: 600 }}>Export Cleaned / Report:</span>
                    <div className="row-wrap">
                      {(["bibtex", "csv", "json", "apa", "ieee", "ris"] as ExportFormat[]).map((fmt) => (
                        <button key={fmt} className="btn btn-sm" onClick={() => handleExport(fmt)}>
                          <Download size={11} /> {fmt.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {results.map(renderResultCard)}
              </>
            )}
          </>
        )}

        {tab === "history" && (
          <>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="muted">Stored 100% locally in your browser ({history.length} recent)</span>
              {history.length > 0 && (
                <button
                  className="btn btn-sm"
                  onClick={async () => {
                    await sendBg({ type: "CLEAR_HISTORY" });
                    setHistory([]);
                  }}
                >
                  Clear
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <div className="card muted">No local audits yet. Run your first audit on any paper or .bib file.</div>
            ) : (
              history.slice(0, 15).map(renderResultCard)
            )}
          </>
        )}

        {tab === "pro" && (
          <>
            <div className="plan-grid">
              <div className="plan-card">
                <div className="card-title">Free Tier</div>
                <div className="plan-price">$0</div>
                <div className="muted">
                  • Single-paper BibTeX extraction<br />
                  • Live DOI &amp; retraction check (10/day)<br />
                  • Clean BibTeX copy
                </div>
              </div>
              <div className="plan-card highlight">
                <div className="card-title" style={{ color: "var(--emerald)" }}>CiteGuard Pro</div>
                <div className="plan-price">$15 <span style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)" }}>lifetime</span></div>
                <div className="muted">
                  • Unlimited full-page &amp; batch .bib audits<br />
                  • 1-click arXiv → Published upgrade<br />
                  • Export CSV / JSON / APA / IEEE / RIS<br />
                  • Or <b>$29/yr</b> annual plan
                </div>
                <div className="row" style={{ marginTop: 4 }}>
                  <a className="btn btn-sm btn-pri" style={{ textDecoration: "none", flex: 1 }} href={CREEM_PLANS.lifetime.checkoutUrl} target="_blank" rel="noreferrer">
                    $15 Lifetime
                  </a>
                  <a className="btn btn-sm" style={{ textDecoration: "none", flex: 1 }} href={CREEM_PLANS.annual.checkoutUrl} target="_blank" rel="noreferrer">
                    $29/yr
                  </a>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-title">Creem License Key Activation</div>
              <div className="muted" style={{ marginBottom: 8 }}>
                {license?.isPro
                  ? `Active key: ${license.maskedKey || "Verified"} (${license.source})`
                  : "Enter your Creem license key to unlock Pro locally (7-day offline grace included)."}
              </div>
              {licenseMsg && (
                <div className={`alert ${licenseMsg.ok ? "alert-ok" : "alert-err"}`} style={{ marginBottom: 8 }}>
                  {licenseMsg.text}
                </div>
              )}
              {license?.isPro ? (
                <button className="btn" disabled={loading} onClick={handleDeactivate}>
                  Deactivate License on This Browser
                </button>
              ) : (
                <div className="row">
                  <input
                    className="input mono"
                    placeholder="CREEM-XXXX-XXXX-XXXX"
                    value={licenseKeyInput}
                    onChange={(e) => setLicenseKeyInput(e.target.value)}
                  />
                  <button className="btn btn-pri" disabled={loading || !licenseKeyInput.trim()} onClick={handleActivate}>
                    Activate
                  </button>
                </div>
              )}
            </div>

            <div className="card row" style={{ gap: 10 }}>
              <CheckCircle2 size={18} color="#34d399" style={{ flexShrink: 0 }} />
              <div className="muted">
                <b>100% Browser-Local Privacy:</b> Zero backend servers, zero telemetry. Citations are checked directly against public Crossref &amp; OpenAlex APIs.
              </div>
            </div>
          </>
        )}
      </main>

      <footer className="ftr">
        <span>100% Local • Crossref + OpenAlex</span>
        <span>v1.0.0</span>
      </footer>
    </div>
  );
};

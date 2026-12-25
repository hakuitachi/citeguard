import { AuditResult, auditBatch } from "../core/auditor";
import { BibTeXEntry } from "../core/bibtexParser";
import {
  ChromeStorageAdapter,
  LicenseManager,
  LicenseStatusReport,
  QuotaCheckResult,
} from "../license/licenseManager";

const HISTORY_KEY = "citeguard.auditHistory";
const MAX_HISTORY = 50;

const storage = new ChromeStorageAdapter();
const licenseManager = new LicenseManager({ storage });

export type BackgroundRequest =
  | { type: "AUDIT_ENTRIES"; entries: BibTeXEntry[] }
  | { type: "GET_LICENSE_STATUS"; force?: boolean }
  | { type: "ACTIVATE_LICENSE"; key: string }
  | { type: "DEACTIVATE_LICENSE" }
  | { type: "GET_QUOTA" }
  | { type: "GET_HISTORY" }
  | { type: "CLEAR_HISTORY" };

export type BackgroundResponse =
  | { ok: true; results: AuditResult[]; quota: QuotaCheckResult }
  | { ok: true; status: LicenseStatusReport }
  | { ok: true; quota: QuotaCheckResult }
  | { ok: true; history: AuditResult[] }
  | { ok: false; error: string; requiresPro?: boolean; quota?: QuotaCheckResult };

async function appendHistory(results: AuditResult[]): Promise<void> {
  const existing = (await storage.get<AuditResult[]>(HISTORY_KEY)) || [];
  const merged = [...results, ...existing].slice(0, MAX_HISTORY);
  await storage.set(HISTORY_KEY, merged);
}

async function handleMessage(msg: BackgroundRequest): Promise<BackgroundResponse> {
  switch (msg.type) {
    case "GET_LICENSE_STATUS": {
      const status = await licenseManager.getStatus(Boolean(msg.force));
      return { ok: true, status };
    }
    case "ACTIVATE_LICENSE": {
      const status = await licenseManager.activate(msg.key);
      return { ok: true, status };
    }
    case "DEACTIVATE_LICENSE": {
      const status = await licenseManager.deactivate();
      return { ok: true, status };
    }
    case "GET_QUOTA": {
      const quota = await licenseManager.checkAuditQuota(1);
      return { ok: true, quota };
    }
    case "GET_HISTORY": {
      const history = (await storage.get<AuditResult[]>(HISTORY_KEY)) || [];
      return { ok: true, history };
    }
    case "CLEAR_HISTORY": {
      await storage.set(HISTORY_KEY, []);
      return { ok: true, history: [] };
    }
    case "AUDIT_ENTRIES": {
      if (!Array.isArray(msg.entries) || msg.entries.length === 0) {
        return { ok: false, error: "No BibTeX entries provided." };
      }

      const quota = await licenseManager.checkAuditQuota(msg.entries.length);
      if (!quota.allowed) {
        return {
          ok: false,
          error: quota.reason || "Upgrade to CiteGuard Pro to run batch audits.",
          requiresPro: true,
          quota,
        };
      }

      const results = await auditBatch(msg.entries, { concurrency: 4 });
      if (!quota.isPro) {
        await licenseManager.recordAudits(msg.entries.length);
      }
      await appendHistory(results);
      const updatedQuota = await licenseManager.checkAuditQuota(1);
      return { ok: true, results, quota: updatedQuota };
    }
  }
}

chrome.runtime.onMessage.addListener((message: BackgroundRequest, _sender, sendResponse) => {
  handleMessage(message)
    .then(sendResponse)
    .catch((err: unknown) => {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : "Unexpected CiteGuard error.",
      });
    });
  return true;
});

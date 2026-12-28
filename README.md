# CiteGuard — BibTeX One-Click Auditor & Retraction Checker

[![Free Web Auditor](https://img.shields.io/badge/Try%20Online-Free%20BibTeX%20Auditor-0f766e?style=flat-square)](https://citeflow-web-hub.vercel.app/tools/bibtex-retraction-auditor)
[![arXiv Upgrader](https://img.shields.io/badge/Try%20Online-Batch%20arXiv%20Upgrader-1d4ed8?style=flat-square)](https://citeflow-web-hub.vercel.app/tools/arxiv-bibtex-upgrader)
[![License: MIT](https://img.shields.io/badge/License-MIT-slate?style=flat-square)](LICENSE)

![CiteGuard Live Retraction & DOI Audit Demo](assets/demo.gif)

**CiteGuard** is a 100% browser-local Manifest V3 browser extension for **Chrome**, **Firefox**, and **Microsoft Edge** that audits BibTeX citations in one click against live **Crossref** and **OpenAlex** scholarly registries.

> **Try it instantly in your browser (no install, no login):** [BibTeX & DOI Retraction Auditor](https://citeflow-web-hub.vercel.app/tools/bibtex-retraction-auditor) · [Batch arXiv → Published BibTeX Upgrader](https://citeflow-web-hub.vercel.app/tools/arxiv-bibtex-upgrader) · [All CiteFlow Tools](https://citeflow-web-hub.vercel.app)

## Key Features
- **One-Click Extraction & Hygiene**: Extract and normalize BibTeX directly on Google Scholar, arXiv, IEEE Xplore, PubMed, and Overleaf. Automatically protects acronyms (`{LLM}`, `{IEEE}`, `{GPU}`, `{3D}`), normalizes author lists, disambiguates duplicate keys, and flags missing required fields.
- **Live Retraction Checker**: Flags retracted or withdrawn papers using Crossref `update-to`/`updated-by` notices and OpenAlex `is_retracted`.
- **AI-Hallucinated DOI & Mismatch Catcher**: Detects 404 non-existent DOIs and DOIs whose title, year, or author do not match the BibTeX entry.
- **1-Click arXiv → Published Upgrade**: Automatically finds peer-reviewed journal/conference publications for `arXiv` preprints and upgrades your BibTeX in one click.
- **100% Browser-Local Privacy**: Zero backend servers, zero telemetry, zero bundled API keys.

![CiteGuard Hero](store-assets/01-hero.png)

## Free vs. Pro
| Feature | Free ($0) | CiteGuard Pro ($15 Lifetime / $29/yr) |
| --- | :---: | :---: |
| Single-paper BibTeX extraction & copy | ✓ | ✓ |
| Live DOI & retraction audit | Up to 10/day | **Unlimited** |
| Full-page Scholar / Overleaf & batch `.bib` audit | — | ✓ |
| 1-click batch arXiv → Published upgrade | — | ✓ |
| Custom format export (CSV, JSON, APA, IEEE, RIS) | — | ✓ |
| Creem License Key (7-day offline grace) | — | ✓ |

Buy CiteGuard Pro: [Lifetime $15](https://www.creem.io/payment/prod_iJaDsaIoPeL5HyQDk4lAn) · [Annual $29/yr](https://www.creem.io/payment/prod_7RXT66QqYScRTTo9SjhvPE)

## Install from Release
Download the latest prebuilt extension archive from [GitHub Releases](https://github.com/hakuitachi/citeguard/releases):
- **Chrome / Edge**: [citeguard-v1.0.4-chrome.zip](https://github.com/hakuitachi/citeguard/releases/download/v1.0.4/citeguard-v1.0.4-chrome.zip) → unzip and load via `chrome://extensions` (Developer Mode → Load unpacked).
- **Firefox**: [citeguard-v1.0.4-firefox.zip](https://github.com/hakuitachi/citeguard/releases/download/v1.0.4/citeguard-v1.0.4-firefox.zip) → load via `about:debugging#/runtime/this-firefox`.

## Activate CiteGuard Pro

These steps match the published **v1.0.4** popup.

1. Buy CiteGuard Pro with the [Lifetime $15](https://www.creem.io/payment/prod_iJaDsaIoPeL5HyQDk4lAn) or [Annual $29/yr](https://www.creem.io/payment/prod_7RXT66QqYScRTTo9SjhvPE) link above.
2. Copy the Creem license key. [Creem's license-key documentation](https://docs.creem.io/features/addons/licenses) says the key is included in the email receipt and can be copied later from the [Creem customer portal](https://docs.creem.io/features/customer-portal). The order confirmation page shows the key only when checkout does not redirect to a success URL, so use the receipt or the portal if you do not see it there.
3. Open the CiteGuard popup from the toolbar icon, or open the side panel, and select the **Pro** tab.
4. Under **Creem License Key Activation**, paste the key into the field with the placeholder `CREEM-XXXX-XXXX-XXXX`, then click **Activate**.
5. On success, the page shows `CiteGuard Pro activated (… devices).` and the header pill changes to **PRO**. To remove the license from this browser later, click **Deactivate License on This Browser**.

### If activation fails

- **Older versions.** Before v1.0.4, activation could fail before any request reached Creem with `Failed to execute 'fetch' on 'WorkerGlobalScope': Illegal invocation`. Update to v1.0.4 first (see below), then activate again.
- **`Activation failed: License key or instance not found (404).`** Creem did not find that key. Copy the whole key again, without extra spaces or missing characters.
- **`Activation rejected: …`** Creem returned the key, but it is not valid for CiteGuard Pro. This includes a key issued for a different product, and a license whose status is not active.
- **`Creem did not return an instance ID for this activation.`** Try **Activate** again.
- A connection problem is shown as `Activation failed: …` followed by the network error. Check the connection and try again.

## Update an older manual install

CiteGuard is installed by loading an unpacked folder, so it does not update itself. Versions before v1.0.4 cannot activate a Pro license.

### Chrome and Edge

1. Find the folder you originally loaded with **Load unpacked**. Its path is shown on the CiteGuard card at `chrome://extensions` or `edge://extensions`.
2. Download [citeguard-v1.0.4-chrome.zip](https://github.com/hakuitachi/citeguard/releases/download/v1.0.4/citeguard-v1.0.4-chrome.zip) and unzip it.
3. Replace the contents of that original folder with the contents of the new unzipped folder. Keep using the same folder, and do not click **Remove**.
4. On the extensions page, click the reload icon on the CiteGuard card.
5. Open the popup and check that the footer shows `v1.0.4`.

Keeping the same folder and reloading keeps the extension ID, so data in `chrome.storage.local` stays: audit history, the daily free-audit count, and a stored Pro license if one was saved. Removing the extension, or loading the new files from a different folder, uses a different extension ID, and the earlier local data is not available there. If that happens, paste the license key again on the **Pro** tab.

### Firefox

The Firefox package is loaded as a temporary add-on from `about:debugging#/runtime/this-firefox`, and Firefox removes temporary add-ons when it restarts.

1. Download [citeguard-v1.0.4-firefox.zip](https://github.com/hakuitachi/citeguard/releases/download/v1.0.4/citeguard-v1.0.4-firefox.zip) and unzip it.
2. If the current temporary add-on was loaded from an unzipped folder, replace the files in that same folder with the new version, then click **Reload** on the CiteGuard card. Do not click **Remove** first.
3. If Firefox was restarted, or the add-on was loaded from the zip file itself, click **Load Temporary Add-on** and select `manifest.json` inside the new unzipped folder.
4. Open the popup and check that the footer shows `v1.0.4`.

Mozilla documents that local storage for a temporary installation can persist even if the extension is removed and the browser is restarted. After the update, open the **Pro** tab and check whether Pro is still active. If it is not, paste the license key and click **Activate**.

## Development & Build
```bash
npm install
npm run typecheck
npm test
npm run build
npm run package:zips
```

## License
MIT License — see [LICENSE](LICENSE).

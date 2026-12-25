/**
 * CiteGuard Pro — Creem License Key configuration.
 *
 * Zero Creem API keys are ever bundled in the extension.
 * All license checks use Creem's public client endpoints:
 *   POST https://api.creem.io/v1/client/licenses/activate
 *   POST https://api.creem.io/v1/client/licenses/validate
 *   POST https://api.creem.io/v1/client/licenses/deactivate
 */

export interface CreemPlanConfig {
  id: "lifetime" | "annual";
  label: string;
  priceDisplay: string;
  billingNote: string;
  productId: string;
  checkoutUrl: string;
}

export const CREEM_API_BASE_URL = "https://api.creem.io";

export const CREEM_PLANS: Record<"lifetime" | "annual", CreemPlanConfig> = {
  lifetime: {
    id: "lifetime",
    label: "CiteGuard Pro — Lifetime",
    priceDisplay: "$15",
    billingNote: "One-time payment • Lifetime updates",
    productId: "prod_iJaDsaIoPeL5HyQDk4lAn",
    checkoutUrl: "https://www.creem.io/payment/prod_iJaDsaIoPeL5HyQDk4lAn",
  },
  annual: {
    id: "annual",
    label: "CiteGuard Pro — Annual",
    priceDisplay: "$29/yr",
    billingNote: "Billed yearly • Priority scholarly API rules",
    productId: "prod_7RXT66QqYScRTTo9SjhvPE",
    checkoutUrl: "https://www.creem.io/payment/prod_7RXT66QqYScRTTo9SjhvPE",
  },
};

export const ALLOWED_CREEM_PRODUCT_IDS: readonly string[] = [
  CREEM_PLANS.lifetime.productId,
  CREEM_PLANS.annual.productId,
];

export const FREE_DAILY_AUDIT_LIMIT = 10;

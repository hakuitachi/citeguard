import {
  ALLOWED_CREEM_PRODUCT_IDS,
  CREEM_API_BASE_URL,
  FREE_DAILY_AUDIT_LIMIT,
} from "../config/creem";
import { CreemLicenseClient, evaluateCreemPayload } from "./creemClient";

export const REVALIDATE_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const KEY_LICENSE = "citeguard.pro.licenseKey";
const KEY_INSTANCE_ID = "citeguard.pro.instanceId";
const KEY_CACHE = "citeguard.pro.licenseCache";
const KEY_DAILY_USAGE = "citeguard.free.dailyUsage";

export interface StorageLike {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
}

export class ChromeStorageAdapter implements StorageLike {
  async get<T = unknown>(key: string): Promise<T | undefined> {
    const res = await chrome.storage.local.get(key);
    return res[key] as T | undefined;
  }
  async set(key: string, value: unknown): Promise<void> {
    await chrome.storage.local.set({ [key]: value });
  }
  async remove(key: string): Promise<void> {
    await chrome.storage.local.remove(key);
  }
}

export class MemoryStorageAdapter implements StorageLike {
  private map = new Map<string, unknown>();
  async get<T = unknown>(key: string): Promise<T | undefined> {
    return this.map.get(key) as T | undefined;
  }
  async set(key: string, value: unknown): Promise<void> {
    this.map.set(key, value);
  }
  async remove(key: string): Promise<void> {
    this.map.delete(key);
  }
}

export interface CachedLicenseState {
  status: "active" | "inactive" | "invalid";
  lastValidatedAt: number;
  activation?: number;
  activationLimit?: number | null;
  productId?: string;
}

export interface DailyUsageState {
  date: string; // YYYY-MM-DD (UTC)
  count: number;
}

export interface LicenseConfig {
  allowedProductIds: readonly string[];
  apiBaseUrl: string;
  instanceName?: string;
  freeDailyLimit?: number;
}

export interface LicenseStatusReport {
  isPro: boolean;
  source: "live" | "cache_fresh" | "offline_grace" | "none" | "revoked";
  message: string;
  productId?: string;
  activation?: number;
  activationLimit?: number | null;
  lastValidatedAt?: number;
  maskedKey?: string;
}

export interface QuotaCheckResult {
  allowed: boolean;
  isPro: boolean;
  usedToday: number;
  dailyLimit: number | null;
  remaining: number | null;
  reason?: string;
}

function maskLicenseKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function utcDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export class LicenseManager {
  private readonly storage: StorageLike;
  private readonly config: LicenseConfig;
  private readonly fetchFn?: typeof fetch;
  private readonly nowFn: () => number;

  constructor(opts: {
    storage: StorageLike;
    config?: Partial<LicenseConfig>;
    fetchFn?: typeof fetch;
    nowFn?: () => number;
  }) {
    this.storage = opts.storage;
    this.config = {
      allowedProductIds: opts.config?.allowedProductIds ?? ALLOWED_CREEM_PRODUCT_IDS,
      apiBaseUrl: opts.config?.apiBaseUrl ?? CREEM_API_BASE_URL,
      instanceName: opts.config?.instanceName ?? "CiteGuard-Browser",
      freeDailyLimit: opts.config?.freeDailyLimit ?? FREE_DAILY_AUDIT_LIMIT,
    };
    this.fetchFn = opts.fetchFn;
    this.nowFn = opts.nowFn ?? (() => Date.now());
  }

  private getClient(): CreemLicenseClient {
    return new CreemLicenseClient({
      apiBaseUrl: this.config.apiBaseUrl,
      fetchFn: this.fetchFn,
    });
  }

  async activate(rawKey: string): Promise<LicenseStatusReport> {
    const key = rawKey.trim();
    if (!key) {
      return { isPro: false, source: "none", message: "License key cannot be empty." };
    }

    const client = this.getClient();
    const res = await client.activate(key, this.config.instanceName || "CiteGuard-Browser");

    if (!res.ok) {
      return {
        isPro: false,
        source: "none",
        message: `Activation failed: ${res.error}`,
      };
    }

    const evalRes = evaluateCreemPayload(res.data, this.config.allowedProductIds);
    if (!evalRes.valid) {
      return {
        isPro: false,
        source: "revoked",
        message: `Activation rejected: ${evalRes.reason}`,
      };
    }

    const instanceId = res.data.instance?.id;
    if (!instanceId) {
      return {
        isPro: false,
        source: "none",
        message: "Creem did not return an instance ID for this activation.",
      };
    }

    const now = this.nowFn();
    const cache: CachedLicenseState = {
      status: "active",
      lastValidatedAt: now,
      activation: res.data.activation,
      activationLimit: res.data.activation_limit ?? null,
      productId: res.data.product_id,
    };

    await this.storage.set(KEY_LICENSE, key);
    await this.storage.set(KEY_INSTANCE_ID, instanceId);
    await this.storage.set(KEY_CACHE, cache);

    return {
      isPro: true,
      source: "live",
      message: `CiteGuard Pro activated (${cache.activation ?? 1}/${cache.activationLimit ?? "∞"} devices).`,
      productId: cache.productId,
      activation: cache.activation,
      activationLimit: cache.activationLimit,
      lastValidatedAt: now,
      maskedKey: maskLicenseKey(key),
    };
  }

  async getStatus(forceRevalidate = false): Promise<LicenseStatusReport> {
    const [key, instanceId, cache] = await Promise.all([
      this.storage.get<string>(KEY_LICENSE),
      this.storage.get<string>(KEY_INSTANCE_ID),
      this.storage.get<CachedLicenseState>(KEY_CACHE),
    ]);

    if (!key || !instanceId) {
      return {
        isPro: false,
        source: "none",
        message: "Free tier active. Enter a Creem License Key to unlock CiteGuard Pro.",
      };
    }

    const now = this.nowFn();
    const maskedKey = maskLicenseKey(key);

    if (
      !forceRevalidate &&
      cache?.status === "active" &&
      cache.productId &&
      this.config.allowedProductIds.includes(cache.productId) &&
      now - cache.lastValidatedAt < REVALIDATE_INTERVAL_MS
    ) {
      return {
        isPro: true,
        source: "cache_fresh",
        message: "CiteGuard Pro active (verified within 24h).",
        productId: cache.productId,
        activation: cache.activation,
        activationLimit: cache.activationLimit,
        lastValidatedAt: cache.lastValidatedAt,
        maskedKey,
      };
    }

    const client = this.getClient();
    const res = await client.validate(key, instanceId);

    if (res.ok) {
      const evalRes = evaluateCreemPayload(res.data, this.config.allowedProductIds);
      if (evalRes.valid) {
        const updated: CachedLicenseState = {
          status: "active",
          lastValidatedAt: now,
          activation: res.data.activation,
          activationLimit: res.data.activation_limit ?? null,
          productId: res.data.product_id,
        };
        await this.storage.set(KEY_CACHE, updated);
        return {
          isPro: true,
          source: "live",
          message: `CiteGuard Pro verified (${updated.activation ?? 1}/${updated.activationLimit ?? "∞"} devices).`,
          productId: updated.productId,
          activation: updated.activation,
          activationLimit: updated.activationLimit,
          lastValidatedAt: now,
          maskedKey,
        };
      }

      await this.storage.set(KEY_CACHE, {
        status: "invalid",
        lastValidatedAt: now,
      } satisfies CachedLicenseState);
      return {
        isPro: false,
        source: "revoked",
        message: `Pro license is no longer valid: ${evalRes.reason}`,
        maskedKey,
      };
    }

    if (res.kind === "not_found") {
      await this.storage.set(KEY_CACHE, {
        status: "invalid",
        lastValidatedAt: now,
      } satisfies CachedLicenseState);
      return {
        isPro: false,
        source: "revoked",
        message: `Pro license invalid (404): ${res.error}`,
        maskedKey,
      };
    }

    // Transient network / 429 / 5xx -> honor 7-day offline grace period
    if (
      cache?.status === "active" &&
      cache.productId &&
      this.config.allowedProductIds.includes(cache.productId) &&
      now - cache.lastValidatedAt <= OFFLINE_GRACE_MS
    ) {
      return {
        isPro: true,
        source: "offline_grace",
        message: "CiteGuard Pro active (offline grace period; will re-verify when online).",
        productId: cache.productId,
        activation: cache.activation,
        activationLimit: cache.activationLimit,
        lastValidatedAt: cache.lastValidatedAt,
        maskedKey,
      };
    }

    return {
      isPro: false,
      source: "none",
      message: `Could not verify license: ${res.error}`,
      maskedKey,
    };
  }

  async deactivate(): Promise<LicenseStatusReport> {
    const [key, instanceId] = await Promise.all([
      this.storage.get<string>(KEY_LICENSE),
      this.storage.get<string>(KEY_INSTANCE_ID),
    ]);

    if (key && instanceId) {
      const client = this.getClient();
      await client.deactivate(key, instanceId).catch(() => undefined);
    }

    await Promise.all([
      this.storage.remove(KEY_LICENSE),
      this.storage.remove(KEY_INSTANCE_ID),
      this.storage.remove(KEY_CACHE),
    ]);

    return {
      isPro: false,
      source: "none",
      message: "License deactivated on this browser.",
    };
  }

  async getDailyUsage(): Promise<DailyUsageState> {
    const today = utcDateKey(this.nowFn());
    const stored = await this.storage.get<DailyUsageState>(KEY_DAILY_USAGE);
    if (!stored || stored.date !== today) {
      return { date: today, count: 0 };
    }
    return stored;
  }

  async checkAuditQuota(entriesRequested: number): Promise<QuotaCheckResult> {
    const status = await this.getStatus(false);
    const limit = this.config.freeDailyLimit ?? FREE_DAILY_AUDIT_LIMIT;

    if (status.isPro) {
      return {
        allowed: true,
        isPro: true,
        usedToday: 0,
        dailyLimit: null,
        remaining: null,
      };
    }

    const usage = await this.getDailyUsage();
    const remaining = Math.max(0, limit - usage.count);

    if (entriesRequested > 1) {
      return {
        allowed: false,
        isPro: false,
        usedToday: usage.count,
        dailyLimit: limit,
        remaining,
        reason: "Batch & full-page audits require CiteGuard Pro ($15 lifetime or $29/yr). Free tier supports single-paper audits.",
      };
    }

    if (usage.count + entriesRequested > limit) {
      return {
        allowed: false,
        isPro: false,
        usedToday: usage.count,
        dailyLimit: limit,
        remaining: 0,
        reason: `Daily free limit reached (${limit}/${limit} live audits today). Upgrade to CiteGuard Pro for unlimited audits.`,
      };
    }

    return {
      allowed: true,
      isPro: false,
      usedToday: usage.count,
      dailyLimit: limit,
      remaining,
    };
  }

  async recordAudits(count: number): Promise<DailyUsageState> {
    const today = utcDateKey(this.nowFn());
    const current = await this.getDailyUsage();
    const updated: DailyUsageState = {
      date: today,
      count: current.count + Math.max(0, count),
    };
    await this.storage.set(KEY_DAILY_USAGE, updated);
    return updated;
  }
}

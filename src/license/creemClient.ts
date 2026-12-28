/**
 * Creem Client License API integration (/v1/client/licenses/*).
 *
 * Security invariants:
 * - ZERO Creem API key is ever bundled or sent by this client.
 * - Uses public client endpoints requiring the product's
 *   "Let apps check keys without an API key" toggle in Creem.
 * - Always checks status === "active", instance.status === "active",
 *   AND product_id ∈ allowedProductIds.
 */

export interface CreemLicenseInstance {
  id: string;
  name?: string;
  status: "active" | "deactivated" | string;
}

export interface CreemLicenseResponse {
  id?: string;
  status: "active" | "inactive" | "expired" | "disabled" | string;
  key?: string;
  product_id?: string;
  activation?: number;
  activation_limit?: number | null;
  expires_at?: string | null;
  instance?: CreemLicenseInstance;
}

export type CreemCallResult =
  | { ok: true; status: number; data: CreemLicenseResponse }
  | { ok: false; kind: "not_found" | "bad_request" | "transient"; status: number; error: string };

export interface CreemClientOptions {
  apiBaseUrl: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export class CreemLicenseClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;

  constructor(opts: CreemClientOptions) {
    this.baseUrl = opts.apiBaseUrl.replace(/\/+$/, "");
    // Call the global fetch without binding it to this client instance.
    // In extension service workers, `this.fetchFn(...)` would otherwise invoke
    // fetch with the client as `this`, which throws "Illegal invocation".
    this.fetchFn = opts.fetchFn || ((input, init) => fetch(input, init));
    this.timeoutMs = opts.timeoutMs ?? 12000;
  }

  private async post(path: string, body: Record<string, string>): Promise<CreemCallResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchFn(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timer);

      let parsed: Record<string, unknown> | undefined;
      try {
        parsed = (await res.json()) as Record<string, unknown>;
      } catch {
        // Non-JSON response
      }

      if (res.ok && parsed && typeof parsed === "object") {
        return { ok: true, status: res.status, data: parsed as unknown as CreemLicenseResponse };
      }

      const msg = typeof parsed?.message === "string" ? parsed.message : undefined;

      if (res.status === 404) {
        return {
          ok: false,
          kind: "not_found",
          status: 404,
          error: msg || "License key or instance not found (404).",
        };
      }

      if (res.status === 400) {
        return {
          ok: false,
          kind: "bad_request",
          status: 400,
          error: msg || "License request rejected (400: expired, disabled, or activation limit reached).",
        };
      }

      return {
        ok: false,
        kind: "transient",
        status: res.status,
        error: msg || `Creem API transient error (HTTP ${res.status}).`,
      };
    } catch (err: unknown) {
      clearTimeout(timer);
      const message = err instanceof Error ? err.message : "Network error contacting Creem.";
      return {
        ok: false,
        kind: "transient",
        status: 0,
        error: message,
      };
    }
  }

  activate(key: string, instanceName: string): Promise<CreemCallResult> {
    return this.post("/v1/client/licenses/activate", {
      key: key.trim(),
      instance_name: instanceName,
    });
  }

  validate(key: string, instanceId: string): Promise<CreemCallResult> {
    return this.post("/v1/client/licenses/validate", {
      key: key.trim(),
      instance_id: instanceId,
    });
  }

  deactivate(key: string, instanceId: string): Promise<CreemCallResult> {
    return this.post("/v1/client/licenses/deactivate", {
      key: key.trim(),
      instance_id: instanceId,
    });
  }
}

export function evaluateCreemPayload(
  data: CreemLicenseResponse,
  allowedProductIds: readonly string[]
): { valid: boolean; reason?: string } {
  const validIds = allowedProductIds.map((s) => s.trim()).filter(Boolean);
  if (validIds.length === 0) {
    return { valid: false, reason: "Expected Creem product_id is not configured." };
  }
  if (!data.product_id || !validIds.includes(data.product_id)) {
    return {
      valid: false,
      reason: `License key belongs to a different product (got "${data.product_id ?? "unknown"}").`,
    };
  }
  if (data.status !== "active") {
    return { valid: false, reason: `License status is "${data.status}" (must be "active").` };
  }
  if (!data.instance || data.instance.status !== "active") {
    return {
      valid: false,
      reason: `Device instance status is "${data.instance?.status ?? "missing"}" (must be "active").`,
    };
  }
  return { valid: true };
}

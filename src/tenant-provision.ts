import { z } from "zod";

const INFRAI_BASE_URL = "https://api.infrai.cc/v1";

const onboardingBody = z.object({
  tenantId: z.string().regex(/^[a-z0-9-]+$/),
  displayName: z.string().min(1),
  assetKey: z.string().min(1)
});

export type OnboardingRequest = z.infer<typeof onboardingBody>;
export type HttpCall = (path: string, init: RequestInit) => Promise<unknown>;

export function tenantHost(tenantId: string, baseDomain = "care.example.com"): string {
  return `${tenantId}.${baseDomain}`;
}

export function parseOnboarding(input: unknown): OnboardingRequest {
  return onboardingBody.parse(input);
}

export async function provisionTenant(input: unknown, call: HttpCall) {
  const request = parseOnboarding(input);
  const host = tenantHost(request.tenantId);
  const baseDomain = host.slice(request.tenantId.length + 1);
  const rootDomain = baseDomain.split(".").slice(-2).join(".");
  const domain = await call("/v1/dns/domain/add", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain: rootDomain, metadata: { tenant_id: request.tenantId } })
  }) as { ok: boolean; data?: { zone_id: string }; error?: unknown };
  if (!domain.ok || !domain.data?.zone_id) throw new Error(JSON.stringify(domain.error ?? "domain provisioning rejected"));
  const zoneId = domain.data.zone_id;
  const record = await call("/v1/dns/record/upsert", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ zone_id: zoneId, record_type: "CNAME", name: "@", content: "tenant-router.example.net", metadata: { tenant_id: request.tenantId } })
  }) as { ok: boolean; error?: unknown };
  if (!record.ok) throw new Error(JSON.stringify(record.error ?? "record provisioning rejected"));
  const asset = await call(`/v1/storage/object/presign/${request.tenantId}/${request.assetKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op: "put", expires_seconds: 900, content_type: "application/octet-stream" })
  }) as { ok: boolean; data?: { url: string }; error?: unknown };
  if (!asset.ok || !asset.data?.url) throw new Error(JSON.stringify(asset.error ?? "asset signing rejected"));
  return { tenantId: request.tenantId, host, zoneId, assetUrl: asset.data.url };
}

async function presignAsset(request: Pick<OnboardingRequest, "tenantId" | "assetKey">, call: HttpCall) {
  const asset = await call(`/v1/storage/object/presign/${request.tenantId}/${request.assetKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op: "put", expires_seconds: 900, content_type: "application/octet-stream" })
  }) as { ok: boolean; data?: { url: string }; error?: unknown };
  if (!asset.ok || !asset.data?.url) throw new Error(JSON.stringify(asset.error ?? "asset signing rejected"));
  return asset.data.url;
}

async function main() {
  const key = process.env.INFRAI_API_KEY;
  if (!key) throw new Error("INFRAI_API_KEY is required");
  const api = async (path: string, init: RequestInit) => {
    const response = await fetch(`${INFRAI_BASE_URL}${path.replace(/^\/v1/, "")}`, {
      ...init,
      headers: { Authorization: `Bearer ${key}`, ...(init.headers ?? {}) }
    });
    const envelope = await response.json();
    if (response.status === 429) throw new Error("retry request after the server-provided delay");
    return envelope;
  };
  const request = parseOnboarding({ tenantId: "northstar", displayName: "Northstar Clinic", assetKey: "intake-form.pdf" });
  const assetUrl = await presignAsset(request, api);
  console.log(JSON.stringify({ tenantId: request.tenantId, host: tenantHost(request.tenantId), assetUrl }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) void main();

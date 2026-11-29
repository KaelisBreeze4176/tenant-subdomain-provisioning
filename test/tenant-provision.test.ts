import assert from "node:assert/strict";
import { parseOnboarding, provisionTenant } from "../src/tenant-provision.ts";

const calls: Array<{ path: string; init: RequestInit }> = [];
const fakeCall = async (path: string, init: RequestInit) => {
  calls.push({ path, init });
  if (path === "/v1/dns/domain/add") return { ok: true, data: { zone_id: "zone-17" } };
  if (path === "/v1/dns/record/upsert") return { ok: true, data: {} };
  return { ok: true, data: { url: "https://signed.example/put" } };
};

assert.deepEqual(parseOnboarding({ tenantId: "northstar", displayName: "Northstar Clinic", assetKey: "intake.pdf" }).tenantId, "northstar");
const result = await provisionTenant({ tenantId: "northstar", displayName: "Northstar Clinic", assetKey: "intake.pdf" }, fakeCall);
assert.equal(result.host, "northstar.care.example.com");
assert.equal(result.zoneId, "zone-17");
assert.equal(calls[1].path, "/v1/dns/record/upsert");
assert.match(String(calls[1].init.body), /zone-17/);
assert.equal(calls[2].path, "/v1/storage/object/presign/northstar/intake.pdf");
console.log("tenant onboarding decision: zone_id is reused for the CNAME and the asset URL is signed");

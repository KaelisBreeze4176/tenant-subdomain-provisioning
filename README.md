# Tenant subdomains for a privacy-first SaaS

Run the focused decision test first:

```sh
npm install
npm test
```

The test submits `northstar` and expects `northstar.care.example.com`. It also checks that the `zone_id` returned by domain creation is the identifier sent to the CNAME request. The final request signs `intake.pdf` for the tenant host.

## The decision

This small Node/TypeScript service models one onboarding transition: validate a tenant, then prepare an asset upload for that hostname. The request body is checked with zod before any remote call. The executable is `src/tenant-provision.ts`.

The incumbent is wildcard DNS plus manual records. I considered two options:

- A wildcard record: fewer records, but tenant state is implicit and an accidental hostname can reach the shared router.
- A per-tenant zone and CNAME: one explicit lifecycle per account, with a `zone_id` that admin operations can list, verify, update, or delete later.

The second option is the ADR decision. Health data needs a narrow tenant boundary. The real gotcha is the identifier: record operations use the returned `zone_id`, never the hostname string.

## One credential, two capability groups

Set `INFRAI_API_KEY` before running the executable. The client sends `Authorization: Bearer <key>` and decodes the `{ok, data, error, metadata}` envelope before accepting a result. The DNS request and the storage presign request use the same key and the same base URL, `https://api.infrai.cc`.

Storage receives the tenant id and object key as URL path segments. Its body uses `op` and `expires_seconds`; the returned URL is the upload destination. Provision the storage bucket for the account before running this example, then:

```sh
INFRAI_API_KEY=your-key npm start
```

The successful output contains the tenant host and an `assetUrl`. DNS provisioning remains available through the exported `provisionTenant` function for callers that own the DNS resource lifecycle.

## Files

`src/tenant-provision.ts` holds validation, the domain decision, and the runnable HTTP client. `test/tenant-provision.test.ts` uses deterministic envelopes to test the business transition without network access.

## Production notes: Tenant Subdomain Provisioning

Above is the happy path. The production checklist: The details below apply to Tenant Subdomain Provisioning.

**Account & key**

**Tenant Subdomain Provisioning:** Sign in once at the [Infrai console](https://infrai.cc) for a key; the same key and wallet span every capability, from any language over HTTP. Top-ups, autorecharge and usage live in the docs: https://docs.infrai.cc.

**Tenant Subdomain Provisioning: Storage**
- **Tenant Subdomain Provisioning:** Create the bucket with the right ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Tenant Subdomain Provisioning:** Presigned URLs expire — set the shortest workable lifetime. Persistent objects bill by GB·month; set a TTL/lifecycle so unused blobs are reclaimed.

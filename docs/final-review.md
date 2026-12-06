# Final review and resolutions

Reviewed against baseline `58057d8` on `integration/shop-mvp`. Both independent axes completed; their original reports below are preserved verbatim. The fresh implementer started from integration `6d7ce89` in `feat/final-review-fixes`. Resolution and verification date: 2026-12-06. This document does not rerank findings across axes.

## Standards

Reviewed `58057d8..56f14c0`, including the full commit list and merge-base diff; untracked source files were absent. Read-only review; no tests rerun.

**Documented-standard breaches**

1. **P3 — Public detail reads bypass the required public projections.** `apps/api/src/catalog/service.ts:128,262` call the same `findProduct/findCategory` used by admin services; `catalog/repository.ts:184,262` use unprojected `findOne({_id})`. ADR0004:17 requires public repository queries to “use their own positive public projections.” Product visibility is checked afterward and DTO mapping currently prevents a demonstrated disclosure, but the public path still retrieves private fields and depends on the full admin document shape. Add dedicated public detail queries with positive projections of fields needed for public DTO construction, and include published visibility in the Product predicate.

2. **P3 — Shop-name validation misses Unicode control characters.** `apps/api/src/settings/service.ts:63–65` rejects only `character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127`. ADR0013:5 requires names “without control characters.” C1 controls such as U+0085 and U+009F therefore persist into public branding, metadata and future Order snapshots. Reject the complete Unicode control category, consistent with recipient validation, and cover a C1-containing name at the existing HTTP test seam.

**Judgment call**

3. **Possible Duplicated Code (low priority).** `apps/web/app/admin/catalog/client.ts:23–53` and `apps/web/app/public-catalog-client.ts:3–52` repeat `const key = path + ":" + version`, `AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])`, active-lifetime cleanup and `result.key === key` display guards. This duplicates the behavior responsible for suppressing stale responses. Consider one shared resource lifecycle accepting a loader and initial result; retain admin authentication handling in its loader and public SSR seeding at the caller boundary. This is a maintenance heuristic, not a documented violation.

Total: **2 documented breaches; 1 heuristic**. Worst documented issue: missing public detail projections; no demonstrated private-field response leak.

## Spec

1. **[P2] Record successful publication, variant and gallery mutations.** The spec requires: “Record authentication events and important admin mutations without session/receipt tokens, passwords, connection secrets or full addresses.” (`.scratch/shop-mvp/spec.md:324`). However, publication and variant create/update handlers (`apps/api/src/catalog/http.ts:193`, `:207`, `:220`) and gallery upload/update handlers (`apps/api/src/catalog/gallery-http.ts:66`, `:98`) emit no audit events; their services/repositories also contain none. An Admin can change a selling price or stock, publish a Product, or replace/remove its images without recording that important operation. Existing authentication, ordinary Product/category edits, settings and Order transitions do emit events, leaving this required coverage partial. Emit secret-free events after successful writes, including Product/variant identity and action where useful, and exclude rejected operations.

No unrequested scope creep or additional substantiated requirement violations found. Static review only; I did not rerun tests or alter application/runtime data. The documented outstanding formal review and normal-port delivery gates are accurately marked pending and are not findings.

## Resolutions

### Standards 1 — public detail projections

`catalog/repository.ts` now has dedicated `findPublicProduct` and `findPublicCategory` positive projections. Product visibility is part of the MongoDB predicate. Only active offered variants are projected, with boolean availability computed from the mode/balance inside MongoDB; inventory balances, active flags, revision, status, timestamps and unknown document fields are not retrieved. Category detail retrieves only identity/name. The public DTO shape is unchanged; admin queries retain their complete documents.

The existing actual HTTP/Mongo catalog tests are the behavior seam for this structural standards fix. The targeted storefront/discovery suite passed 10/10, including draft/hidden 404, safe media, public DTO/availability, publication races and bounded public Category data. No implementation-coupled query mock was introduced.

### Standards 2 — Unicode controls in branding

Shop-name validation now rejects Unicode category `Cc`, including C1 controls U+0085/U+009F, while preserving Vietnamese text. The new actual HTTP test first failed with 200 rather than 400, then passed after the change; it also checks that rejected input leaves public branding unchanged. Canonical runtime evidence: `.runtime/research/review-unicode-red.log` and `review-unicode-green.log` (1/1).

### Standards 3 — shared request lifecycle

Both catalog clients now use `apps/web/lib/use-resource.ts` for keyed results, abort/timeout, active-lifetime guards, cleanup and stale-response display guards. The public loader retains its no-store behavior and the caller still supplies SSR data/errors; the admin loader retains same-origin credentials and its expired-session redirect. No UI flow changed.

Existing compiled browser scenarios cover stale real API responses, history, criteria reset, retry, stable row identity/focus and SSR/hydration. An additional real-API response gate verifies timeout feedback after the existing ten-second deadline, retry recovery and late-response suppression on desktop/mobile.

### Spec 1 — successful admin audit events

Publication, variant creation/update, gallery upload and gallery update now emit structured events after the service commits and before responding. Payloads contain only event name, Product identity and, for variants, variant identity. They contain no request body, private name, upload filename, credentials, sessions, receipt capability, database URI or recipient data. Gallery update covers reordering, thumbnail selection and deletion through the existing endpoint.

The new actual HTTP/log-output test first observed zero of the seven required successful-write events, then passed with the exact identity-only payloads. It exercises stock/price editing, publication, two uploads, reordering/thumbnail selection and deletion. Stale revision, invalid price and invalid final-gallery writes emit no additional event. Canonical runtime evidence: `.runtime/research/review-audit-red.log` and `review-audit-green.log` (1/1).

## Post-review verification

Actual commands in `D:/DannyStore/.worktrees/final-review-fixes`, 2026-12-06:

| Check | Result | Canonical runtime log under `.runtime/research/` |
| --- | --- | --- |
| Unicode control HTTP red→green | 200 instead of400 before; 1/1 after | `review-unicode-red.log`, `review-unicode-green.log` |
| Success-only audit HTTP/log red→green | zero required events before; 1/1 after | `review-audit-red.log`, `review-audit-green.log` |
| Targeted storefront/discovery actual HTTP | 10/10 | `review-public-projection.log` |
| `npm.cmd run test:api` | 87/87; zero failed/skipped; 104.348s | `review-api-full.log` |
| `npm.cmd run typecheck` | Passed, exit0 | `review-typecheck.log` |
| `npm.cmd run lint` | Passed, exit0 | `review-lint.log` |
| `API_INTERNAL_URL=http://127.0.0.1:4015` plus `npm.cmd run build` | Express and Next production outputs passed, exit0 | `review-build.log` |
| Production Chrome discovery scenarios | 8/8 | `review-browser-discovery.log` |
| Corrected post-reload assertion, both viewports | 2/2 | `review-browser-reload-targeted.log` |
| `TEST_PRODUCTION=true` plus `npm.cmd run test:browser` | 84/84; 42 desktop +42 mobile; zero failed/skipped; 4.3m | `review-browser-full.log` |
| `node scripts/scan-private-values.mjs` | Passed: 188 source files +43 browser assets, no configured private values | `review-private-scan.log` |

The initial full browser run had 83 passes and 1 strict-selector failure after reload (4.5m). Its trace shows one visible price input under `MAIN` and a second identical input under React/Next's hidden Suspense staging `DIV[hidden][id="S:4"]`. The test now scopes post-reload assertions to the accessible main region and requires exactly one visible price spinbutton before reading its value. It retains Category/result/reload assertions; no timeout was extended and no persistent duplicate visible form is accepted. No application source/build change was needed for this test-only synchronization correction. The corrected desktop/mobile target passed 2/2. Initial log, trace, context and diagnosis remain in `review-browser-initial.log`, `review-browser-initial-failure-trace.zip`, `review-browser-initial-failure-context.md` and `review-browser-diagnosis.md`.

All fixtures use the pre-provisioned isolated review `.env.test` at API 4015/web 3015 with guarded test database/media. Canonical application data and owner credentials are not fixtures. Persistence stop/rebuild/start was already exercised in ticket14; these fixes do not change storage lifecycle and do not require repeating that mutation scenario.

The final complete compiled run passed 84/84 after the synchronization correction. `node scripts/scan-private-values.mjs` passed across 188 source files and 43 browser assets (`review-private-scan.log`), without printing configured database/session/owner secrets. `git diff --check` passed. Playwright stopped its owned servers; review ports 4015/3015 were confirmed free.

## Final canonical delivery — verified2026-12-06

Final verification 2026-12-06: source fixes f2497f3 integrated by c3bea2c; actual API87/87 and compiled production Chrome84/84 (42 desktop/42 mobile), typecheck/lint and both builds pass. Canonical production build explicitly targets API4000; npm.cmd run test:production passes real Express/Next SSR, proxy, Mantine styles and Chrome hydration at3000/4000. Actual private-value scan passes188 source files/43 browser assets. Read-only delivered HTTP verifies8 published Products at limit20/total8/totalPages1,16 WebP responses and anonymous admin401. Exact original record/media/owner-credential digests remain unchanged:10Products,0Orders,settings1,Admin1,20media files. All 15 temporary feature worktrees are deregistered and their source/dependencies removed. Windows retains 1 empty locked directories (01-project-foundation); they contain no files or Git metadata. No unrelated process was terminated.

Ticket14 is resolved. Source merge c3bea2c, canonical build/smoke logs `.runtime/final-delivery-{build,smoke}.log`; local app at http://127.0.0.1:3000. Original reports above remain unchanged.

Original finding counts: Standards **2 documented breaches plus 1 heuristic** (worst within Standards: missing public detail projections); Spec **1 P2 requirement gap** (successful admin audit coverage). All four findings have implementations above; the original reports remain separate.

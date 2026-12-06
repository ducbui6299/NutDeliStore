# NutDeli resume checkpoint

Updated: 2026-12-06. The original request remains unfinished until the final canonical delivery gate below; resume here instead of rebuilding completed tickets.

## Git and implementation

- Repository: D:/DannyStore; canonical branch integration/shop-mvp; baseline main at58057d8453a70fe395fef1681eb22d1c771eac47.
- Fresh review-fix branch feat/final-review-fixes in D:/DannyStore/.worktrees/final-review-fixes started from integration6d7ce89. Root integrates the committed fix and records the final tip.
- Tickets01–13 are resolved. Ticket14 stays claimed: integrated acceptance and independent review/fixes are implemented; root still owns canonical normal-port production verification, preservation comparison and worktree cleanup before resolving it.
- No remote, public deployment or PR. Preserve existing Git history, canonical runtime/media/env and private owner credentials.

## Independent final review: completed

Both original reports are committed separately in docs/final-review.md under Standards and Spec. Runtime originals: .runtime/research/final-review-standards.md and final-review-spec.md. The Spec reviewer resumed and completed successfully; neither review axis remains pending.

All findings have fixes in the fresh implementer branch:

1. Dedicated positive public Product/Category detail queries; published Product predicate in MongoDB; active variants/boolean availability only, no inventory balance in public query results; admin queries unchanged.
2. Shop-name Unicode category Cc rejection, including U+0085/U+009F, preserving Vietnamese names and unchanged branding after invalid writes.
3. Shared catalog resource request lifecycle for abort/timeout/keyed stale-response/lifetime behavior, preserving admin auth and public SSR seeds.
4. Identity-only success audit events for publication, variant create/update and gallery upload/update, including reorder/thumbnail/delete. Rejected writes produce no mutation event.

Actual HTTP red→green traces for Unicode and audit are in canonical .runtime/research/review-{unicode,audit}-{red,green}.log. Structural projection and shared-lifecycle changes use existing actual HTTP/browser regression seams; no internal-query mocks.

## Post-review verification

- Full actual HTTP API/MongoDB regression87/87 (104.348s), zero failures/skips.
- Typecheck and lint passed; API+Next production builds passed with API_INTERNAL_URL=http://127.0.0.1:4015.
- Targeted storefront/discovery HTTP suite10/10, including public DTO/availability and visibility/publication races.
- Complete compiled production Chrome desktop/mobile suite 84/84 (42 desktop +42 mobile,4.3m), zero failures/skips. Initial run 83/84 exposed a global-label selector matching hidden Suspense staging after reload; trace-confirmed test-only correction, targeted 2/2 and final84/84 passed. No application rebuild needed for that selector correction.
- Raw canonical runtime logs: .runtime/research/review-api-full.log, review-typecheck.log, review-lint.log, review-build.log, review-browser-full.log.
- Existing ticket14 acceptance evidence from2026-12-05 remains valid:85API/82productionbrowser before the extra review tests, screenshot trace2/2, discovery4/4, isolated stop/build/start persistence and safe demo seed. These are historical counts, not the latest post-review counts.

## Canonical data and remaining gate

- Canonical data remains10Products/0Orders, one existing settings/Admin document and20persistent media files; root's2026-12-06 read-only preservation comparison passed all record/media/owner-credential digests before integration.
- Private snapshots: .runtime/pre-seed-state.json and .runtime/pre-final-build-state.json. After canonical smoke compare existing-record/owner-credential digests plus20media-byte digests; never print private values.
- Review fixtures use private .env.test API 4015/web 3015 and guarded /^nutdeli_test(?:_|$)/ database plus isolated test media. Canonical .env.test acceptance4014/3014 remains separate. Never fixture/mutate canonical nutdeli DB/media.
- Root must integrate fixes, explicitly build with API_INTERNAL_URL=http://127.0.0.1:4000 (Next rewrite is BUILD-time), then run npm.cmd run test:production against normal3000/4000 with initially free ports. This check is read-only; no fake purchases in the canonical development database.
- After actual smoke/preservation pass, resolve ticket14/spec/acceptance/map, commit truthful final evidence and clean only verified feature worktrees. Keep canonical runnable integration checkout and runtime data.
- Actual private-value scan passed188 source files/43 browser assets; git diff whitespace check passed.
- Implementer retains the final-review-fixes worktree for root's merge/inspection. Owned Playwright review servers stopped; ports 4015/3015 confirmed free.

Windows tools: npm.cmd. All exec_command calls require sandbox_permissions=require_escalated because the default sandbox helper startup fails. Use Git safe.directory matching the actual worktree and UTF-8 writes. No .codegraph directory exists, so skip CodeGraph/indexing. Dependencies are already installed; no refresh needed without lockfile changes. No permission or design questions are outstanding.
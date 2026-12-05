# NutDeli resume checkpoint

Updated: 2026-12-05. Original request remains unfinished; resume from this checkpoint rather than rebuilding completed tickets.

## Git and implementation

- Repository: D:/DannyStore; canonical branch integration/shop-mvp.
- Implemented source tip: 56f14c06a4e8ae43fd33a0cd3c7d7d9e3856637d. Baseline: main at58057d8453a70fe395fef1681eb22d1c771eac47.
- Tickets01–13 are resolved. Ticket14 is claimed: implementation/integrated acceptance done; formal review, fixes, final normal-port production verification and worktree cleanup remain pending.
- Spec, acceptance, map, README and docs/handover.md contain current decisions and evidence.
- No remote, public deployment or PR. Keep existing Git history; do not reset completed work.

## Executed verification

- Full actual HTTP API/MongoDB tests85/85; compiled production Chrome browser82/82 (41desktop,41mobile).
- Stronger gallery screenshot trace2/2; discovery4/4; typecheck, lint, API+Next builds passed.
- Dedicated acceptance production stop/build/start persistence passed for product/stock/order/settings/media/session/idempotent retry.
- Demo seed inserted10 then0. Canonical data now10Products/0Orders; existing settings/Admin docs and owner credential file unchanged by digest comparison. There are20persistent media files.
- Screenshots: canonical .runtime/acceptance/integration14/. Full evidence docs/handover.md.

## Final review status: NOT COMPLETE

Independent Standards review completed, original report .runtime/research/final-review-standards.md:
1. Public Product/Category detail reads reuse unprojected admin queries, contrary to ADR0004. Add dedicated positive public projections; published predicate belongs in public Product query.
2. Shop-name ASCII-only control validation accepts C1 controls, contrary to ADR0013. Reject Unicode control category, test via actual HTTP.
3. Low-priority possible duplicated request lifecycle in admin/catalog/client.ts and public-catalog-client.ts. Consider a common lifecycle while preserving admin loader auth and public SSR initialization.

Independent Spec reviewer found one concrete candidate: important admin audit logging missing in publish, variant create/update (stock/price), gallery upload/reorder/delete paths. Existing event-only logs cover other writes. Reviewer was still checking references/remaining scope when the agent FAILED with: "Your workspace is out of credits. Ask your workspace owner to refill in order to continue." No final Spec report exists. Do not claim Spec review passed; finish this independent axis once credits permit. Existing agent canonical name /root/review_spec may be followup-task resumed if available; otherwise start a fresh independent Spec reviewer. No source fixes have been made yet.

## Work prepared for remaining work

- Fresh-fixer worktree D:/DannyStore/.worktrees/final-review-fixes, branch feat/final-review-fixes, based56f14c0; npm ci completed383packages/audit387/0vulns. It has not been assigned an implementer yet.
- Its ignored .env.test is isolated review suite API4015/web3015. Canonical .env.test remains acceptance4014/3014.
- All feature worktrees retained pending final cleanup. Owned test servers stopped. Never delete canonical .runtime, database/media/env/owner files.
- Private preservation snapshots: .runtime/pre-seed-state.json and .runtime/pre-final-build-state.json. Compare existing-record/owner-credential digests plus20media-byte digests after canonical production validation; never print private values.

## Resume sequence

1. Read AGENTS.md, installed engineering/implement-spec/SKILL.md and engineering/code-review/SKILL.md; docs/agents tracker; .runtime/research/review-dispatch.md and final-acceptance-coordination.md.
2. Confirm current Git/worktree state and all live-agent status. Finish independent Spec report (<=400words, quote spec and actionable code locations). Preserve Standards and Spec axes separately.
3. One fresh implementer in prepared final-review-fixes worktree: read tdd skill; fix ALL final findings with meaningful HTTP/browser tests, record both original reports/resolutions. Merge latest integration tip before reporting. Then fresh merger integrates.
4. Run appropriate final verification. Shared frontend lifecycle changes justify full production browser regression in isolated review suite; API changes justify full API suite. No fixtures against nutdeli development DB.
5. IMPORTANT: Next rewrites freeze API_INTERNAL_URL at BUILD time. Acceptance builds point4014/review4015; final delivered canonical build must explicitly target http://127.0.0.1:4000. Run npm.cmd run build, then npm.cmd run test:production (read-only canonical3000/4000, ports initially free). Compare preserved canonical DB/media digests.
6. Close ticket14/spec/acceptance/map only after actual review fixes/final verification. Commit truthful final evidence. Clean all verified implementer worktrees; retain canonical runnable integration branch and runtime data.

Windows tools: use npm.cmd. All exec_command calls currently require sandbox_permissions=require_escalated because default sandbox startup fails helper_unknown_error/setup refresh. Git per-command safe.directory must match actual working directory (or use explicit -C). No CodeGraph directory exists, so skip indexing. No permission/design questions are outstanding.

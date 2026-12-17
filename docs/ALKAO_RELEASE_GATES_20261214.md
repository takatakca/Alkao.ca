# ALKAO — release gates, seating / FIFO integration and recovery (2026-12-14)

Status: NO-GO LIVE; code validation only. Main 5ae2066474edcaf5f75e7ccd323186dc3bbbb5d0. Draft PR #137 is a documentation-only reconciliation; not a production change.

## Exact QA
- #127 a7efbfe95aaa14c71e461de5a52b1f7ec32f9f7b: CI 49230832641, job 151454136768, 117 files / 818 tests passed. Isolated restore 49230832603 passed.
- #128 21ee78815428ba4cacc160e48c4a92d61ecc7550: CI 49230947415, job 151454497855, 116 files / 820 tests passed. Isolated restore 49230947432 passed.
- #138 4fa82a23580e38711b81836b6c0d9f9c511d031c: CI 49224235178 passed, 116 files / 812 tests, synthetic Chromium mobile viewports. No real camera/device proof.

## Static incompatibility — do not combine #127 and #128 yet
In #127, src/api/app.ts calls reserveHoldSeats in the same transaction after createHold. src/db/seating.ts validates exact distinct seat IDs against quantity, scope, plan and pass sessions. Migration 20261208000100_alkao_assigned_seating.sql lines 199–end uses a DEFERRABLE INITIALLY DEFERRED constraint trigger check_hold_seat_count: for an active assigned-seating hold the expected reservations equal quantity times covered seated sessions. A missing reservation raises seat_selection_count_mismatch at commit.

In #128, src/delivery/waitlist.ts offerWaitlists lines 189–265 selects a waiting row and session FOR UPDATE SKIP LOCKED; checks aggregate capacity, then calls createHold with quantity, type, price and expiry only. No seat selection or reserveHoldSeats call. It inserts an offer and access token and invokes the sender in the transaction. On a seated session an integrated snapshot would risk rollback at commit after a sender attempt, leaving a dead link. This is a static analysis finding, not an executed combined test. The independent green CI suites do not disprove it.

Safe first integration: fail closed for assigned-seat sessions at join and offer selection, including existing waiting entries; ensure no hold or sender invocation for excluded rows. Keep the FIFO feature flag off. Later implement explicit authorized seat assignment/choice under stable locks and durable post-commit outbox/idempotency before sending. Never weaken deferred checks, unique seat/session constraints, RLS or tenant scope. Do not claim assigned-seat waitlist support until tested.

Required disposable PostgreSQL / fake sender matrix:
1. General admission FIFO: correct type/quantity, active offer and hold, decline/expiry releases capacity and advances queue.
2. Assigned seating: no silent unseated hold; if supported later, exactly quantity distinct active same-plan seats; no double allocation against simultaneous manual checkout.
3. Offer creation/commit failure: no externally visible link or sender call, no orphan token, retry is safe.
4. Tenant and session mismatch, cancelled event, unavailable/insufficient seats, quantity-limit race and previously waiting seated-session entries: fail closed; unrelated GA queue still progresses.
5. Offer replay, expiry/decline/payment race, single active offer per session, physical seat release and valid ticket assignment. Never issue real payments or email in CI.
6. Re-run full Chromium mobile + full isolated migration and restore suite on the integrated exact SHA. No joint release without owner review.

## Production sequence
Existing Coolify ALKAO app only (historically app16; revalidate resource), port 8787 /health/container, exact source repo/main, existing DB/TLS and rollback. Owner privately supplies current connection and deploy-only COOLIFY_WEBHOOK/COOLIFY_TOKEN, no values in notes. Approved ALKAO-only restorable backup/PITR and manifest before migrations; historical 48/50, not refreshed. Keep existing Supabase per #556, no cutover #123 or shared password reset. Deploy and Verify only on separate approval; then public /health exact build, /health/ready database=up/schema=current, four configured aliases and public catalogue. SMTP TLS without sending, Stripe Connect/webhook, Havana #121 signed commission/owner reconciliation, taxes and approved future event, real acceptance only separately authorized. No current HTTP response or title/SHA from this environment. No owner-only action performed.

Historical PR #137 notes preserved at immutable prior head 58821e6416058c1b142233f342542afb0540d303: WORKLOG.md, docs/AGENT_HANDOFF.md, docs/PROJECT_STATUS.md, docs/TASK_QUEUE.md. Main history is preserved. This draft reconciles content only, with a single parent; no merge/rebase/deploy.

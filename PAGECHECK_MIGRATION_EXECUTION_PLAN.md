# PageCheck Migration Execution Plan

## 0. Target and non-negotiable compatibility

- Target: Next.js App Router, React, TypeScript, PostgreSQL, Prisma or Drizzle, Auth.js-compatible sessions/auth, Vercel, and Resend or an equivalent transactional email API.
- Preserve every route, role, Persian RTL UI behavior, validation message, enum, limit, moderation state, timestamp, audit record, and user workflow identified in `PAGECHECK_REBUILD_BLUEPRINT.md`.
- Laravel role enum names are `Buyer`, `Seller`, and `Admin`; persisted role values are lowercase `buyer`, `seller`, and `admin`.
- The support status enum includes `open`, `answered`, and `closed`. The previous summary's open/closed-only shorthand was incomplete.

## Phase 1 infrastructure replacement

- Laravel `cache` and `cache_locks`: replace with stateless application caches or an optional Upstash Redis free tier. Do not import these tables.
- Laravel `jobs`, `job_batches`, and `failed_jobs`: replace Vercel-compatible deferred work or provider webhooks. Use PostgreSQL-backed job status only where needed; do not import Laravel queue payloads.
- Laravel `sessions`: migrate for cutover only if active sessions must survive. Otherwise invalidate existing Laravel sessions and use Next.js/Auth.js sessions.
- Laravel `password_reset_tokens`: migrate as opaque token records only by direct transfer; do not place them in ordinary export JSON.
- Laravel `migrations`: validation metadata only; do not import into PostgreSQL application tables.
- SQLite is an import source only. Preserve integer IDs in the first migration.
- Existing Laravel BCrypt password hashes must be imported unchanged and verified with the same format.
- Use Neon/Supabase free tier or a comparable PostgreSQL free tier only; verify current limits before implementation. Use Vercel Blob or Cloudflare R2 for proof files, database-backed or Upstash Redis free-tier limits for abuse counters, and Resend free tier for transactional mail.
- Do not implement billing, payments, OAuth, or speculative provider integrations absent from Laravel.
- Missing report submission, CAPTCHA/bot control, disposable-email screening, report clustering, immutable submission events, and stronger proof handling are required high-priority additions, not substitutions for existing behavior.
- Preserve user-facing restrictions: hidden/quarantined/held visibility, one review/page, one reply/review, one mutable vote/target, hidden state retention, and reason/audit trails.

## Existing source baseline

- Routes: `routes/web.php`, `routes/auth.php`
- Controllers: `app/Http/Controllers/**/*.php`
- Requests: `app/Http/Requests/**/*.php`
- Middleware: `app/Http/Middleware/EnsureUserHasRole.php`, `EnsureUserIsNotBanned.php`
- Models/enums: `app/Models/*.php`, `app/Enums/*.php`
- Integrity: `app/Support/HandleNormalizer.php`, `ReviewRiskScorer.php`, `ReviewScoreHoldEvaluator.php`, `SupportRateLimiter.php`
- Migration source: `database/migrations/*.php`
- UI: `resources/views/**/*.blade.php`, `resources/css/app.css`, `resources/js/app.js`
- Tests: `tests/Feature/*.php`, especially auth, profile, role, page, review, revision, risk, vote, support, and admin suites
- Live database: `/home/mehrshad/Desktop/project/pagecheck/database/database.sqlite`
- Live proof files: `/home/mehrshad/Desktop/project/pagecheck/storage/app/private/reviews/`

## Shared implementation foundation

Create and reuse these Next.js surfaces:

- `src/app/**/page.tsx`, route handlers, server actions
- `src/features/{auth,pages,reviews,ratings,revisions,moderation,support,admin}/`
- `src/components/{auth,pages,reviews,seller,support,admin,ui}/`
- `src/lib/{db.ts,auth.ts,authorization.ts,validation.ts,rate-limit.ts,storage.ts,mail.ts,integrity.ts}`
- `src/lib/risk/` mirroring Laravel risk signals and hold evaluation
- `prisma/schema.prisma` or Drizzle schema plus migration files
- `src/test/fixtures/` with exported Laravel-compatible fixtures
- Vitest/Playwright for unit, server-action/API, integration, and browser acceptance tests
- PostgreSQL migration and idempotent export scripts under `scripts/migration/`

## Phase 1 - Baseline, schema, and test harness

**Exact features**

- Recreate the enum values, tables, foreign keys, cascade/set-null rules, indexes, and unique constraints.
- Establish environment parity, CI, lint/typecheck, test database reset, and a frozen Laravel reference snapshot.
- Capture counts/checksums for every live table and proof file.
- Apply or incorporate the unapplied risk migration in a throwaway copy/export, but do not alter the live SQLite database without a backup.

**Laravel files/logic**

- All `database/migrations/*.php`
- `.env.example`, `config/integrity.php`
- `tests/TestCase.php`

**Expected new files/components**

- ORM schema/migrations
- `src/lib/db.ts`
- `src/lib/config/integrity.ts`
- `src/lib/types.ts`
- `scripts/migration/export-sqlite.ts`
- `scripts/migration/validate.ts`
- Test setup and fixtures

**Database changes**

- Initial PostgreSQL tables for users, pages, page claims, reviews, revisions, votes, replies, reply votes, reports, support, admin actions, sessions/email tokens, and proof assets.
- Add columns: review `risk_score`, `risk_reason_codes`, `risk_ip_hash`; review submission event hash/event data; proof asset metadata; abuse/rate-limit events; report cluster fields if used.
- PostgreSQL constraints:
  - users email unique
  - `(platform, handleKey)` unique
  - `(userId, pageId)` unique reviews
  - `(reviewId, userId)` unique review votes
  - `(reviewReplyId, userId)` unique reply votes
  - one reply per review
  - pending revision unique per review
- Convert snapshot JSON text to JSONB.

**Required tests**

- Migration on empty and representative SQLite exports
- FK/cascade/set-null behavior
- Enum validation and unique constraint checks
- Snapshot JSON round trips
- Count and checksum parity after import

**Completion criteria**

- A fresh PostgreSQL database migrates from scratch and to the latest schema.
- Export validation reports exact row counts and no missing source risk fields.
- All uniqueness constraints reject duplicate pairs.

## Phase 2 - Auth, authorization, profile, and ban behavior

**Exact features**

- Buyer/seller/buyer registration, lowercase unique email, password login, remember option, logout, password confirmation/update/reset, email verification, signed/hashed reset and verification tokens, and role dashboard redirect.
- Profile update/delete; ban reason state; ban invalidates sessions; banned users may read support list/thread only.
- Server-side role, ban, CSRF/origin, and ownership guards on every route.

**Laravel files/logic**

- `routes/auth.php`, `routes/web.php`
- `app/Http/Controllers/Auth/*.php`
- `app/Http/Controllers/ProfileController.php`
- `app/Http/Middleware/*.php`
- `app/Http/Requests/Auth/*.php`, `ProfileUpdateRequest.php`
- `app/Models/User.php`

**Expected new files/components**

- `src/lib/auth.ts`, `authorization.ts`
- Auth and profile route pages
- Middleware/proxy guard
- Credentials provider/custom password verification
- Session and verification/reset token models
- Resend email templates under `src/features/auth/mail/`

**Database changes**

- Secure sessions table or provider-managed sessions
- Verification/reset token hash, expiry, purpose, consumed-at, and resend/audit fields
- Preserve `emailVerifiedAt`, `bannedAt`, `banReason`, password hash

**Required tests**

- All `Auth/*Test.php`, `ProfileTest.php`, `RoleAccessTest.php`
- Bcrypt login against an imported known hash
- Ban session revocation and read-only support GET behavior
- Role and mass-assignment denial
- Email verification/resend throttling and reset token single-use consumption

**Completion criteria**

- Existing hashes authenticate without password changes.
- Every mutation requires authenticated role/ban checks.
- Registration and password-reset delivery is observable through Resend test mode and provider logs.

## Phase 3 - Public discovery and page profiles

**Scope and access**

- Build only public home discovery and public page-profile read routes in this phase. Reuse the approved light Persian RTL design system and shared header/components from the Home/Login first version.
- Guests and ordinary authenticated users can view `/` and supported page profiles. Preserve the global restricted-session boundary: a banned user's session can only read `/support` and an owned support ticket, or POST logout. It must not access `/`, any page profile, APIs, forms, or vote/reaction actions.
- Do not add a page-view side effect that changes account, review, vote, or support state.

**Exact features**

1. `GET /`
   - Search by plain handle, `@handle`, or supported Instagram/Telegram profile URL.
   - Normalize case for lookup while retaining stored casing for display. A recognized platform URL restricts results to that platform; a plain handle searches both supported platforms.
   - Redirect to the profile when exactly one matching page exists; render matching cards when multiple pages share the handle; render a clear empty state for no matches and a Persian error for malformed/unsupported URLs.
   - List at most 12 pages with published reviews, ordered by latest published review time descending, then page ID descending. Show platform, handle, published review count, and weighted average.
   - Add a Persian page title and meta description for home discovery.
   - Never include Basalam in visible platform choices, text, filters, normalized input, or query results. Preserve the existing Basalam page and claims in storage; do not delete, update, migrate, or expose them.
   - Preserve the home support/contact entry point and keep it routed to the available support workflow; admin-specific inbox routing remains role-checked server-side when that route is migrated.
2. `GET /pages/{platform}/{handle}`
   - Accept only `instagram` and `telegram`; reject all other platform slugs with 404. Match the lowercased handle key but display the database's original handle casing.
   - Show only published reviews. Include reviewer display name, rating, outcome, body, edited date when present, published seller reply, and like/dislike counts. Show a proof badge only when proof is verified; never render proof paths or private review fields.
   - Show the published review count, a one-decimal score average, the trust bar, and a held-review notice when applicable. Compute averages and trust weights using only published, non-held reviews. If there is no eligible score weight, show the existing no-rating state and zero trust percentages.
   - Support `sort=newest` and `sort=helpful`; newest ties use created time then ID descending. Helpful ordering uses the sum of vote values descending, then created time and ID descending.
   - Paginate published reviews at 10 per page using the `page` query parameter. Keep the selected sort in pagination links; switching sort starts at page 1. Invalid page values resolve to page 1, and page numbers beyond the final page redirect to the last valid page.
   - Generate a profile title and meta description from its public handle/platform and published public statistics only.
   - Preserve guest login links for vote/reaction prompts and show logged-in viewers' existing vote state. Render the existing buyer-only review CTA with the Phase 4 destination, without implementing review creation or vote/reaction mutations in this phase.
   - Include responsive loading, empty, not-found, success/flash, and error states using the shared components.

**Laravel behavior/files to reference**

- `app/Http/Controllers/HomeController.php`: query normalization, one-result redirect, multi-result list, and recent 12 ordering.
- `app/Http/Controllers/PageController.php`: platform/handle lookup, review sort, viewer-vote state, eligibility flags, and weighted score/trust values.
- `app/Support/HandleNormalizer.php`: accepted URLs/hosts, schemes, profile-path rules, platform mismatch, and platform-specific handle grammar. Port only Instagram and Telegram rules.
- `app/Models/Page.php` (`publishedReviewStats`, `hasPublishedReviews`) and `app/Models/Review.php` (`published` scope and held-score behavior).
- `resources/views/home.blade.php`, `resources/views/components/page-card.blade.php`, `resources/views/pages/show.blade.php`.
- Regression references: `tests/Feature/HomePageTest.php`, `tests/Feature/PageProfileTest.php`, and the Laravel feature tests for handle normalization.
- `app/Http/Middleware/EnsureUserIsNotBanned.php` and the existing Next `src/proxy.ts` restricted-session policy. Do not weaken the existing server-side deny-by-default rule.

**Expected Next.js files/components**

- Reuse `src/app/globals.css`, `src/app/_components/SiteHeader.tsx`, `src/app/_components/HomeSearch.tsx`, and the existing color/type/button/card patterns.
- Add `src/app/pages/[platform]/[handle]/page.tsx` and `src/lib/pages/queries.ts` for public reads, pagination, and public aggregates.
- Add `src/lib/pages/handle-normalizer.ts` for Instagram/Telegram parsing and validation, with explicit supported-platform guards.
- Add focused components such as `PageCard`, `ReviewCard`, `TrustMeter`, `ReviewSort`, `EmptyState`, and `PageProfileSkeleton` under `src/app/_components/pages/`. Extract existing UI primitives only where reused; avoid a general component framework.
- Add page/profile and normalization tests under `tests/pages/`; extend proxy tests to lock the banned-user boundary.

**Database changes**

- No schema or data migrations are planned. Use existing Prisma models, `handleKey`, review fields, reply/vote relations, and existing indexes.
- All query operations are read-only. Add or adjust indexes only if measured query behavior demonstrates a missing index and the change is separately reviewed.
- Preserve the counted legacy Basalam page (`1`) and claims (`0`) on both original SQLite and `migration-test`; use an explicit Instagram/Telegram allowlist in every public query.

**Required tests**

- Normalizer: blank input, `@` and case handling, Instagram and Telegram profile URLs/aliases, allowed HTTP(S) schemes, malformed/external URLs, embedded credentials, Instagram content URLs, Telegram invite URLs, short-link paths, invalid handles, unsupported Basalam host/platform, and URL/platform mismatch.
- Home: exact one-result redirect; multiple cross-platform matches; case-insensitive lookup with original display casing; recent 12 limit and deterministic ordering; no-review pages excluded; empty search, no-results state, and invalid-URL Persian message.
- Profile: Instagram and Telegram resolve; unsupported/Basalam and unknown profiles return 404; hidden reviews and unpublished replies are excluded; published held reviews appear but do not influence average/trust; weighted average and outcome percentages including zero-weight edge case; proof badge only for verified proof and no proof path leakage; newest/helpful tie-breaking; 10-review pagination and sort-preserving links; reviewer/reply content and counts; guest and buyer-specific controls; profile title/meta description.
- Access: ordinary sessions can read supported public pages; restricted/banned sessions are denied home, page profiles, search, and every mutation/API by default while retaining only read-only support GETs and logout. Assert support-page reads do not mark messages read and restricted session resolution does not update session activity.
- All tests that write database records must target the disposable Neon child branch `phase2-readonly-check-20261217`, never the original SQLite database, `migration-test`, or production. Delete only that disposable child branch after test runs; retain `migration-test` and production.
- Acceptance tests must confirm the original SQLite counts and `migration-test` counts remain unchanged.

**Completion criteria**

- Existing Instagram and Telegram handles and profile URLs resolve with the same search/redirect semantics; unsupported platforms do not appear in UI or public query results.
- Recent-page ordering, review counts, score average, trust percentages, hold notices, and helpful/newest ordering match Laravel calculations.
- No hidden/unpublished review content, unverified proof metadata, proof paths, or other private fields leak into rendered output.
- Automated checks pass, and the banned-session boundary remains deny-by-default with no support read-marker or session-activity writes.

## Phase 4 - Buyer review creation and editing

**Exact features**

- Rating/outcome/body/purchase fields and proof upload
- Lifetime duplicate prevention, 5/hour review limit, 2/day new-account limit, 0.25 new-account score weight
- Revision proposals, not direct edits; hidden reviews remain uneditable
- 3 edits/review/30 days and 5 edits/user/day
- One pending revision and proof replace/remove proposal behavior

**Laravel files/logic**

- `ReviewController.php`
- `StoreReviewRequest.php`, `UpdateReviewRequest.php`
- `Review.php`, `ReviewRevision.php`
- `resources/views/reviews/*.blade.php`

**Expected new files/components**

- Review form and history components
- `src/features/reviews/create.ts`, `update-revision.ts`
- Atomic review/revision transactions
- Proof upload and private asset helpers
- Configurable integrity settings

**Database changes**

- Add immutable `review_submission_events` before mutable review updates
- Preserve revision before/proposed JSON snapshots
- Proof asset relation and metadata
- Database-backed/Redis atomic counters and event timestamps

**Required tests**

- Review and revision portions of `ReviewWorkflowTest.php`, `ReviewRevisionWorkflowTest.php`
- Concurrent duplicate submissions
- Hidden reviews still block duplicates
- All validation boundaries and proof cleanup
- Edit limits and pending revision conflicts

**Completion criteria**

- Concurrent submissions produce exactly one review/page/user pair.
- Public review content and score never change while a revision is pending.
- Proof and revision cleanup work on all failure paths.

## Phase 5 - Anti-fraud, ratings, votes, and report queue

### Verified Laravel behavior (parity baseline)

`ReviewRiskScorer::assess` adds the configured points for each applicable, distinct signal. There is no score cap. The account-age flag and `score_weight` are recorded when the review is created: an account younger than 3 days is flagged and its rating weight is `0.25`; otherwise the weight is `1.00`.

| Signal | Points | Exact trigger |
|---|---:|---|
| `young_account` | 15 | `reviewer_is_new_account` was set at submission for an account younger than 3 days. |
| `page_burst` | 45 | At least 5 non-hidden reviews for the same page in the preceding 24 hours, including the review being assessed. |
| `new_account_burst` | 45 | At least 3 non-hidden reviews for the page in 24 hours whose authors were each younger than 24 hours when they reviewed. |
| `severe_unverified_proof` | 50 | Outcome is `scam` or `not_delivered`, and neither `proof_verified_at` nor `score_approved_at` is set. A proof file need not exist to trigger this. |
| `rating_outcome_mismatch` | 25 | Rating 5 with outcome `scam` or `not_delivered`, or rating 1 with outcome `as_expected`. |
| `near_duplicate` | 35 | Another user's non-hidden review from the last 30 days has at least 30 normalized characters and is identical after normalization or at least 90% similar. |
| `links_or_contact` | 20 | Body contains an HTTP/www URL, a domain-like string, an `@handle`, or an Iranian mobile number; Persian and Arabic numerals are normalized for phone detection. |
| `insulting_language` | 25 | Body contains any configured term: `احمق`, `بی‌شعور`, or `نادان`. |
| `short_severe_review` | 15 | Outcome is `scam` or `not_delivered` and trimmed body length is under 80 characters. |
| `rapid_account_reviews` | 60 | Same user has at least 3 non-hidden reviews in 10 minutes across at least 3 pages. |
| `extreme_rating_pattern` | 30 | User has at least 3 non-hidden reviews in total; every rating is identical and is either 1 or 5. There is no time window. |
| `shared_young_ip` | 30 | Optional signal, disabled by default: at least 3 distinct accounts with new-account reviews share an HMAC-SHA256 IP hash. The HMAC key is Laravel's app key. |

The evaluator's other boundaries are: hold threshold `>=30`; quarantine threshold `>=60`; duplicate lookback 30 days, similarity `>=0.90`, minimum normalized length 30; severe-review length `<80`; rapid reviews `>=3` in 10 minutes; extreme pattern `>=3` reviews and rating 1 or 5; shared-IP account count `>=3`. The 3-day new-reviewer age and 24-hour burst age are separate thresholds.

- Score below 30: published and included in page statistics.
- Score 30-59: published, but `held_from_score=true`, so it is excluded from the weighted rating/trust calculations.
- Score 60 or more: `pending`/quarantined and not public. It is also held from scoring.
- A recorded manual score approval (`score_approved_at`) bypasses automatic hold/quarantine on later assessments. Hidden status is retained. State transitions create `AdminAction` audit rows; burst triggers can rescore qualifying earlier reviews. Retroactive burst reevaluation is limited to non-hidden, unapproved new-account reviews without verified proof.
- Page average is `SUM(rating * score_weight) / SUM(score_weight)` over published reviews not held from score. The displayed review count includes published held reviews. The “as expected” percentage is likewise weighted; the problem percentage is its complement. Votes do not change the rating.
- New review submission limits are 5 per user per hour and, for accounts under 3 days, 2 per user per day. Those are separate from risk-score weights.

**Review votes and reply reactions**

- Review vote mutations accept `+1` or `-1`. A buyer must be at least 24 hours old, the review must be published, and the voter cannot be the review author or the owner of the claimed page. Email verification is not required. One mutable vote per user/review is enforced by a unique index; POST creates or changes it, DELETE removes it. Both actions count toward 30 mutations per user per hour.
- Laravel flags a review once if it has at least 10 dislikes updated in the last hour **or** if more than 50% of all currently stored votes are marked as from new accounts. This share has no minimum sample. The flag adds an audit action and prioritizes the review for administrators; it does not hide the review or affect the rating. The flag is sticky. Laravel marks voters younger than 24 hours as new, which conflicts with the 24-hour vote gate and makes this share signal effectively unreachable through ordinary voting.
- Review replies use one mutable `+1`/`-1` reaction per user/reply; selecting the same value removes it. The reply must be published and the user authenticated. Laravel does **not** require buyer role or 24-hour account age for reply reactions, and has no reply-reaction rate limit or suspicious-reaction detector. Preserve its distinct authorization rules, while applying the separately approved 30-mutations-per-user-per-hour limit.
- Helpful review ordering is the sum of all vote values, descending; ties fall back to newest timestamp and ID. Likes/dislikes are visible counts, not rating inputs.

**Reports**

- Laravel has a `Report` model (`review_id`, `user_id`, free-text `reason`, `status`, `admin_note`) and `open`, `resolved`, `dismissed` states. Admins can view the newest 20 open reports per page, resolve or dismiss them, add a note up to 1,000 characters, and optionally hide a review with a required reason. Hiding a review resolves all its other open reports. These actions are audited.
- There is no buyer-facing report route, request validator, or submission form. Existing rows can be migrated and moderated, but users currently cannot create reports through the Laravel UI. There is no report submission rate limit, duplicate constraint, reason taxonomy, or clustering logic. Phase 5 adds buyer report submission as a new feature: maximum 5 submissions per buyer per rolling 24 hours, one open report per reporter/review, and an admin-only cluster hint at 3 distinct reporters on a review in 24 hours. Cluster reporters count only if their accounts were older than 24 hours when they submitted. Reports and clusters never hide content automatically.

### Weaknesses and plausible abuse (assessment, not a bypass recipe)

- A determined reviewer can spread activity across aged accounts or vary otherwise similar content to reduce the effectiveness of age, burst, and text signals. Account age is not proof of purchase or identity; the 3-day score weight is only a partial mitigation.
- A seller account cannot submit reviews because store authorization is buyer-only. However, the review request does not explicitly reject the owner of a claimed page, and a separate buyer account is not linked to the seller identity. Cross-account seller self-reviews therefore remain possible.
- Absolute burst counts are blunt: legitimate attention spikes can trigger holds, while lower-volume or staggered manipulation can stay below the thresholds. Retroactive burst reevaluation only targets a subset of new-account reviews.
- Text similarity, contact detection, and the three-word insult list are easy to evade by paraphrasing or obfuscation and can also flag benign shared wording, contact context, or criticism. `similar_text` is not calibrated to PageCheck data and compares a broad candidate set.
- The weighted sum is explainable but manually chosen and uncalibrated; correlated signals can stack. A clean older fake account can have no age penalty and full rating weight.
- The 10-dislike alert only flags; it neither counters votes nor protects helpful ordering before the threshold. Votes can be changed, deleted, and the suspicious flag is sticky. The new-account share check has no sample floor and conflicts with the 24-hour vote gate.
- Reply reactions are less constrained than review votes and have no rate limit or abuse flag.
- Reports cannot be submitted by users at all. If submission is added without limits, duplicate reports or coordinated reporting could overwhelm moderators; report volume must never automatically hide a review.

### Recommended improvements (separate from Laravel behavior)

| Proposal | Incremental cost | False-positive risk / guard |
|---|---|---|
| Explicitly reject a review by the exact claimed-page owner; retain buyer-only authorization. Treat possible alternate-account links as an explainable signal, not proof. | Low engineering; no service cost. | Low for the exact owner check; medium-high for inferred account links. Never auto-ban on inferred linkage. |
| Keep the existing risk score and thresholds for parity, then evaluate thresholds against fixtures and demo cases. Add a configurable page-spike warning/hold based on both absolute volume and account-age mix; no automatic deletion. | Medium engineering; no service cost. | Medium-high during legitimate viral events; keep reason visible and allow manual release. |
| Keep review-vote eligibility at 24 hours, mark a separate under-3-day risk cohort, and require at least 5 current votes before applying the `>50%` new-account-share alert. Keep the 10 recent-dislike threshold. Add the same 30/hour per-user mutation limit to reply reactions. | Low-medium engineering; no service cost. | Low-medium; alerts only, never silently remove votes. |
| Add report reason choices, one open report per reporter/review, a 5-per-rolling-24-hour buyer limit, and a cluster hint at 3 distinct reporters/review in 24 hours, counting only accounts older than 24 hours at report time. Clusters prioritize moderation only; they do not prove abuse or hide content. | Medium engineering; PostgreSQL only. | Medium for clusters, low for same-user duplicate prevention; require moderator review. |
| Turnstile is excluded from Phase 5. Revisit it in Phase 9 only if demo/production abuse evidence warrants the external dependency. | No Phase 5 cost or provider dependency. | Avoids routine user friction and challenge false positives. |
| If shared-network abuse is demonstrated, enable short-retention HMAC IP clustering. Do not add device fingerprinting or use network matches as a sole decision. | Medium engineering and privacy documentation; no separate database service. | Medium because households, campuses, and mobile carriers share IPs. |

Disposable-email blocklists and device fingerprinting are **not** proposed for Phase 5: maintenance/privacy cost is disproportionate, false positives are high, and neither establishes fraud.

### Phase 5 implementation plan

**Features to implement**

1. Port the scorer as a deterministic, versioned TypeScript evaluator with every Laravel signal, weight, threshold, Persian reason label, and state transition above. Normalize Persian Yeh/Kaf, half-space, and Persian/Arabic digits before duplicate and insult checks; this is a deliberate normalization improvement over Laravel. Preserve the stored new-account `score_weight`; keep voting separate from rating calculation.
2. Score review contents and proposed revision snapshots independently. Backfill all Phase 4 pending reviews and pending edit revisions in idempotent batches. Evaluate each review at its original `created_at` and each revision at its submission `created_at`; temporal queries must not include later records. Scope review backfill to Phase 4 submission events and revisions with `status=pending`; do not edit the source Laravel database or any production database.
3. Keep the public current review unchanged while a revision is pending. Store the revision's risk score/reasons/version/time against its proposed snapshot; risk scoring alone does not approve or reject the revision.
4. Preserve manual decisions during rescore: never unhide a hidden review, clear its reason, undo `score_approved_at`, or change a human decision recorded in `AdminAction`. Recompute risk metadata separately; only apply automatic state transitions to still-pending Phase 4 reviews with no manual override. Lock rows and make reruns safe.
5. Match review vote eligibility, values, mutability, 30/hour limit, helpful sort, and sticky suspicious-vote behavior. Use the under-3-day cohort and minimum sample of 5 for the share alert; retain the 10-dislike/one-hour trigger. Apply a 30/hour limit to reply-reaction mutations without changing their Laravel role/age eligibility.
6. Add buyer-facing report submission as a new feature, retain existing imported `Report` rows, validate a reason category, enforce 5 reports per rolling 24 hours and one open report per reporter/review, and display a cluster hint at 3 distinct reporters older than 24 hours in the last 24 hours. Add admin resolve/dismiss auditing; no cluster auto-hides content.
7. Before Phase 7, provide a small, admin-only interim moderation queue for score-held/quarantined reviews, pending revisions, and open reports. It must support reasoned manual hide, an audited distinct “approve for score” action that sets `score_approved_at`, revision approve/reject, and report resolve/dismiss, with every decision audited. Phase 7 can expand the admin experience; moderation must not be blocked until then. Proof verification waits for working Phase 7 private storage.
8. Apply changes only through new Prisma migrations. Tests that write to PostgreSQL run only on a disposable Neon child branch, which is deleted and verified absent after the run.

**Laravel files and logic to reference**

- `app/Support/ReviewRiskScorer.php`, `ReviewScoreHoldEvaluator.php`, `config/integrity.php`
- `app/Models/Review.php`, `Page.php`, `ReviewVote.php`, `ReviewReplyVote.php`, `Report.php`, `AdminAction.php`
- `app/Http/Controllers/ReviewController.php`, `PageController.php`, `ReviewVoteController.php`, `ReviewReplyReactionController.php`, `AdminController.php`
- `app/Http/Requests/StoreReviewRequest.php`, `ReviewVoteRequest.php`, `ToggleReviewReplyReactionRequest.php`, `Admin/ReportActionRequest.php`
- `routes/web.php`; `tests/Unit/ReviewRiskScorerTest.php`; `tests/Feature/ReviewRiskWorkflowTest.php`, `ReviewVoteWorkflowTest.php`, `AdminToolsTest.php`, `PageProfileTest.php`

**Expected Next.js files/components**

- `src/lib/risk/signals.ts`, `evaluate.ts`, `rescore-pending.ts`, and localized risk labels/config
- `src/features/ratings/vote.ts`, `src/features/moderation/report.ts`, and report-cluster query helper
- CSRF-protected review-vote, reply-reaction, report, and admin moderation route handlers
- Buyer report form; review/reply vote controls; a narrowly scoped interim admin risk/report/revision queue
- Integration fixtures for every reason code, score boundary, manual override, and historical pending record

**Database changes**

- Reuse existing review risk fields, `ReviewSubmissionEvent`, votes, reports, `RateLimitWindow`, and `AdminAction`.
- Add nullable risk score/reason/version/assessment-time fields to `ReviewRevision`; add score version and assessment time to `Review` so old assessments remain explainable.
- Add nullable validated report reason code while retaining the legacy `reason` text and all existing statuses/rows.
- Add database checks for vote values `-1` or `1` only after a read-only invalid-value scan; if legacy conflicts exist, preserve them and stop for review instead of deleting or rewriting records. Add a partial unique constraint for one open report per `(review_id,user_id)` only after a read-only duplicate preflight; if legacy conflicts exist, preserve them and use a transactional application guard instead.
- Keep shared-IP scoring disabled; do not add IP clustering or Turnstile in Phase 5. Revisit Turnstile only in Phase 9.

**Required tests**

- Golden Laravel fixtures for all 12 signals, approved Persian normalization, individual points, additive scores, and scores at 29/30/59/60.
- 3-day versus 24-hour account boundaries; 5/hour and 2/day review limits; new-account weight `0.25`.
- Page/new-account bursts, retroactive reevaluation eligibility, proof verified/unverified, manual score approval, hidden state, and audit behavior.
- Weighted page average, held/public visibility, trust percentages, helpful ordering, and proof that votes never affect ratings.
- Review vote and reply-reaction permissions/limits/unique mutation behavior, alert boundaries (10 dislikes, 5-vote minimum, and strictly more than 50% share), and no automatic content removal.
- Report authorization, reason validation, one-open-per-reporter duplicate behavior, 5/24-hour rate limit, cluster-only hint (3 eligible reporters), resolve/dismiss/hide audit, and IDOR/CSRF denial.
- Backfill dry-run/counts, repeated-run idempotency, proposed-revision scoring without changing current review, and manual-decision preservation.
- No Turnstile integration or provider credentials in Phase 5 tests.

**Completion criteria**

- Matching Laravel fixtures produce the same risk codes, numeric score, hold/quarantine state, weighted rating, and vote ordering, except for the documented Persian normalization and approved vote-alert improvements.
- Every Phase 4 pending review and pending edit revision is assessed exactly once per scoring version; rerunning does not duplicate records or overwrite human decisions.
- Review creation, revision, votes, reports, and interim moderation enforce server-side roles, ownership, banned-session restrictions, CSRF, validation, and rate limits.
- No report cluster or suspicious-vote flag hides/deletes content automatically; a human action and reason are required.
- Interim admin moderation is usable before Phase 7, and all writes/tests use only the disposable branch.

## Phase 6 - Seller claims, replies, and support

**Exact features**

- Seller registration/pending claim conflict rules
- Per-claim, 24-character random verification code, single-use and expiring after seven days; sellers can regenerate a pending claim code
- Persian Instagram DM and Telegram profile-description instructions, including a copy action and admin Instagram link
- Admin claim queue displays the code and claimed-profile link; approval requires explicit confirmation that the code matches and came from the claimed handle, with an audit record
- A PostgreSQL partial unique index allows only one pending or approved claim per platform/handle
- Claim approval/rejection/revoke and owned-page replies once per published review
- Buyer/seller support tickets and threads, categories/context links, 5 tickets/hour and 20 messages/hour
- Read timestamps, unread counts, closed-ticket reopen on user reply, admin close/reopen, owner-only access
- Banned read-only support behavior; restricted support reads never change read markers

**Laravel files/logic**

- `SellerDashboardController.php`
- `SupportController.php`, `AdminSupportController.php`
- `SupportRateLimiter.php`
- `SupportTicketPolicy.php`
- `StoreSupportTicketRequest.php`, `StoreSupportMessageRequest.php`
- `PageClaim.php`, `SupportTicket.php`, `SupportMessage.php`, `ReviewReply.php`
- `SupportWorkflowTest.php`, seller sections in `RoleAccessTest.php`

**Expected new files/components**

- Seller dashboard and claim status components
- Support list/create/thread and admin inbox components
- Atomic reply/claim/support transactions
- Owner and admin support authorization helpers

**Database changes**

- Add nullable claim verification code, expiry, and used-at fields through a new Prisma migration
- Add a partial unique active-claim index after a read-only duplicate-data preflight. Prisma 6.19 cannot represent partial indexes in `schema.prisma`, so retain this constraint as explicit SQL in the migration and verify it directly in PostgreSQL.
- Preserve all support context set-null FKs
- One reply/review unique constraint
- Support indexes and rate-limit event table/counters

**Documented deviation from Laravel**

Laravel creates pending claims without proving page ownership. PageCheck instead requires the seller to publish/send a random code from the claimed profile, then an admin must confirm both the code and its source before approval. The code is retained only while the claim is pending, expires after seven days, and is consumed/cleared on approval. The admin Instagram username is configured with `PAGECHECK_ADMIN_INSTAGRAM_USERNAME`.

**Required tests**

- Claim normalization/conflict/approval/revoke
- Seller ownership, published-only reply, and duplicate reply denial
- Ticket owner isolation and context ownership
- Rate limits, read markers, close/reopen behavior
- Banned support read-only behavior

**Completion criteria**

- Seller cannot act outside a current approved claim.
- Support and seller mutations are atomic and IDOR-safe.
- Existing support/read-state and ticket records import correctly.

## Phase 7 - Admin tools, proof storage, audit, and email

**Exact features**

- Admin dashboard counters/recent records
- User search/detail, ban/unban with required reasons
- Page/claim management and display-handle edits
- Review/revision/report/support/log moderation
- Hide/restore reviews/replies, proof verify/release score, private proof delivery
- Complete audit action and no automatic deletion
- Transactional verification/reset mail, send throttles, delivery/bounce handling

**Approved Phase 7 implementation decisions**

- Proofs use private Vercel Blob, with a 4 MiB file limit and a 4.5 MiB multipart request limit. The server verifies JPEG, PNG, WebP, or PDF content, stores checksums and image dimensions, and streams proofs through an authenticated route to the uploader or an admin; public Blob URLs are never returned.
- Upload alone does not affect risk scoring. Only audited admin verification marks proof verified and triggers reevaluation. A pending revision's proposed proof is visible to admins and is verified after that revision is approved.
- Email uses the existing transport interface and development transport, with Gmail SMTP selected only when both `SMTP_USER` and `SMTP_APP_PASSWORD` are configured. `PUBLIC_APP_URL` controls message links. Password-reset delivery/configuration failures keep the same generic response, log no address or token, and revoke an undelivered token.
- No SMTP credentials are used by tests and tests do not send real mail. Bounce webhooks and a dedicated email-event table are deferred until an email provider/domain with delivery events is selected; failures are reported through sanitized server logs.

**Laravel files/logic**

- `AdminController.php`, `AdminReviewRevisionController.php`, `AdminSupportController.php`
- `AdminToolsTest.php`, `ReviewRevisionWorkflowTest.php`
- `resources/views/admin/**`

**Expected new files/components**

- `src/features/admin/**`
- `src/lib/storage/proof.ts`, authenticated private-proof route
- `src/lib/mail/transport.ts` and message templates
- `src/lib/audit.ts`
- Admin table/filter/pagination components

**Database changes**

- `proof_assets` with key, MIME, byte size, SHA-256, dimensions, uploader, verification/scan state
- Preserve and expand `admin_actions`; no email-event table unless the selected provider exposes delivery events

**Required tests**

- All AdminTools tests
- Proof MIME/size/checksum, private access authorization, and upload-without-score-change
- Hide/restore/revision/claim/report/support audit consistency
- Email transport mocks, generic password-reset delivery failure, token revocation, and resend/reset throttles

**Completion criteria**

- Private proof cannot be accessed by guest, buyer, seller, or wrong admin route.
- Every moderation mutation writes an exact audit/action record.
- Verification/reset delivery works in preview when the approved SMTP transport is configured; tests never send real email.

## Phase 8 - Data migration and cutover rehearsal

**Exact features**

- Freeze writes and export SQLite after applying the pending risk migration to a copy.
- Migrate all user/password/page/claim/review/revision/vote/reply/report/support/audit/session records and proof files.
- Preserve timestamps and integer IDs.
- Upload proof files to object storage with checksum verification.
- Dry-run, diff, rollback, and final cutover scripts.

**Laravel files/logic**

- Live SQLite and `/storage/app`
- Every migration and model relation
- `2026_12_16_124145_add_review_risk_scoring_fields_to_reviews_table.php`
- `config/integrity.php`

**Expected new files/components**

- `scripts/migration/export-sqlite.ts`
- `scripts/migration/import-postgres.ts`
- `scripts/migration/migrate-proofs.ts`
- `scripts/migration/validate.ts`
- `scripts/migration/rollback.ts`
- Cutover runbook

**Database changes**

- Seed migrated IDs and preserve existing sequences above imported max IDs
- Create review submission events from current review created timestamps when source data lacks an immutable event
- Backfill IP hash as null; never invent IP history
- Backfill verification for risk fields on existing rows: 0 score, empty reason codes, no new state change unless source state already matches

**Required tests**

- Full fixture dry run and three rehearsals
- Table counts, FK orphan scan, duplicate scan, checksum scan
- Password-login smoke test for multiple accounts
- Weighted score trust recalculation
- Proof object count/checksum/dimension/MIME scan
- Session and reset-token migration policy test
- Rollback restores PostgreSQL snapshot and DNS/object read state

**Completion criteria**

- Zero unexplained row/object loss or ID/FK mismatch.
- Existing admin/buyer/seller workflows pass against imported production-like data.
- A second rehearsal has no manual repair after validation passes.

## Phase 9 - Deployment hardening and acceptance

**Exact features**

- Vercel Preview/Production deployment, connection pooling, region alignment, environment secret inventory, CSP/security headers, secure cookies, origin checks, rate limiting, observability, error monitoring, and backup policy.
- Dual-read-only verification of Laravel and Next.js on identical data.
- Cutover, monitoring, rollback window, and post-cutover smoke tests.

**Laravel files/logic**

- Full route inventory and PHPUnit suite
- Existing Blade UI as visual/reference baseline
- Laravel logs/config for known rate limits and email settings

**Expected new files/components**

- `vercel.json`, Next config/security headers
- Sentry-compatible error integration
- Health/readiness and migration-status routes
- Playwright acceptance suite
- Runbook and environment inventory

**Database changes**

- Production backup schedule
- Constraint validation and `ANALYZE`
- Retention policy for abuse/IP/device events and email logs

**Required tests**

- Full unit/server/browser suites
- Route and API parity matrix
- CSRF/IDOR/rate-limit/security header tests
- Mobile/desktop and RTL visual snapshots
- Performance smoke tests for home/page/admin/support
- Production secret and sender verification

**Completion criteria**

- Laravel and Next.js acceptance fixture results match.
- No unhandled server action/API route bypasses authorization or limits.
- Cutover rollback can complete within the documented window.

## Global acceptance test matrix

1. **Auth**
   - Buyer/seller/admin registration and login/logout.
   - Password reset and verification delivery, expiry, throttle, single use.
   - Existing BCrypt password and role data remain valid.
   - Ban blocks mutations and preserves support read-only access.

2. **Pages and reviews**
   - Search and route normalization across all platforms and URL forms.
   - Published average, trust bar, held indicator, newest/helpful sorting.
   - Duplicate lifetime review, hidden review retention, 5/hour, and new-account 2/day.
   - Rating/outcome/body/amount/purchase/proof validation.

3. **Revision and seller**
   - Public snapshot unchanged during pending edit.
   - Approval/rejection/limits/proof reset/risk reevaluation.
   - Seller claim and once-per-review reply ownership rules.

4. **Anti-fraud**
   - Every risk signal and Laravel threshold.
   - Held/quarantined/hidden visibility.
   - Verified proof and approved edits recalculate state.
   - Review votes are mutable/unique, limited to 30 mutations per user per hour, and suspicious patterns are flagged without auto-hiding content.
   - Reply reactions are mutable/unique and follow their distinct Laravel authorization rules; any added abuse limit is explicitly documented as a Phase 5 improvement.
   - Report submission is available and clusterable.

5. **Admin**
   - All admin lists/filter/pagination and action reasons.
   - Ban, claim, hide/restore, proof verification, revision, report, support, and log workflows.
   - Every audited mutation and self/role denial.

6. **Support**
   - Owner-only create/view/reply and context IDOR.
   - Ticket/message limits, read markers, close/reopen.

7. **Data**
   - 100% accepted row counts, no FK orphans, no constraint violations.
   - Password, timestamps, snapshots, proof checksums and private access.
   - Existing live count baseline: 17 users, 5 pages, 1 pending claim, 13 reviews, 1 revision, 3 review votes, 1 seller reply, 1 reply reaction, 1 report, 1 support ticket, 3 support messages, 1 audit action.

8. **Operations**
   - Preview and production secret separation.
   - Proof and mail delivery in preview.
   - Atomic deploy, health check, rollback, and backup restore.


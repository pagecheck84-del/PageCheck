# PAGECHECK — Complete Technical Audit and Next.js Rebuild Blueprint

**Audit date:** 2026-12-16  
**Existing repository:** `/home/mehrshad/Desktop/project/pagecheck`  
**Target:** Next.js, React, and TypeScript on Vercel  
**Report status:** Evidence-based source and live-database audit

> This document describes only functionality found in the existing project. Proposed functionality is clearly marked as “Recommended” or “Target”.

## Document conventions

- **Implemented**: confirmed by routes, source code, migrations, UI, and/or tests.
- **Partially implemented**: model/admin support exists but a complete user workflow is absent.
- **Missing**: no implementation found.
- **Source-pending**: exists in migration/controller/model source but absent from the live SQLite schema or otherwise not executed.
- Paths below are repository-relative and absolute paths are used only where explicitly helpful.

---

# 1. Executive summary

PageCheck is a Persian RTL Laravel 13 application for publishing buyer experiences about Instagram, Telegram, and Basalam profiles or pages. It has three roles: buyer, seller, and administrator. Buyers submit one lifetime review per page, sellers can claim pages and reply once to published reviews, and administrators manage users, claims, reviews, reports, revisions, support, proof, and audit logs.

The application is server-rendered Blade plus Alpine/Vite-enhanced JavaScript, not a separate React frontend. It uses SQLite, database-backed sessions/cache/jobs, local private/public filesystem-style storage, and log-based email in the checked configuration.

The live SQLite database inspected on 2026-12-16 contains 17 users, 5 pages, 1 pending claim, 13 reviews, 1 revision, 3 review votes, 1 seller reply, 1 reply reaction, 1 report, 1 support ticket, 3 support messages, and 1 audit action. The live database has 16 core/infrastructure tables plus framework tables.

### Important discrepancies

1. The source migration `2026_12_16_124145_add_review_risk_scoring_fields_to_reviews_table.php` is **not applied** in the live database. It adds `risk_score`, `risk_reason_codes`, and `risk_ip_hash`. Source code references these fields, so the current checkout is migration-incomplete.
2. The report model and admin report actions exist, but the pasted and live route inventory contains no buyer-facing report submission route. Report submission remains partially implemented/missing.
3. The email configuration defaults to `MAIL_MAILER=log`; registration and password-reset email **flows exist**, but production delivery is not configured.
4. Review proof is stored privately on the `local` disk, but the migration/source suggests private storage and local SQLite data is not suitable for Vercel.
5. The `banned_at` middleware preserves read-only access to support index/thread GET routes; all other protected GET/POST requests force logout.

---

# 2. Project discovery and architecture

## 2.1 Framework and versions

| Area | Existing implementation | Evidence |
|---|---|---|
| Backend framework | Laravel 13.17 | `composer.json:4-14` |
| PHP | ^8.3 | `composer.json:5` |
| Frontend build | Vite 8 with Laravel Vite plugin 3.1 | `package.json:5-18` |
| CSS | Tailwind CSS 3.1 mixed with Tailwind Vite 4 package | `package.json:9-16`, `tailwind.config.js`, `vite.config.js` |
| JavaScript | Alpine.js 3.4.2 and Blade scripts | `package.json:9-16`, `resources/views/` |
| Template engine | Blade | `resources/views/**/*.blade.php` |
| Authentication scaffold | Laravel Breeze 2.4 | `composer.json:11` |
| Tests | PHPUnit 12.5.12 | `composer.json:12` |
| Database | SQLite | `.env.example:25`, `config/database.php` |
| Queue/cache/session | Database-backed | `.env.example:32-39` |
| Email | Log mailer by default | `.env.example:49-58` |

The installed versions should be treated as the current runtime truth, but the JSON and PHP manifests remain the source of truth for package changes.

## 2.2 Backend architecture

Laravel follows MVC conventions:

- Entry point: `public/index.php`
- Bootstrap: `bootstrap/app.php`
- Routes: `routes/web.php`, `routes/auth.php`
- HTTP controllers: `app/Http/Controllers/`
- Form requests: `app/Http/Requests/`
- Middleware: `app/Http/Middleware/`
- Domain models: `app/Models/`
- Enums: `app/Enums/`
- Services/helpers: `app/Support/`
- Policies: `app/Policies/`
- Blade layouts/views: `resources/views/`
- Eloquent migrations: `database/migrations/`

Communication flow:

```mermaid
flowchart LR
    Browser --> Nginx[PHP web server / public/index.php]
    Nginx --> Router[Laravel route definitions]
    Router --> Middleware[Auth, role, ban checks]
    Middleware --> Controller
    Controller --> FormRequest[Validation]
    Controller --> Eloquent
    Eloquent --> SQLite[(SQLite)]
    Controller --> Storage[(Local storage)]
    Controller --> Blade
    Blade --> Browser
```

## 2.3 Frontend architecture

The frontend is server-rendered Blade with:

- A site layout for public pages
- An application layout for authenticated pages
- A guest layout for authentication screens
- Shared components under `resources/views/components/`
- Admin partial navigation
- Alpine.js used by dropdown/modal/navigation behavior
- Vite assets from `resources/css/app.css` and `resources/js/app.js`

No React, SPA, API JSON layer, or separate frontend application is implemented.

## 2.4 External integrations

| Integration | Status | Evidence |
|---|---|---|
| Email delivery | Built-in Laravel mailer configured as `log` locally | `.env.example:49-58` |
| Object storage/CDN | Not implemented | Proof uses `Storage::disk('local')` |
| SMS | None found | Search of source/manifests |
| CAPTCHA/Turnstile | None found | No package/config/route evidence |
| Payment | None found | No fields, routes, or providers |
| External review providers | None found | No provider SDK/config |
| Google/Telegram/Facebook OAuth | Not implemented | Breeze password auth only |

## 2.5 Implemented versus documentation

- `PROGRESS.md` states completed review and support behavior; source and tests generally match, except it also notes the risk migration as pending.
- `PROJECT_BRIEF.md` and `README.md` may describe broader intent; implementation must be based on routes/models/controllers rather than prose.
- No report-submission route exists even though report model/admin actions exist.

---

# 3. Complete feature inventory

## 3.1 Public home and page search

| Field | Detail |
|---|---|
| Name | Home, platform search, page discovery |
| Purpose | Search or enter a social profile and navigate to its public PageCheck profile |
| Access | Guest, buyer, seller, admin |
| Workflow | Open `/`; enter or submit handle/platform information; Laravel resolves/creates or routes to a page according to implemented logic |
| Frontend | `resources/views/home.blade.php`, `resources/views/layouts/site.blade.php` |
| Backend | `HomeController`, `PageController`, `HandleNormalizer` |
| Database | Reads `pages`; possibly creates Page rows through home action |
| Validation | Platform enum and normalized handle rules |
| Authorization | Public |
| Status | Implemented |

The exact home behavior should be verified in `app/Http/Controllers/HomeController.php` and the home Blade view before migration, because handle normalization is a compatibility-critical function.

## 3.2 Public page profile

- **Route:** `GET /pages/{platform}/{handle}`
- **Access:** everyone
- **Purpose:** show published review content, aggregate score, outcome trust bar, review sort, held-review indicator, seller reply, and reactions.
- **Backend:** `PageController::show`, `Page::publishedReviewStats`
- **Query behavior:** only `ReviewStatus::Published` is public. Held reviews are published but excluded from weighted score aggregates.
- **Sorting:** newest or helpful. Helpful uses `SUM(review_votes.value)`; likes are +1, dislikes are -1.
- **Score:** weighted average `SUM(rating * score_weight) / SUM(score_weight)`, excluding held reviews.
- **Outcome bar:** weight of `as_expected` divided by all scored weight.
- **Guest behavior:** counts are visible; login links can be shown for voting.
- **Status:** implemented.

## 3.3 Buyer registration

- **Routes:** `GET /register`, `POST /register`
- **Fields:** name, lowercase email, password, password confirmation
- **Backend:** `RegisteredUserController::store`
- **Password:** Laravel validation defaults, hashed through model cast
- **Role:** forced to `buyer`; role is not mass assigned
- **Postcondition:** event `Registered`, login, redirect to `/my-reviews`
- **Email verification:** registration dispatches Laravel's verification notification through the scaffold event; the route exists but delivery depends on mail configuration
- **Status:** implemented

## 3.4 Seller registration and claim request

- **Routes:** `GET /register/seller`, `POST /register/seller`
- **Fields:** name, lowercase email, password, confirmation, platform, handle
- **Normalizers:** Instagram, Telegram, and Basalam handle parsing
- **Conflict rules:** pending claim or already claimed page makes handle unavailable
- **Transaction:** creates seller user and pending `page_claim`
- **Postcondition:** login and redirect to seller dashboard
- **Status:** implemented

## 3.5 Login and logout

- **Login:** email/password, optional remember-me field depending Blade form
- **Middleware:** guest
- **Session:** regenerates session ID
- **Rate limit:** Laravel `LoginRequest` throttle
- **Redirect:** intended URL or role dashboard
- **Logout:** guards web logout, invalidates session, regenerates CSRF token
- **Status:** implemented

## 3.6 Password reset

- **Forgot route:** `/forgot-password`
- **Reset route:** `/reset-password/{token}`
- **Backend:** Laravel Breeze password-broker controllers
- **Token:** password_reset_tokens table, hashed token use depending Laravel implementation
- **Delivery:** log mailer unless SMTP or provider is configured
- **Status:** flow implemented; production delivery unverified

## 3.7 Email verification

- **Notice:** `/verify-email`
- **Signed route:** `/verify-email/{id}/{hash}`, throttle 6/min
- **Resend:** `/email/verification-notification`
- **Status:** Laravel flow implemented
- **Gap:** no route/access test in inspected source ensures every protected feature requires verification. `EnsureEmailIsVerified` is not currently declared in the route inventory.

## 3.8 Buyer review submission

- **Routes:** create and store
- **Fields:** rating 1-5, outcome enum, body max 5000, amount nullable integer 0-4294967295, purchase date nullable, proof JPEG/PNG/WebP max 4 MB
- **Lifetime duplicate prevention:** application check + `unique(user_id, page_id)`
- **Submission limit:** 5 reviews per hour per user
- **New-account cap:** 2 reviews per day for the first configurable 3 days
- **Score weight:** 0.25 for new account, otherwise 1
- **Proof:** stored in `storage/app/reviews` on `local` disk
- **Risk scoring:** calculated after creation
- **States:** published, published-held, pending/quarantined
- **Status:** implemented

## 3.9 Review edits

- **Routes:** `GET /my-reviews/{review}/edit`, `PATCH /my-reviews/{review}`
- **Eligibility:** author buyer, not hidden, no pending revision
- **Behavior:** creates a proposed revision, not direct public edit
- **Limits:** 3 revisions per review in 30 days and 5 per user per day
- **Proof replacement/removal:** proposed in snapshot
- **Approval:** public review and score remain unchanged until admin approves
- **Status:** implemented

## 3.10 Review revisions and moderation

- **Admin routes:** list, approve, reject, revision proof
- **Approval:** applies proposed fields, sets `edited_at`, rechecks proof/risk, updates score hold/quarantine
- **Proof:** newly uploaded/changed proof becomes unverified until admin verification
- **Reject:** stores admin note visible to author
- **Status:** implemented

## 3.11 Review reactions/votes

- **Routes:** post/delete `/reviews/{review}/votes`
- **Access:** auth buyer, age >24 hours, not owner of claimed page
- **Vote values:** 1 like, -1 dislike
- **Storage:** one mutable row per `(review_id,user_id)`
- **Remove:** deletes row
- **Limit:** 30 mutations per hour
- **Suspicious pattern:** 10 dislikes/hour or >50% new-account vote share, configurable
- **Effect:** public counts and helpful sorting only; no review score effect
- **Status:** implemented

## 3.12 Seller replies

- **Route:** `POST /seller/reviews/{review}/replies`
- **Eligibility:** seller role, owns claimed page, published review, no existing reply
- **Limit:** one seller reply per review, enforced by `unique(review_id)`
- **Validation:** body required, max 2000
- **Reply reactions:** separate like/dislike system
- **Status:** implemented

## 3.13 Seller reply reactions

- **Route:** `POST /review-replies/{reply}/reactions`
- **Access:** same authenticated restrictions pattern as review votes
- **Storage:** `review_reply_votes` unique `(review_reply_id,user_id)`
- **Effect:** mutable like/dislike public counts
- **Status:** implemented

## 3.14 Buyer/seller support tickets

- **Create/list/thread routes:** `/support`, `/support/create`, `/support/{ticket}`, `/support/{ticket}/messages`
- **Categories:** inspect `app/Enums/SupportTicketCategory.php`
- **Context links:** review, page, or claim
- **Validation:** subject, category, body, and context ownership
- **Rate limits:** 5 tickets/hour and 20 messages/hour from `SupportRateLimiter`
- **Read markers:** admin messages marked read when ticket opened
- **Closed ticket:** user reply reopens ticket
- **Direct buyer-seller messaging:** not available
- **Status:** implemented

## 3.15 Admin dashboard

- **Route:** `/admin`
- **Counters:** users, buyers, sellers, pages, reviews, hidden reviews, open reports, pending claims, open support tickets
- **Recent lists:** reviews, reports, pending claims
- **Status:** implemented

## 3.16 Admin users

- Search, role/status filters, pagination
- User detail: reviews, reports, moderation history
- Ban/unban: reason required
- Ban invalidates `remember_token` and subsequent middleware logout
- Admin cannot ban self or another admin
- **Status:** implemented

## 3.17 Admin pages and claims

- Page search and claim-status filter
- Display-casing edit
- Approve/reject/revoke seller claim
- Claim approval sets `pages.claimed_by`
- **Status:** implemented

## 3.18 Admin review moderation

- Filter by page/outcome/rating/status/reported/held/suspicious-votes/date/text
- Hide/restore
- Hide reason and audit action
- Hide seller reply
- Verify proof and release held score
- Private proof route
- **Status:** implemented

## 3.19 Admin revisions

- List pending revisions
- Side-by-side snapshots and proof comparison
- Approve/reject
- Admin note/rejection reason
- **Status:** implemented

## 3.20 Admin reports

- **Admin list:** `/admin/reports`
- Resolve/dismiss with optional note
- Resolve can hide target review
- Report submission route: missing
- **Status:** partially implemented

## 3.21 Admin support

- Search/filter inbox
- Open/close/reopen
- Admin reply
- unread indicators
- audit entries
- **Status:** implemented

## 3.22 Audit log

- `admin_actions` stores admin_id, action, target type/id, reason, timestamp
- Automated suspicious-vote/risk actions use `admin_id = null`
- Read-only paginated admin view
- **Status:** implemented

---

# 4. Complete database documentation

## 4.1 Live database facts

The live database is `/home/mehrshad/Desktop/project/pagecheck/database/database.sqlite`. It was inspected with SQLite schema metadata. In the live database:

- `risk_score`, `risk_reason_codes`, and `risk_ip_hash` do not exist.
- Migration `2026_12_16_124145` is absent from the `migrations` table.
- The pending migration must be applied before risk-scoring source code can operate against the live database reliably.

## 4.2 Tables

### users

| Column | Type | Null | Default/constraint |
|---|---|---|---|
| id | integer | no | primary key, auto increment |
| name | varchar | no |  |
| email | varchar | no | unique |
| email_verified_at | datetime | yes |  |
| password | varchar | no | Bcrypt/hashed Laravel password |
| remember_token | varchar | yes |  |
| created_at | datetime | yes |  |
| updated_at | datetime | yes |  |
| role | varchar | no | `buyer` |
| banned_at | datetime | yes |  |
| ban_reason | text | yes |  |

Relationships: has many reviews, replies, reports, support tickets/messages, page claims, claimed pages; review vote/revision records.

### pages

| Column | Type | Null | Default/constraint |
|---|---|---|---|
| id | integer | no | PK |
| platform | varchar | no | enum-like: instagram/telegram/basalam |
| handle | varchar | no | display casing |
| handle_key | varchar | no | lowercase normalized key |
| category | varchar | yes |  |
| claimed_by | integer | yes | FK users.id, set null |
| timestamps | datetime | yes |  |

Unique: `(platform, handle_key)`. Relationships: reviews, claimedBy.

### page_claims

| Column | Type | Null | Constraint |
|---|---|---|---|
| id | integer | no | PK |
| user_id | integer | no | FK users.id cascade |
| platform | varchar | no | enum-like |
| handle | varchar | no | display casing |
| handle_key | varchar | no | normalized |
| status | varchar | no | default `pending` |
| timestamps |  | yes |  |

Index: `(platform, handle_key, status)`. No unique constraint prevents duplicate historical claims.

### reviews

| Column | Type | Null | Default/constraint |
|---|---|---|---|
| id | integer | no | PK |
| user_id | integer | no | FK users cascade |
| page_id | integer | no | FK pages cascade |
| rating | integer | no | 1-5 application validation |
| outcome | varchar | no | enum-like |
| body | text | no | max 5000 app validation |
| amount | integer | yes | 0-4294967295 app validation |
| purchased_at | date | yes |  |
| proof_path | varchar | yes | private local storage key |
| status | varchar | no | `published` |
| hidden_reason | varchar | yes |  |
| score_weight | numeric | no | default 1 |
| reviewer_is_new_account | boolean | no | default false |
| held_from_score | boolean | no | default false |
| score_hold_reasons | json/text | yes | JSON array |
| proof_verified_at | datetime | yes |  |
| score_approved_at | datetime | yes |  |
| edited_at | datetime | yes |  |
| suspicious_votes_flagged_at | datetime | yes |  |
| timestamps | datetime | yes |  |

Unique: `(user_id,page_id)`. Indexes: page/status, page/created, user/created. Pending source-only risk columns: `risk_score`, `risk_reason_codes`, `risk_ip_hash`.

### review_revisions

Stores immutable before and proposed JSON snapshots; status pending/approved/rejected. Unique pending `pending_review_id`, plus revision indexes. FK review/user cascade and admin set null.

### review_votes

Unique `(review_id,user_id)`, value +1/-1, new-account marker. Cascades on review/user.

### review_replies

Unique `review_id`; one seller reply per review. FK review/user cascade.

### review_reply_votes

Unique `(review_reply_id,user_id)` and value indexes.

### reports

review/user cascade; reason string, status open/resolved/dismissed enum-like, admin_note.

### support_tickets

owner, category/status, optional review/page/claim links, `last_message_at`. Foreign keys set null for optional contextual records and cascade on owner.

### support_messages

ticket/sender, body, is_admin, read_at.

### admin_actions

Admin id nullable for automated actions, action, target type/id, reason, timestamp. Target rows are not foreign keyed due to polymorphic behavior.

### sessions, cache, cache_locks, jobs, failed_jobs, job_batches, password_reset_tokens

Laravel infrastructure. Sessions use DB and include user, IP, user-agent, payload, last activity. Password reset token primary key is email.

## 4.3 Enum-like fields

| Table/column | Values |
|---|---|
| users.role | buyer, seller, admin |
| pages.platform | instagram, telegram, basalam |
| page_claims.platform | instagram, telegram, basalam |
| reviews.outcome | as_expected, different_from_photos, late, not_delivered, scam |
| reviews.status | published, pending, hidden |
| review_revisions.status | pending, approved, rejected |
| reports.status | open, resolved, dismissed |
| support_tickets.status | open, closed |
| support_tickets.category | inspect `SupportTicketCategory.php` |

## 4.4 Mermaid ERD

```mermaid
erDiagram
    USERS ||--o{ PAGES : "claims (claimed_by)"
    USERS ||--o{ PAGE_CLAIMS : submits
    USERS ||--o{ REVIEWS : writes
    PAGES ||--o{ REVIEWS : receives
    USERS ||--o{ REVIEW_VOTES : casts
    REVIEWS ||--o{ REVIEW_VOTES : has
    REVIEWS ||--o{ REVIEW_REVISIONS : has
    USERS ||--o{ REVIEW_REVISIONS : proposes
    USERS o|--o{ REVIEW_REVISIONS : "decides"
    REVIEWS ||--o| REVIEW_REPLIES : "one owner reply"
    USERS ||--o{ REVIEW_REPLIES : writes
    REVIEW_REPLIES ||--o{ REVIEW_REPLY_VOTES : receives
    USERS ||--o{ REVIEW_REPLY_VOTES : casts
    USERS ||--o{ REPORTS : submits
    REVIEWS ||--o{ REPORTS : reported
    USERS ||--o{ SUPPORT_TICKET : opens
    SUPPORT_TICKET ||--o{ SUPPORT_MESSAGES : contains
    USERS ||--o{ SUPPORT_MESSAGES : sends
    REVIEWS o|--o{ SUPPORT_TICKET : "optional context"
    PAGES o|--o{ SUPPORT_TICKET : "optional context"
    PAGE_CLAIMS o|--o{ SUPPORT_TICKET : "optional context"
    USERS o|--o{ ADMIN_ACTIONS : "admin actor"
```

## 4.5 Data relationships and delete behavior

- Page claim cascade from user
- Page claimedBy set null
- Review cascade from user/page
- Revision cascade from review/user, admin set null
- Votes cascade from review/user
- Reply cascade from review/user
- Reply vote cascade from reply/user
- Report cascade from review/user
- Support ticket cascade from user, optional context set null
- Support message cascade from ticket/user
- Admin actions admin set null

There are no soft deletes in Eloquent models. Review deletion is implemented by setting `status=hidden`.

---

# 5. Authentication and authorization

## 5.1 Roles

| Role | Exact permissions found |
|---|---|
| Guest | Public home/page, register, login, forgot/reset, public review counts |
| Buyer | Buyer registration, own review history, review creation/edit proposals, review and reply reactions if eligible, support tickets, profile |
| Seller | Seller registration/claim, seller dashboard, published reply on owned page, support tickets |
| Admin | All admin routes, dashboard, moderation, proof access, revisions, reports, support, logs, claims |

## 5.2 Registration sequence

```mermaid
sequenceDiagram
    participant U as User
    participant App as Laravel
    participant DB as SQLite
    participant Mail as Mailer
    U->>App: POST register or register/seller
    App->>App: Validate and normalize
    App->>DB: Create user
    opt Seller
        App->>DB: Create pending page claim
    end
    App->>App: Trigger Registered event
    App->>Mail: Queue/send verification email if configured
    App->>App: Login and regenerate session
    App-->>U: Redirect role dashboard
```

## 5.3 Password storage

Laravel uses its configured password hasher. The model cast `'password' => 'hashed'` ensures it is hashed automatically. No plaintext password storage is implemented. Default `BCRYPT_ROUNDS=12`.

## 5.4 Session security

- DB sessions
- 120-minute lifetime
- Session ID regeneration at login
- Logout invalidates session and regenerates CSRF token
- Remember me supported through Laravel auth scaffolding
- Banned user database state is checked on each request

## 5.5 Authorization

Role authorization: `EnsureUserHasRole`, aliased as `role` in `bootstrap/app.php`.
Banned authorization: `EnsureUserIsNotBanned`.
Support policy: `SupportTicketPolicy`.
Admin routes are grouped behind `auth, role:admin`.

No general review policy exists. Review authorization is enforced through form requests/controllers and explicit checks.

## 5.6 Ban behavior

- Stored ban reason/time
- Remember token replacement
- Existing web session is rejected
- Banned users may only GET support index/thread routes
- Creation/reply protected operations force logout
- Admins cannot ban themselves or other admins

---

# 6. Complete route inventory

## 6.1 Web route table

| Method | Path | Name | Controller/action | Middleware | Auth/role |
|---|---|---|---|---|---|
| GET | `/` | home | HomeController |  | Public |
| GET | `/pages/{platform}/{handle}` | pages.show | PageController::show |  | Public |
| GET | `/dashboard` | dashboard | closure redirect | auth | Any auth |
| GET | `/my-reviews` | reviews.mine | ReviewController::index | auth, role:buyer | Buyer |
| GET | `/my-reviews/{review}/edit` | reviews.edit | ReviewController::edit | auth, role:buyer | Buyer |
| PATCH | `/my-reviews/{review}` | reviews.update | ReviewController::update | auth, role:buyer | Buyer |
| GET | `/pages/{page}/reviews/create` | reviews.create | ReviewController::create | auth, role:buyer | Buyer |
| POST | `/pages/{page}/reviews` | reviews.store | ReviewController::store | auth, role:buyer | Buyer |
| POST | `/reviews/{review}/votes` | review-votes.store | ReviewVoteController::store | auth | Eligible authenticated buyer |
| DELETE | `/reviews/{review}/votes` | review-votes.destroy | ReviewVoteController::destroy | auth | Eligible authenticated buyer |
| POST | `/review-replies/{reply}/reactions` | review-reactions.toggle | ReplyReactionController::toggle | auth | Eligible auth buyer |
| GET | `/seller/dashboard` | seller.dashboard | SellerDashboardController::index | auth, role:seller | Seller |
| POST | `/seller/reviews/{review}/replies` | seller.reviews.reply | SellerDashboardController::storeReply | auth, role:seller | Owner seller |
| GET | `/support` | support.index | SupportController::index | auth, role:buyer,seller | Buyer/seller |
| GET | `/support/create` | support.create | SupportController::create | auth, role:buyer,seller | Buyer/seller |
| POST | `/support` | support.store | SupportController::store | auth, role:buyer,seller | Buyer/seller |
| GET | `/support/{ticket}` | support.show | SupportController::show | auth, role:buyer,seller | Ticket owner |
| POST | `/support/{ticket}/messages` | support.messages.store | SupportController::storeMessage | auth, role:buyer,seller | Ticket owner |
| GET | `/admin` | admin.index | AdminController::index | auth, role:admin | Admin |
| GET | `/admin/users` | admin.users.index | AdminController::users | auth, role:admin | Admin |
| GET | `/admin/users/{user}` | admin.users.show | AdminController::showUser | auth, role:admin | Admin |
| POST | `/admin/users/{user}/ban` | admin.users.ban | AdminController::banUser | auth, role:admin | Admin |
| POST | `/admin/users/{user}/unban` | admin.users.unban | AdminController::unbanUser | auth, role:admin | Admin |
| GET | `/admin/pages` | admin.pages.index | AdminController::pages | auth, role:admin | Admin |
| PATCH | `/admin/pages/{page}/handle` | admin.pages.handle.update | AdminController::updatePageHandle | auth, role:admin | Admin |
| POST | `/admin/page-claims/{pageClaim}/approve` | admin.claims.approve | AdminController::approveClaim | auth, role:admin | Admin |
| POST | `/admin/page-claims/{pageClaim}/reject` | admin.claims.reject | AdminController::rejectClaim | auth, role:admin | Admin |
| POST | `/admin/page-claims/{pageClaim}/revoke` | admin.claims.revoke | AdminController::revokeClaim | auth, role:admin | Admin |
| GET | `/admin/reviews` | admin.reviews.index | AdminController::reviews | auth, role:admin | Admin |
| GET | `/admin/revisions` | admin.revisions.index | AdminRevisionController::index | auth, role:admin | Admin |
| POST | `/admin/revisions/{revision}/approve` | admin.revisions.approve | AdminRevisionController::approve | auth, role:admin | Admin |
| POST | `/admin/revisions/{revision}/reject` | admin.revisions.reject | AdminRevisionController::reject | auth, role:admin | Admin |
| GET | `/admin/revisions/{revision}/proof/{version}` | admin.revisions.proof | AdminRevisionController::proof | auth, role:admin | Admin |
| GET | `/admin/reviews/{review}/proof` | admin.reviews.proof | AdminController::proof | auth, role:admin | Admin |
| POST | `/admin/reviews/{review}/hide` | admin.reviews.hide | AdminController::hideReview | auth, role:admin | Admin |
| POST | `/admin/reviews/{review}/restore` | admin.reviews.restore | AdminController::restoreReview | auth, role:admin | Admin |
| POST | `/admin/reviews/{review}/release-score` | admin.reviews.release-score | AdminController::releaseReviewScore | auth, role:admin | Admin |
| POST | `/admin/reviews/{review}/verify-proof` | admin.reviews.verify-proof | AdminController::verifyReviewProof | auth, role:admin | Admin |
| POST | `/admin/review-replies/{reply}/hide` | admin.replies.hide | AdminController::hideReply | auth, role:admin | Admin |
| GET | `/admin/reports` | admin.reports.index | AdminController::reports | auth, role:admin | Admin |
| POST | `/admin/reports/{report}/resolve` | admin.reports.resolve | AdminController::resolveReport | auth, role:admin | Admin |
| POST | `/admin/reports/{report}/dismiss` | admin.reports.dismiss | AdminController::dismissReport | auth, role:admin | Admin |
| GET | `/admin/logs` | admin.logs.index | AdminController::logs | auth, role:admin | Admin |
| GET | `/admin/support` | admin.support.index | AdminSupportController::index | auth, role:admin | Admin |
| GET | `/admin/support/{ticket}` | admin.support.show | AdminSupportController::show | auth, role:admin | Admin |
| POST | `/admin/support/{ticket}/messages` | admin.support.messages.store | AdminSupportController::storeMessage | auth, role:admin | Admin |
| POST | `/admin/support/{ticket}/close` | admin.support.close | AdminSupportController::close | auth, role:admin | Admin |
| POST | `/admin/support/{ticket}/reopen` | admin.support.reopen | AdminSupportController::reopen | auth, role:admin | Admin |
| GET | `/profile` | profile.edit | ProfileController::edit | auth | Any auth |
| PATCH | `/profile` | profile.update | ProfileController::update | auth | Any auth |
| DELETE | `/profile` | profile.destroy | ProfileController::destroy | auth | Any auth |

## 6.2 Authentication route table

| Method | Path | Name | Middleware | Purpose |
|---|---|---|---|---|
| GET/POST | `/register/seller` | register.seller | guest | Seller registration |
| GET/POST | `/register` | register | guest | Buyer registration |
| GET/POST | `/login` | login | guest | Login |
| GET/POST | `/forgot-password` | password.request/email | guest | Password reset request |
| GET | `/reset-password/{token}` | password.reset | guest | Reset form |
| POST | `/reset-password` | password.store | guest | Reset password |
| GET | `/verify-email` | verification.notice | auth | Verification notice |
| GET | `/verify-email/{id}/{hash}` | verification.verify | auth,signed,throttle | Verify email |
| POST | `/email/verification-notification` | verification.send | auth,throttle | Resend |
| GET | `/confirm-password` | password.confirm | auth | Confirmation prompt |
| POST | `/confirm-password` | password.confirmation | auth | Confirm password |
| PUT | `/password` | password.update | auth | Update password |
| POST | `/logout` | logout | auth | Logout |

---

# 7. Comments, ratings and reactions

## 7.1 Terminology

The application calls reviews “comments” in migration-era language. A valid **rating** is an explicit 1-5 user opinion paired with a required outcome. The existing application does **not** establish that a rating means a verified purchase or transaction. `purchased_at`, amount, and proof are optional. “Proof” is a private image and is not verified merely by upload.

## 7.2 Creation

Review body, rating, outcome and optional purchase details are submitted. Banned, seller, and guest users cannot submit. Submission uses a DB transaction and row locks. The unique database pair prevents duplicate lifetime reviews.

## 7.3 Editing

Edits create revisions. Approved revisions replace public fields and set `edited_at`. Rejected revisions retain before/proposed snapshots and admin note. Hidden reviews are not editable.

## 7.4 Deletion

There is no permanent user delete route for a review. An admin soft-hides a review using status and reason. Public lists exclude hidden. “Delete” is therefore administrative hide/restore.

## 7.5 Reporting comments

No buyer-facing report submission route is currently found. The report model and admin resolve/dismiss/hide workflow exist. A rebuilt app should add a dedicated report mutation.

## 7.6 Ratings and calculations

- One row per user/page
- Rating 1-5
- Weighted average excludes held and hidden reviews
- New-account reviews have weight 0.25
- Hold/release changes weighted scoring
- Outcome trust bar uses weighted `as_expected` ratio

## 7.7 Likes/dislikes

Review votes and seller reply reactions use separate tables and unique user-target constraints. Counts are recomputed with SQL `SUM/COUNT`, not stored counters. `updateOrCreate` makes a vote mutable and a delete removes it.

## 7.8 Reaction restrictions

The UI calculates an eligible buyer and non-owner based on age and ownership. Server request validation must be preserved. Sellers and admins cannot cast review votes through the route UI.

## 7.9 Inconsistencies/gaps

1. A public count can exist, but account-level identity is private.
2. Review and reply reaction counts are separate and both query live rows.
3. Helpful sorting can tie; the fallback newest sorting is applied afterward.
4. Reaction mutation calls suspicious-vote checks for deletes and changes.
5. No “buy proof verified” badge is shown without `proof_verified_at`.

---

# 8. Anti-fraud and fake review prevention

## 8.1 Existing protections

| Mechanism | Status | Implementation |
|---|---|---|
| Password auth | Existing | Laravel auth |
| Email verification flow | Existing | Signed route |
| New-account age | Existing | 3-day new-account config and 24-hour vote age |
| Lifetime one review/page | Existing | App check and DB unique |
| Hourly review limit | Existing | 5/hour |
| New-account daily cap | Existing | 2/day |
| Weighted new-account reviews | Existing | 0.25 weight |
| Edit limits | Existing | 3/30 days per review, 5/day per user |
| Vote limit | Existing | 30/hour |
| Vote one mutable row | Existing | Unique constraint |
| Seller conflict prevention | Existing | Claimed page excluded from vote UI |
| Hidden review occupancy | Existing | Hidden reviews still pair-block duplicates |
| Risk signals | Implemented in source, migration pending | `ReviewRiskScorer`, `ReviewScoreHoldEvaluator` |
| Proof verification | Existing | Admin verification timestamp |
| Moderation audit | Existing | `admin_actions` |
| Account ban | Existing | reasoned ban and session invalidation |

## 8.2 Existing risk scoring

Reason codes:

- `young_account`
- `page_burst`
- `new_account_burst`
- `severe_unverified_proof`
- `rating_outcome_mismatch`
- `near_duplicate`
- `links_or_contact`
- `insulting_language`
- `short_severe_review`
- `rapid_account_reviews`
- `extreme_rating_pattern`
- `shared_young_ip`

Weights and thresholds are in `config/integrity.php`. 30 publishes-but-holds; 60 quarantines; a hidden review stays hidden. Verification/proof and approvals can lower or clear holds.

Important: IP signal is disabled by default and stores only an HMAC-compatible hash under source fields. The existing source comments make no shared salt details beyond `hashIp`; migration is pending. Do not expose raw IP.

## 8.3 Missing protections

- CAPTCHA/bot protection
- Production email verification enforcement on high-risk actions
- Disposable email detection
- Device/session cluster detection
- Immutable edit history beyond revision snapshots
- Report submission workflow
- Appeal workflow
- Automatic deletion prevention is already good
- Review “purchase verification” is absent
- Strong IP block should not be added as a sole moderation action
- No server-side abuse dashboard for report clustering

## 8.4 Recommended architecture

Use a score separate from moderator decisions:

1. Store immutable review submission event and current risk snapshot.
2. DB constraints enforce one review/target and one reaction/target.
3. Server-side transactions lock account/page and recheck limits.
4. Store every moderation and approval/rejection action.
5. Keep risk detection advisory and never delete legitimate content automatically.
6. Quarantine only high-confidence/specified threshold cases.
7. Add report queue and cluster detection.
8. Use privacy-minimized HMAC IP or device hashes with short retention.

| Attack scenario | Technical recommendation | Database change | False-positive risk |
|---|---|---|---|
| Duplicate submission | Unique `(user_id,target_id)`, recheck in transaction | none | Multiple legitimate accounts; intended to remain allowed |
| Coordinated dislike | Mutable unique reactions, burst flags | optional vote event table | Fan campaigns and honest criticism |
| Same text abuse | normalized hash/similarity | text hash optional | Common phrases and templated legitimate feedback |
| Account burst | server rate limit + persisted counters | abuse event table | Real campaigns or support outreach |
| Shared device/IP | HMAC cluster signal | hash + retention | Internet cafés, NAT, public Wi-Fi |
| Bot registration | Turnstile/arcjet, email verification | bot score | Legitimate accessibility users |

---

# 9. File uploads and storage

## 9.1 Existing proof upload

- Field: `proof`
- Types: jpg, png, webp
- MIME and extension validation
- Max: 4096 KB
- Laravel disk: `local`
- Storage key prefix: `reviews/...`
- Private access: only admin proof routes; author? Seller/guest no route
- Database field: `reviews.proof_path`
- Revision proof: proposed snapshot stores path

## 9.2 Existing security behavior

- `image` plus MIME/extension validation
- Random Laravel Storage filenames
- Private route and admin role check
- Proof cleanup on submission/update failure
- No image processing/thumbnail generation found
- No antivirus scan
- No image EXIF stripping observed
- No image dimension limit beyond Laravel `image`

## 9.3 Target storage

Do not use Vercel local disk or the checked-in SQLite file.

Recommended:

1. Vercel Blob for simple, serverless private/public object needs.
2. Cloudflare R2 as a lower-cost S3-compatible alternative if admin and direct download flows justify it.
3. Store object key, MIME type, size, SHA-256, verification state, uploader, and timestamps in PostgreSQL.
4. Issue short-lived signed download URLs for private proof.
5. Never expose raw object keys or accept arbitrary bucket paths.
6. Validate and re-encode where practical; strip metadata; run malware scanning asynchronously for stronger protection.

Free-tier limits and provider costs change; record exact plan/limits at implementation time instead of assuming permanent free quotas.

---

# 10. Email system

## 10.1 Existing

- Laravel mail notifications for verification and password reset
- Password-reset token table
- Signed verification URL
- Throttle on verification resend
- Mail configuration from environment
- Local default `MAIL_MAILER=log`

## 10.2 Missing/unknown

- No custom verification/password templates evidence beyond standard Breeze templates
- No production SMTP/provider secrets
- No delivery status tracking
- No bounce/complaint handling
- No email uniqueness verification at business layer beyond Laravel field

## 10.3 Target architecture

Use Next.js route handlers/server actions for:

- registration: create unverified user and send signed verification email
- verification: signed expiring token, single-use consumption
- forgot password: normalize email, generate random high-entropy token, store hash, short expiry
- reset: consume token and revoke relevant sessions

Recommended provider: Resend or another SMTP-compatible provider. Alternatives: Postmark, AWS SES. Free-tier limits and sender verification must be validated.

---

# 11. Frontend and UI specification

## 11.1 Page inventory

| Page | Route | Layout | Key behavior |
|---|---|---|---|
| Home | `/` | site | Search/discover |
| Page profile | `/pages/{platform}/{handle}` | site | Stats, reviews, replies, voting |
| Buyer registration | `/register` | guest | Buyer form |
| Seller registration | `/register/seller` | guest | Platform/handle claim |
| Login | `/login` | guest | Auth |
| Forgot/reset | `/forgot-password`, `/reset-password/{token}` | guest | Email reset |
| Verify email | `/verify-email` | guest/app | resend/notice |
| Buyer dashboard/history | `/my-reviews` | app | Review revisions and status |
| Review form | create/edit | app | create/submit revision |
| Seller dashboard | `/seller/dashboard` | app | claims and reply |
| Support list/create/thread | `/support*` | app | ticket workflow |
| Profile | `/profile` | app | update password/profile/account deletion |
| Admin dashboard | `/admin` | app/admin | counters and latest |
| Admin users/list/detail | `/admin/users*` | app/admin | filters, moderation |
| Admin pages | `/admin/pages` | app/admin | handle and claims |
| Admin reviews/revisions | `/admin/reviews*`, `/admin/revisions*` | app/admin | moderation |
| Admin reports | `/admin/reports` | app/admin | resolve/dismiss |
| Admin support | `/admin/support*` | app/admin | inbox/thread |
| Admin logs | `/admin/logs` | app/admin | audit history |

## 11.2 Visual design

- Persian locale, RTL-aware layout
- Tailwind utility styling
- Light/dark theme variables noted in `PROGRESS.md`
- Breeze-style form components
- Cards, badges, pagination, filters, tables
- Flash status messages
- Inline validation errors
- Empty states
- Confirmation dialogs for dangerous moderation actions
- Mobile responsive navigation

## 11.3 Required interaction states

Target rebuild must preserve:

- disabled/hidden actions that cannot be performed
- pending edit state visible to buyer
- quarantine visible to author/admin only
- held score notice
- proof unverified/verified states
- hidden review/hidden reply states
- ban reason messaging
- support unread counts
- seller reply once-only
- duplicate submission, rate-limit, pending revision errors
- closed support reopened after user reply

---

# 12. Security audit

## 12.1 SQL injection

- **Severity:** Low confirmed risk
- **Evidence:** Eloquent query builder and parameterized queries dominate.
- **Risk:** raw SQL-like filters are not present as string concatenation.
- **Recommendation:** continue using Prisma/Kysely/Drizzle parameter binding and no interpolated user SQL.

## 12.2 XSS

- **Severity:** Medium confirmed risk
- **Evidence:** Blade escapes `{{ }}` by default; support body should use escaped plain text.
- **Evidence:** rich HTML rendering is not found.
- **Risk:** unsafe `{!! !!}` if newly introduced or custom views.
- **Recommendation:** plain text, escaping, strict sanitization if rich text is added.

## 12.3 CSRF

- **Severity:** Low
- **Evidence:** Laravel state-changing routes use CSRF middleware and Blade forms.
- **Recommendation:** Next.js server actions/API mutations must validate anti-CSRF/origin and use secure cookies.

## 12.4 IDOR and object ownership

- **Severity:** Medium where ownership is not explicitly tested
- **Evidence:** support policy checks owner/admin; review update checks author and hidden state; seller reply checks ownership.
- **Audit needed:** verify no route loads a private proof outside admin route.
- **Recommendation:** central authorization helpers and tests for every mutation.

## 12.5 Mass assignment

- **Severity:** Low
- **Evidence:** Eloquent attributes are explicit/fillable and role is set after `create`.
- **Recommendation:** preserve explicit DTO/request schema and never accept role fields.

## 12.6 Authentication weaknesses

- Email verification exists but protected routes do not explicitly require it.
- Password reset uses Laravel broker.
- Session DB and logout invalidate sessions.
- No account lockout beyond Laravel login throttle in evidence.
- **Recommendation:** account-rate-limit login/reset, verify reset consumption, and rotate sessions.

## 12.7 File upload

- **Severity:** Medium
- **Evidence:** image/MIME/extension/size validation.
- **Risk:** no malware scan, EXIF metadata policy, or image dimensions.
- **Recommendation:** private object storage, signed URLs, metadata removal, scan/quarantine pipeline.

## 12.8 Rate limiting

- Review, edit, vote, support, login, verification, and support limits exist.
- **Risk:** in-process/cache state is not persistent in stateless Vercel unless Redis or DB-backed limits.
- **Recommendation:** database atomic counters or Upstash/Redis compatible with Vercel.

## 12.9 Sensitive exposure

- Proof paths are private only with role-controlled route.
- Password/remember token hidden in User model.
- `.env`/secrets must never be committed.
- Live database contains real sample data; migrate with care.

## 12.10 Confirmed migration mismatch

- **Severity:** High for source/runtime integrity
- **Evidence:** source references `risk_score`, `risk_reason_codes`, `risk_ip_hash`, while live SQLite does not have those columns.
- **Impact:** risk workflow may fail SQL selection/save operations until migration is applied.
- **Remediation:** apply migration on backup first or migrate code/data using PostgreSQL mapping.

---

# 13. Target architecture for Next.js on Vercel

## 13.1 Recommended stack

| Component | Recommendation | Rationale |
|---|---|---|
| Runtime | Next.js App Router + React + TypeScript | Server rendering and server actions/API routes |
| Database | PostgreSQL, hosted Neon or Supabase | Serverless compatible and persistent |
| ORM | Prisma or Drizzle | migrations, relations, transactions, unique constraints |
| Auth | Auth.js/Auth.js v5 or a managed provider | session, OAuth, email verification, reset |
| Storage | Vercel Blob or Cloudflare R2 | private objects with signed access |
| Email | Resend, Postmark, or AWS SES | verification/reset and delivery |
| Rate limit | Database counters or Upstash Redis | serverless and stateless |
| Bot control | Cloudflare Turnstile or Vercel Bot Management | registration/submission |
| Monitoring | Vercel Analytics/Logs + Sentry-compatible provider | errors and abuse |
| Jobs | In-process initially; Vercel Cron for scheduled rechecks | avoid queues until needed |

Avoid Vercel-only SQLite. SQLite should be a migration source only.

## 13.2 Architecture diagram

```mermaid
flowchart LR
    Browser --> CDN[Vercel Edge/CDN]
    CDN --> Next[Next.js App Router]
    Next --> Auth[Session/Auth module]
    Next --> RBAC[Role and ownership guards]
    RBAC --> Actions[Server actions/API handlers]
    Actions --> ORM[Typed ORM]
    ORM --> PG[(PostgreSQL)]
    Actions --> Ratelimit[Redis or atomic DB limits]
    Actions --> Blob[Private/public object storage]
    Actions --> Mail[Email provider]
    Admin[Admin UI] --> Actions
```

## 13.3 Service options

### PostgreSQL

- **Purpose:** persistent relational and transactional data
- **Integration:** pooled SQL using serverless adapter
- **Neon:** separate compute/storage, branching and free tier; restrictions and limits change
- **Supabase:** PostgreSQL plus auth/storage extras, but avoid unnecessary extras if Auth.js is used
- **Alternative:** Railway managed PostgreSQL or PlanetScale for MySQL
- Use `SUPABASE` only if the free-tier limits and data region meet requirements.

### Auth

- Auth.js is the simple fit for credentials plus email verification.
- Managed auth can reduce operational work but may add cost/complexity and vendor lock-in.

### Storage

- Vercel Blob: simple SDK; private delivery and signed URLs; storage and bandwidth quotas.
- R2: low-cost object storage, S3-compatible, egress-friendly; configure signed access and CORS.

### Email

- Resend: simple API and React email templates; verify sender/domain and quota.
- SES: economical at scale but more setup.

### Bot protection

- Turnstile: server verification and free quota suitability; check current limits.
- Add only on registration and repeated submissions, not every page load.

---

# 14. Migration plan

## 14.1 Pre-migration

1. Create a backup of `database/database.sqlite` and `storage/app`.
2. Record migration status and checksums.
3. Apply `2026_12_16_124145` to a copy of SQLite first.
4. Freeze writes before final export.

## 14.2 Schema mapping

Map all live and source columns exactly. Use PostgreSQL-specific UUID? No: preserve integer IDs in the initial migration to simplify foreign keys and data integrity.

Target tables:

- users
- pages
- page_claims
- reviews
- review_revisions
- review_votes
- review_replies
- review_reply_votes
- reports
- support_tickets
- support_messages
- admin_actions
- review_proof assets
- abuse/rate-limit events (recommended)
- email verification/reset tokens (auth table/provider)

## 14.3 Password migration

Laravel stores a Bcrypt password hash. PostgreSQL target can import the exact hash. Auth.js or custom auth must continue using Bcrypt with compatible comparison. Do not rehash or prompt users to change password solely for migration unless hash format is incompatible.

## 14.4 Users and roles

- import id, name, lowercased email, verified timestamp, password, remember token history (do not import remember token if unsupported), role, ban fields
- unique email constraint
- preserve created/updated timestamps

## 14.5 Pages and claims

- preserve display handle and generate/recompute `handle_key`
- verify no duplicate `(platform, handle_key)`
- preserve claim history and current status
- migrate `claimed_by` to seller user

## 14.6 Reviews

- preserve IDs and timestamps
- normalize status
- preserve hidden reason
- preserve score fields and proof metadata
- migrate unique user/page pair
- migrate source risk fields if migration source fields exist
- determine one current approved public content snapshot and historical revision snapshots

## 14.7 Revisions/votes/replies/reports/support

- exact ID, FK and timestamp import
- votes unique target/user
- reply unique review
- JSON snapshots convert SQLite JSON text to JSONB
- report status map
- support optional context FKs preserve set-null semantics

## 14.8 Uploaded files

- list every `reviews/proof_*` path
- verify existence/checksum/MIME/dimension
- upload to object storage
- update database object key
- private proof route remains role protected
- preserve unverified/verified timestamps

## 14.9 Data validation

- counts for every table
- orphan FK scan
- duplicate user/page reviews
- duplicate vote/reply/reply-reaction keys
- hidden/pending/published score recalculation
- proof existence
- password-login smoke tests
- role/ban/seller ownership spot checks

## 14.10 Rollback

1. Keep read-only old app and SQLite backup.
2. Snapshot PostgreSQL before cutover.
3. Keep a dual-read-only verification period.
4. DNS/Vercel switch only after acceptance tests pass.
5. Retain SQLite export and object bucket in a rollback archive.

---

# 15. New application implementation blueprint

## 15.1 Suggested structure

```text
src/
  app/
    (public)/page.tsx
    pages/[platform]/[handle]/page.tsx
    register/page.tsx
    register/seller/page.tsx
    login/page.tsx
    forgot-password/page.tsx
    reset-password/[token]/page.tsx
    verify-email/page.tsx
    my-reviews/page.tsx
    my-reviews/[id]/edit/page.tsx
    seller/dashboard/page.tsx
    support/page.tsx
    support/[id]/page.tsx
    profile/page.tsx
    admin/
  components/
    auth/
    reviews/
    pages/
    seller/
    support/
    admin/
    ui/
  features/
    auth/
    reviews/
    ratings/
    revisions/
    moderation/
    support/
    pages/
  lib/
    db.ts
    auth.ts
    authorization.ts
    validation.ts
    rate-limit.ts
    storage.ts
    mail.ts
    risk/
  prisma/ or drizzle/
```

## 15.2 Target Prisma-style schema concepts

Use enum values matching existing app, JSON for snapshots/reason arrays, unique constraints for:

- users.email
- pages(platform,handleKey)
- reviews(userId,pageId)
- reviewVotes(reviewId,userId)
- reviewReplies(reviewId)
- reviewReplyVotes(replyId,userId)
- support optional FKs and cascade/set-null rules

Every high-risk mutation must use a transaction.

## 15.3 Authentication requirements

- credentials provider
- password reset
- email verification
- secure session
- role claim derived server-side, never browser-supplied
- ban middleware/page guard
- account/session invalidation
- ownership helpers

## 15.4 Route/API design

Prefer server actions for Blade-equivalent mutations and route handlers for API-style data. Preserve public URLs where practical:

- `/pages/[platform]/[handle]`
- `/my-reviews`
- `/seller/dashboard`
- `/support`
- `/admin/*`

Use route-specific validation and authorization:

- public page read
- buyer review mutation
- seller reply mutation
- admin moderation mutation
- support owner/admin mutation

## 15.5 Business logic

1. Normalize handle per platform.
2. Preserve display handle/canonical key.
3. Enforce one review pair.
4. Lock user/page in transaction.
5. Apply submission limits.
6. Store private proof object.
7. Apply risk score.
8. Store audit event for state transition.
9. Revisions preserve snapshots.
10. Recalculate page stats from published, non-held reviews.

## 15.6 Environment variables

Names should include, with no values/secrets:

- `DATABASE_URL`
- `DIRECT_DATABASE_URL`
- `AUTH_SECRET`
- `AUTH_URL`
- `EMAIL_FROM`
- `EMAIL_PROVIDER_API_KEY`
- `OBJECT_STORAGE_PROVIDER`
- `OBJECT_STORAGE_BUCKET`
- `OBJECT_STORAGE_ACCESS_KEY`
- `OBJECT_STORAGE_SECRET_KEY`
- `OBJECT_STORAGE_REGION`
- `RATE_LIMIT_REDIS_URL`
- `TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `RISK_IP_HASH_PEPPER`

## 15.7 Implementation phases

### Phase 0 — Source freeze and migration copy

- Tasks: backup, migration apply on copy, export inventory
- Dependencies: none
- Output: verified source snapshot and migration report
- Acceptance: all records count and schema are known

### Phase 1 — Foundation

- Tasks: Next.js project, TypeScript, DB, ORM, auth, layouts, i18n RTL
- Dependencies: Phase 0
- Acceptance: test deployment, secure session, role redirect

### Phase 2 — Users/pages/roles

- Tasks: registration, login, reset, verification, profile, seller claim
- Dependencies: Phase 1
- Acceptance: auth and RBAC tests pass

### Phase 3 — Reviews

- Tasks: page profile, review submission, duplicate/limit constraints, weighted score
- Dependencies: Phase 2
- Acceptance: one lifetime review, limits, score expected values

### Phase 4 — Revisions/reactions

- Tasks: snapshots, revision queue, review/reply votes
- Dependencies: Phase 3
- Acceptance: approval only changes public content; unique reactions

### Phase 5 — Moderation/support

- Tasks: users, claims, reviews, reports, support, audit
- Dependencies: Phase 3
- Acceptance: ownership, role, and audit tests

### Phase 6 — Risk and proof

- Tasks: score engine, holds/quarantine, private proof, signed URLs
- Dependencies: Phase 3
- Acceptance: migration parity and false-positive safeguards

### Phase 7 — Cutover

- Tasks: data import, parity test, backup, deployment, rollback drill
- Dependencies: all
- Acceptance: count reconciliation and sign-off

---

# 16. Testing and acceptance criteria

## 16.1 Existing tests

Repository test files cover auth, profile, roles, reviews, revisions, reply reactions, risk, handles, support, admin tools, and page profile. `PROGRESS.md` reports 179 tests / 864 assertions for an earlier state. The last risk migration remains pending.

## 16.2 Required test matrix

| Area | Expected behavior |
|---|---|
| Registration buyer | email unique/lowercase; buyer role; verification created |
| Registration seller | valid platform/handle; claim created; conflict rejected |
| Login/logout | session created/rotated; logout invalidated |
| Email verification | signed single-use link; resend throttle |
| Password reset | token expiry and one-time use |
| Roles | guest/buyer/seller/admin denied appropriately |
| Ban | ban reason; session invalidated; support read-only exception |
| Review create | 1-5, enum/outcome/body, proof, limits |
| Duplicate | DB and server reject any same user/page review |
| New account | daily cap and score weight |
| Review edit | revision only; public unchanged; limits |
| Revision approval/rejection | snapshot applied/reason retained |
| Reactions | unique target/user; update/remove; count recomputed |
| Helpful sort | likes minus dislikes/fallback; no score change |
| Report submission | owner/guest rules; duplicate policy; moderation queue |
| Risk | score thresholds; quarantine; hold; restore |
| Admin hide/restore | reason; audit; public stats change |
| Proof | private, MIME/size, signed URL, verification state |
| Support | ownership; rate limits; closed reopen; unread |
| DB integrity | no orphan FKs or duplicate constraints |
| UI | RTL, mobile, loading, empty, error, success |
| Deployment | cold start, CORS, environment, migration |

---

# 17. Final comparison and recommendation

## 17.1 Keep Laravel

**Advantages**

- Features and migrations already implemented
- Lowest migration effort
- Laravel-specific authorization, sessions, mail, storage, queue and validation mature
- Existing tests can continue

**Requirements**

- Find PHP hosting with persistent disk/database or managed PostgreSQL/MySQL
- SQLite may need migration to persistent managed database
- Configure mail, queue, sessions, and object storage

**Cost/ops**

- Often simpler than a rebuild, but free PHP hosts impose runtime, DB, sleep, bandwidth, disk and filesystem constraints.

## 17.2 Rebuild Next.js on Vercel

**Advantages**

- Vercel operations and preview deployments
- Serverless scaling and TypeScript end-to-end
- Modern UI components and route structure

**Costs**

- Full reimplementation
- Database, auth, uploads and emails become selected services
- Framework feature parity can introduce migration bugs

**Restrictions**

- No durable local filesystem or SQLite
- Serverless DB pooling and connections must be configured
- Background jobs/cron add operational planning

## 17.3 Realistic recommendation

The project is already beyond MVP and has substantial anti-abuse, moderation, support, revisions and audit behavior. A rebuild is justified only if Next.js/Vercel is a firm product requirement. Given the source size and current feature maturity, a Laravel-to-Vercel option is often operationally simpler than rewriting the whole application.

If Next.js is mandatory, proceed as a **port with a PostgreSQL migration**, not a greenfield redesign:

1. preserve routes and data,
2. preserve Laravel business rules and constraints,
3. migrate auth passwords,
4. move proof to object storage,
5. implement server-side authorization and transactions,
6. run parity tests before cutover.

This is the lowest-risk route to preserving all existing functionality.

---

# 18. Inspected inventory

Major source areas inspected:

- `composer.json`, `package.json`
- `.env.example`, `config/integrity.php`, `config/admin.php`
- `routes/web.php`, `routes/auth.php`
- `app/Enums/`
- `app/Models/`
- `app/Http/Controllers/`
- `app/Http/Requests/`
- `app/Http/Middleware/`
- `app/Support/`
- `app/Policies/`
- `app/Providers/AppServiceProvider.php`
- `database/migrations/`
- live `database/database.sqlite`
- `resources/views/`
- `tests/Feature/`
- `tests/Unit/`
- `PROGRESS.md`

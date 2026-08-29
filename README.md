# LMS CPS

A two-app monorepo:

| App | Stack | Port |
| --- | --- | --- |
| [`apps/web`](apps/web) | Next.js 16 (App Router), TypeScript, Tailwind CSS 4, Better Auth | 3000 |
| [`apps/cms`](apps/cms) | Strapi 5, Node.js, TypeScript, REST API | 1337 |

Both share one **Supabase Postgres** database.

For build history, architecture rationale, problems hit along the way, and
verification results, see [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md).

---

## How authentication works

Strapi ships its own Users & Permissions auth, and Better Auth is a second
identity system. Running both naively means two competing user tables, so this
project gives each one a clear job:

```
                  ┌────────────────────────────────────┐
  browser ───────►│ Next.js  (apps/web)                │
   cookie         │                                    │
                  │  Better Auth  ── owns identity     │
                  │   · user / session / account       │
                  │     / verification / jwks tables   │
                  │   · GET /api/auth/token  → JWT     │
                  │   · GET /api/auth/jwks   → pubkeys │
                  └───────────────┬────────────────────┘
                                  │  Authorization: Bearer <EdDSA JWT>
                                  ▼
                  ┌────────────────────────────────────┐
                  │ Strapi   (apps/cms)                │
                  │                                    │
                  │  better-auth-jwt strategy          │
                  │   · fetches the JWKS, verifies     │
                  │     iss / aud / exp / signature    │
                  │   · no shared secret required      │
                  └────────────────────────────────────┘
```

1. **Better Auth owns identity.** It lives in the Next.js app and writes its own
   tables to Supabase Postgres.
2. **Strapi verifies, never mints.** The `jwt` plugin signs short-lived (15 min)
   **EdDSA** tokens; Strapi validates them against the published JWKS. The two
   services never share a symmetric secret.
3. **Users & Permissions still works.** The custom strategy is registered *after*
   the users-permissions one, and only claims requests that carry a Better Auth
   JWT:

   | Request | Handled by |
   | --- | --- |
   | No `Authorization` header | users-permissions → **Public** role |
   | A Better Auth JWT | users-permissions can't verify it → falls through to **`better-auth-jwt`** |
   | A Strapi API token | users-permissions |

   The Strapi admin panel keeps its own separate login.

The strategy establishes **who you are**, nothing more. Authorization lives in
[`apps/cms/src/lib/permissions.ts`](apps/cms/src/lib/permissions.ts) and the
route policies in [`apps/cms/src/policies`](apps/cms/src/policies) — see
[Roles](#roles) below.

> An earlier version put the whole policy in the strategy's `verify()`: read for
> everyone, write for a list of role names from an env var. That could not
> express the rule this LMS needs — *"an instructor, but only on the courses
> they staff, and only for the capabilities that grant carries"* — because a
> role-name check at the strategy layer has no course in scope and no grant to
> read. `BETTER_AUTH_WRITE_ROLES` is gone with it.

---

## Roles

Four platform roles, held on the Better Auth user and carried to Strapi in the
JWT's `role` claim.

| | Admin | Content Manager | Instructor | Student |
| --- | :--: | :--: | :--: | :--: |
| Scope | everything | all courses | **assigned courses only** | **enrolled courses only** |
| Manage users & roles | ✅ | ❌ | ❌ | ❌ |
| Create / delete a course | ✅ | ✅ | ❌ | ❌ |
| Edit course settings | ✅ | ✅ | ⚙️ | ❌ |
| Lessons, items, curriculum | ✅ | ✅ | ⚙️ | ❌ |
| Content + assessment library | ✅ | ✅ | ⚙️ on ≥1 course | ❌ |
| Write / manage blog posts | ✅ | ✅ | ❌ | ❌ |
| View student progress | ✅ | ✅ read-only | ⚙️ | own only |
| Grade submissions | ✅ | ❌ | ⚙️ | ❌ |
| Manage the roster | ✅ | ❌ | ⚙️ | ❌ |
| Assign staff to a course | ✅ | ❌ | ❌ | ❌ |
| Enrol, study, take quizzes | ❌ | ❌ | ❌ | ✅ |
| Preview an assessment | ✅ | ✅ | ⚙️ | ❌ |

⚙️ = only with that capability on the instructor's per-course staff grant. The
eight-key catalogue (`curriculum.manage`, `grading.manage`, `enrollments.manage`,
`payments.manage`, `communication.manage`, `reviews.moderate`, `referral.manage`,
`course.settings`) is defined once in
[`apps/cms/src/lib/capabilities.ts`](apps/cms/src/lib/capabilities.ts) and
mirrored for rendering in
[`apps/web/src/lib/permissions.ts`](apps/web/src/lib/permissions.ts).

Rules worth knowing:

* **Staff assignment gates on Admin, not on a capability.** Granting someone
  access to a course is a membership decision about the platform, not an act of
  running the course — so there is deliberately no capability an instructor
  could hold to widen their own or anyone else's access.
* **An instructor never resolves an enrollment.** Teaching staff are not
  learners, so a stale enrollment row cannot route them down the student path on
  their own course.
* **A Content Manager reads progress and holds no capability that lets them.**
  `grading.manage` is deliberately absent from their set — it also opens
  marking, result publication and the roster's writes. Seeing how a cohort is
  getting on is a fact about the material they own; acting on it is not theirs.
* **Staff preview assessments, they do not sit them.** Opening one as staff
  writes nothing — no attempt, no timer, no place in a marking queue. The
  preview runs the same snapshot builder and the same projection a learner gets,
  so the answer key still never leaves the CMS.
* **The CMS is the authority, not the Next.js layer.** The web app forwards the
  caller's *own* JWT, so every rule above is enforced in Strapi as well; a
  hand-written request to :1337 arrives with the same credentials and no BFF in
  front of it.

### Setting someone's role

`role` defaults to `student` and is marked `input: false`, so it can never be
set from a sign-up payload. The first Admin is promoted from the command line;
after that, use the dashboard's **Staff → Users & roles** panel.

```bash
npm run set-role -- someone@example.com admin
npm run set-role -- --list
```

A role change is baked into the JWT, so the person must sign out and back in.

---

## Setup

### 1. Create the Supabase database

In the Supabase dashboard: **Project Settings → Database → Connection string**.

Copy the **session pooler** URI (port **5432**), not the transaction pooler
(6543) — Better Auth's queries use prepared statements, which the transaction
pooler does not support.

The two apps share the database but keep separate schemas:

* Better Auth writes to `public`
* Strapi writes to the schema named by `DATABASE_SCHEMA` (default `strapi`)

Create the Strapi schema once:

```sql
create schema if not exists strapi;
```

### 2. Configure environment

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/cms/.env.example apps/cms/.env
```

Fill in `DATABASE_URL` in **both** files. Then generate secrets:

```bash
# apps/web/.env.local
openssl rand -base64 32   # -> BETTER_AUTH_SECRET
```

`apps/cms/.env` is created with fresh secrets already; regenerate them for any
non-local environment.

These values **must match across the two apps**:

| `apps/web/.env.local` | `apps/cms/.env` |
| --- | --- |
| `BETTER_AUTH_URL` | `BETTER_AUTH_URL` |
| `JWT_AUDIENCE` | `BETTER_AUTH_JWT_AUDIENCE` |

### 3. Install and migrate

```bash
npm install          # root tooling (concurrently)
npm run install:all  # apps/web + apps/cms
npm run auth:migrate # creates Better Auth's tables in Supabase
```

Strapi creates its own tables on first boot.

> `auth:migrate` runs [`apps/web/scripts/migrate.ts`](apps/web/scripts/migrate.ts)
> rather than `@better-auth/cli`. The published CLI bundles its own older copy of
> better-auth (1.4.x against this app's 1.7.x) and emits a schema missing columns
> the runtime requires — notably `account.issuer`, which makes every sign-up fail
> with a 500. The script calls `getMigrations()` from the app's own dependency, so
> schema and runtime can never drift.

> ⚠️ **Editing `user.additionalFields` in
> [`apps/web/src/lib/auth.ts`](apps/web/src/lib/auth.ts) is a schema change.**
> Better Auth writes every declared field on INSERT, so adding one without
> re-running `npm run auth:migrate` makes sign-up fail with
> `column "…" of relation "user" does not exist` — and only for the requests
> that actually carry a value, so it can pass a smoke test and still be broken.

> Each app installs its own `node_modules` on purpose — Strapi's plugin
> resolution does not survive npm workspace hoisting.

### 4. Run

```bash
npm run dev          # both apps
npm run dev:web      # http://localhost:3000
npm run dev:cms      # http://localhost:1337/admin
```

On first run, create a Strapi admin user at `/admin`, then add a **Course** and
publish it.

A brand-new Strapi grants the Public role nothing, so anonymous reads would 403.
`bootstrap()` grants the five actions the public site needs — the course
catalogue's `find`/`findOne`/`curriculum` and the blog's `blog-post.find`,
`blog-post.findOne`, `blog-category.find` — in code rather than leaving it as a
manual step, because a fresh database otherwise boots with a landing page that
silently shows nothing and no indication why. Nothing else is opened up, and
each controller still narrows its own rows: a private course, a draft post and a
post scheduled for next week are all invisible to an anonymous caller.

Signed-in Better Auth users bypass the Public role entirely — they are handled
by the custom strategy instead.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs both apps side by side |
| `npm run build` | Builds Strapi admin, then the Next.js app |
| `npm run typecheck` | `tsc --noEmit` across both apps |
| `npm run lint` | ESLint on the frontend |
| `npm test` | Rule tests over both apps' pure logic |
| `npm run auth:migrate` | Applies Better Auth's schema to Postgres |
| `npm run auth:migrate -- --dry` | Prints the SQL without touching the database |
| `npm run set-role -- <email> <role>` | Promotes a user; `-- --list` shows everyone |

> npm rewrites a bare `--dry` into `--dry-run` before the script sees it, so
> `migrate.ts` accepts **both** spellings. It previously checked only for
> `--dry`, which meant a command asking for a preview quietly applied the
> migration instead.

---

## Layout

```
apps/web/src
├── app
│   ├── api/auth/[...all]/route.ts   all Better Auth endpoints
│   ├── dashboard/page.tsx           protected; reads /api/courses from Strapi
│   ├── sign-in, sign-up             email + password forms
│   └── page.tsx
├── components                       auth form, sign-out button
├── lib
│   ├── auth.ts                      Better Auth server config (jwt + bearer)
│   ├── auth-client.ts               React client
│   ├── config.ts                    NEXT_PUBLIC_* values
│   ├── env.ts                       server-only env, fails fast when unset
│   └── strapi.ts                    REST client; attaches the JWT
├── proxy.ts                         optimistic redirect for /dashboard
│                                    (Next.js 16 renamed middleware.ts → proxy.ts)
└── ../scripts/migrate.ts            Better Auth schema migration

apps/cms
├── config
│   ├── database.ts                  parses DATABASE_URL; Supabase SSL
│   └── middlewares.ts               CORS for the frontend origin
└── src
    ├── api/course                   demo collection → /api/courses
    ├── lib/better-auth-strategy.ts  JWKS verification + authorization
    └── index.ts                     registers the strategy
```

## REST API

Strapi 5 responses are shaped `{ data, meta }`, and entries are addressed by
`documentId` rather than `id`.

```
GET    /api/courses
GET    /api/courses/:documentId
POST   /api/courses           requires a write role
PUT    /api/courses/:documentId
DELETE /api/courses/:documentId
```

Typed helpers are in
[`apps/web/src/lib/strapi.ts`](apps/web/src/lib/strapi.ts); `strapiFetch()`
attaches the caller's JWT automatically.

# Budget & Expense Tracker: Production-Grade Plan (v2)

Multi-user, multi-bank personal finance app built entirely on **free-tier / open-source** tools.

| Item | Decision |
|---|---|
| Mobile | React Native (TypeScript), Android-first |
| Backend | NestJS (TypeScript), REST + OpenAPI |
| Database | PostgreSQL via Prisma |
| Auth | Email/password **JWT** + **Google Sign-In** (both issue the same app JWT) |
| Banks | **Any bank**: config-driven SMS parser, no bank hard-coded |
| Users | Multi-user, strict per-user data isolation |
| Cost | **$0**: only free tiers and open-source (see section 10) |
| Distribution | Direct APK (free). Play Store costs a one-time fee and restricts SMS permission |

> **What "production-grade on free tier" means.** Free tiers have no SLA, sleep when idle, and have small limits. Production-grade here means: secure, tested, observable, backed up, and **portable**, so moving to paid hosting later is a config change, not a rewrite.

---

## 1. Core Principles

1. **Raw SMS never leaves the phone.** Parsing happens on-device; only fields the user confirms are uploaded.
2. **User confirms before anything is saved** from SMS (optional "auto-add trusted senders" later).
3. **Never collect** bank passwords, PINs or OTPs. Never scrape.
4. **Every row belongs to a user**, and every query is scoped by `userId`.
5. **Idempotent writes**: retries and double-taps can never create duplicates.
6. **No paid dependency** in the critical path. Optional paid upgrades are marked as such.

---

## 2. Feature List

### 2.1 Authentication & Accounts (multi-user)
- Register / login with email + password
- **Google Sign-In** (native SDK → ID token → backend verifies → app JWT)
- Account linking: same verified email can have both password and Google login
- Email verification and password reset (free transactional email tier)
- Short-lived access JWT + rotating refresh token with reuse detection
- Device sessions list ("where am I logged in"), revoke one / log out everywhere
- Change password, set password for Google-only users
- Biometric / PIN app lock
- Delete account and all data (hard delete)
- Rate limiting and lockout on auth endpoints

### 2.2 Dashboard
- Total balance (per account and combined)
- Month income, expense, savings, savings rate
- Budget utilization (overall + top categories)
- Recent transactions
- Income vs expense chart, category donut, monthly trend
- Banner: "N new transactions found in SMS, review"

### 2.3 Accounts (any bank)
- Types: Bank, Cash, Wallet, Credit Card
- Bank picked from a list (HDFC, SBI, ICICI, Axis, Kotak, and others) or "Other"
- Masked number (last 4 only), opening balance, computed balance
- Link account to SMS via bank + last 4 digits
- Archive account; per-account currency (INR default)

### 2.4 Transactions
- Manual add / edit / delete
- Fields: amount, type, date-time, account, category, merchant, payment mode, notes, balance after (optional)
- Payment modes: UPI, Debit Card, Credit Card, ATM, NEFT, IMPS, RTGS, Cash, Salary, Interest, Refund, Bank Charge, Other
- Search, filters (date, category, account, type, amount range), sort, infinite scroll
- Transfers between own accounts (excluded from income/expense totals)
- Soft delete with undo
- Later: split transaction, receipt photo

### 2.5 SMS Detection (multi-bank)
- `READ_SMS` permission with an explainer screen
- On app open / foreground: read SMS **since the last scan** (first-run fallback: last 10 minutes, configurable; manual "scan last 24h / 7 days")
- Sender matching via **bank profiles** (sender-ID patterns per bank)
- On-device parse: amount, debit/credit, account last 4, merchant/VPA, reference no., date, available balance
- Ignore OTPs, promos, failed/declined, balance enquiries
- **Unknown bank?** Generic fallback parser, flagged low confidence, user can assign the account
- Dedupe against saved data (reference number, then fingerprint)
- **Review screen:** edit amount, type, category, merchant, account, date, notes; actions: **Add**, **Edit & Add**, **Skip**, **Never from this sender**, **Add all selected**
- Skipped items are remembered and never shown again
- "Couldn't parse" list so format changes never lose data
- Parser rules are **updatable from the backend** (versioned) so new bank formats ship without an app release
- Later: real-time listener while app is open, background scan + "Add?" notification

### 2.6 Categorization
- Default expense and income categories (seeded)
- Custom categories with icon and color
- Merchant rules (pattern → category), auto-suggest, "always use this for <merchant>" on manual correction
- Uncategorized queue, bulk recategorize

### 2.7 Budgets
- Monthly, weekly, yearly; overall and per-category
- Progress, remaining, exceeded state
- Threshold alerts (50 / 80 / 100%) evaluated when a transaction is saved
- Month start day setting (e.g. salary cycle)

### 2.8 Reports & Analytics
- Daily / weekly / monthly / yearly
- Income vs expense, category-wise, top merchants, month-over-month
- Average daily spend, highest category, savings rate
- Export CSV (PDF later)

### 2.9 Notifications
- Local notifications (budget alerts, reminders)
- Push via Firebase Cloud Messaging (free)
- Weekly digest / monthly summary

### 2.10 Statement Import (secondary source, any bank)
- Upload CSV / Excel (PDF later), column-mapping step for unknown banks
- Preview, dedupe, import history, error list
- Used to reconcile SMS-added data

### 2.11 Later
Recurring transactions, savings goals, loans/EMI, subscription tracker, receipt OCR (on-device, free), offline-first sync, multi-currency reporting, dark mode, iOS (manual + import only).

### 2.12 Settings & Privacy
- Profile, currency, timezone, month start day
- SMS settings: scan window, sender list, auto-scan on open
- Security: app lock, sessions
- Data export (JSON/CSV), delete account
- Privacy policy and in-app consent screens (data minimization, deletion on request)

---

## 3. Architecture

```
React Native (Android)
 ├─ UI, navigation, charts
 ├─ SMS reader (native) → shared sms-parser (pure TS) → review queue
 ├─ Local store (encrypted MMKV / SQLite): processed SMS hashes, parser rules, cache
 └─ API client (React Query + Axios, refresh-token interceptor)
          │ HTTPS, JWT
          ▼
NestJS API (stateless, 12-factor)
 ├─ Auth (local + Google), Sessions
 ├─ Users, Accounts, Categories, Transactions, Budgets, Rules
 ├─ Reports, Imports, Parser-rules service
 ├─ Notifications (FCM)
 ├─ Jobs (pg-boss on Postgres, or scheduled HTTP triggers)
 └─ Health, Metrics, Audit
          │ Prisma
          ▼
      PostgreSQL
```

### Monorepo layout (npm workspaces)
```
apps/
  api/            NestJS
  mobile/         React Native
packages/
  sms-parser/     pure TypeScript, no RN deps, tested in Node with Jest
  shared/         Zod schemas, DTO types, enums shared by api + mobile
.github/workflows/ CI/CD
```
Sharing `sms-parser` and `shared` keeps parsing logic testable on a laptop with thousands of sample messages, and keeps API and app types in sync.

### Tech choices (all free / open source)
| Area | Choice |
|---|---|
| Navigation | React Navigation |
| Data fetching | TanStack Query |
| State | Zustand |
| Forms / validation | React Hook Form + Zod |
| Charts | react-native-gifted-charts (or Victory Native) |
| SMS read | `react-native-get-sms-android`; listener lib later |
| Google login (app) | `@react-native-google-signin/google-signin` |
| Secure storage | `react-native-keychain` (tokens) |
| Local DB | `react-native-mmkv` (encrypted) or `op-sqlite` |
| Biometrics | `react-native-biometrics` |
| Push | `@react-native-firebase/messaging` + Notifee |
| API framework | NestJS, `@nestjs/swagger`, `@nestjs/terminus` (health) |
| Auth libs | `@nestjs/jwt`, Passport, `google-auth-library`, `argon2` |
| Validation | `class-validator` or Zod pipes |
| Rate limit | `@nestjs/throttler` |
| Jobs | `pg-boss` (uses Postgres, **no Redis needed**) |
| Logging | `pino` (JSON logs, request ids) |
| Tests | Jest, Supertest, React Native Testing Library, Testcontainers or a Postgres service in CI |

No Redis anywhere: rate limiting is in-memory (single instance) and jobs run on Postgres.

---

## 4. Authentication Design

### 4.1 Tokens
- **Access token**: JWT, ~15 min, claims `sub` (userId), `sid` (session id), `role`. Kept in memory on the app.
- **Refresh token**: long random opaque string (not a JWT), ~30 days, stored in Keychain/Keystore. Server stores only its **hash**.
- **Rotation + reuse detection:** every refresh issues a new refresh token and invalidates the old one. If an old one is replayed, revoke the whole session family and force re-login.
- Signing keys from env; support key rotation (`kid`) from day one.
- Logout revokes the session; "log out everywhere" revokes all sessions for the user.

### 4.2 Email / password
- `argon2id` hashing; password policy (min length, breached-password check optional)
- Email verification link / code before sensitive actions
- Password reset: single-use, short-lived, hashed token; revokes all sessions on success
- Generic error messages to avoid account enumeration; lockout / backoff after repeated failures

### 4.3 Google Sign-In (mobile)
```
App: Google native sign-in → receives Google ID token
App → POST /v1/auth/google { idToken }
API: verify signature, audience (your client IDs), issuer, expiry with google-auth-library
API: require email_verified = true
API: find AuthIdentity(GOOGLE, sub)
        found     → log in that user
        not found → if a user with that email exists, link the identity (only because Google verified the email)
                    else create a new user (emailVerified = true, no password)
API → issues OUR access + refresh tokens
```
- Do **not** use the Google token as your session. Always mint your own JWT.
- Identity key is Google's `sub`, not the email (emails can change).
- Setup is free: Google Cloud project, OAuth consent screen, Android OAuth client (package name + SHA-1 of your signing keys: debug **and** release).

### 4.4 Authorization & tenant isolation
- Global `JwtAuthGuard`; `@Public()` decorator for open routes
- Every service method takes `userId` from the token (never from the request body) and scopes every query
- Resource lookups use `where: { id, userId }` so another user's id returns 404
- Automated **cross-user (IDOR) tests** for every resource
- Optional defense in depth: Postgres Row-Level Security with a per-request `SET LOCAL app.user_id`

---

## 5. SMS Parsing Design (multi-bank)

### 5.1 Pipeline
```
SMS → sender matches a bank profile?  (no → ignore unless user whitelisted)
    → classify: OTP / promo / failed / balance-enquiry → ignore
    → pick templates for that bank → extract fields
    → no template match → generic fallback parser → low confidence
    → normalize → fingerprint → dedupe → review queue
```

### 5.2 Bank profiles and templates
- `Bank`: code, name, sender-ID patterns (Indian DLT headers look like `XX-BANKCODE`; verify real ones from your inbox)
- `ParserTemplate`: bank, version, kind (TRANSACTION / IGNORE), regex, field mapping, active flag
- App ships with bundled defaults; on launch it asks `GET /v1/parser-rules?sinceVersion=N` and caches updates
- Adding a new bank or fixing a format = a data change, with the shared unit tests as the safety net
- Optional, consent-based: "Report wrong parse" sends a **masked** sample (digits and names redacted) so templates can be improved

### 5.3 Parser contract
```ts
type ParsedSms = {
  bankCode: string | null;
  type: 'DEBIT' | 'CREDIT';
  amount: string;            // decimal as string
  occurredAt: string;        // ISO
  accountLast4?: string;
  merchant?: string;
  paymentMode?: PaymentMode;
  providerRef?: string;      // UPI ref / UTR
  balanceAfter?: string;
  confidence: number;        // 0..1
  smsHash: string;           // hash of sender+body+date, for "already handled"
};
```

### 5.4 Scan flow
```
App foreground
 → permission OK?
 → since = lastScanAt (stored locally) or now - 10 min (first run)
 → read inbox SMS with date > since
 → drop SMS whose smsHash is already handled (local) 
 → parse → drop non-transactions
 → POST /v1/transactions/check-duplicates (batch of providerRef + fingerprint)
 → show Review screen
 → Add → POST /v1/transactions/bulk (idempotent via clientId)
 → Skip → store smsHash as SKIPPED (local + POST /v1/sms-events)
 → lastScanAt = now
```
A fixed 10-minute window loses anything received while the app was closed longer, so the **last scan time** is the main rule. Reinstalling the app is safe because server-side dedupe still protects against double adds.

### 5.5 Duplicate protection (three layers)
1. `clientId` (UUID generated on device): retries of the same save are no-ops
2. `providerRef` unique per account when present
3. `fingerprint = sha256(account + minute + amount + type + merchant)` for SMS/import sources only

> Manual transactions get **no fingerprint**, because two identical ₹50 chai payments in one minute are legitimate.

---

## 6. Data Model (Prisma)

```prisma
generator client { provider = "prisma-client-js" }

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")   // pooled connection at runtime
  directUrl = env("DIRECT_URL")     // direct connection for migrations (syntax differs in Prisma 7+, check docs)
}

enum Role           { USER ADMIN }
enum UserStatus     { ACTIVE DISABLED }
enum AuthProvider   { LOCAL GOOGLE }
enum TokenType      { EMAIL_VERIFY PASSWORD_RESET }
enum AccountType    { BANK CASH WALLET CREDIT_CARD }
enum TxnType        { DEBIT CREDIT }
enum TxnSource      { MANUAL SMS IMPORT RECURRING }
enum PaymentMode    { UPI DEBIT_CARD CREDIT_CARD ATM NEFT IMPS RTGS CASH SALARY INTEREST REFUND BANK_CHARGE OTHER }
enum CategoryKind   { EXPENSE INCOME }
enum BudgetPeriod   { WEEKLY MONTHLY YEARLY }
enum SmsEventStatus { ADDED SKIPPED IGNORED }
enum ImportStatus   { PENDING PROCESSING DONE FAILED }
enum TemplateKind   { TRANSACTION IGNORE }

model User {
  id            String     @id @default(uuid())
  email         String     @unique
  emailVerified Boolean    @default(false)
  name          String?
  avatarUrl     String?
  passwordHash  String?              // null for Google-only users
  role          Role       @default(USER)
  status        UserStatus @default(ACTIVE)
  baseCurrency  String     @default("INR")
  timezone      String     @default("Asia/Kolkata")
  monthStartDay Int        @default(1)
  failedLogins  Int        @default(0)
  lockedUntil   DateTime?
  createdAt     DateTime   @default(now())
  updatedAt     DateTime   @updatedAt

  identities    AuthIdentity[]
  sessions      Session[]
  tokens        OneTimeToken[]
  accounts      Account[]
  categories    Category[]
  transactions  Transaction[]
  budgets       Budget[]
  rules         MerchantRule[]
  smsEvents     SmsEvent[]
  imports       ImportJob[]
  devices       DeviceToken[]
}

model AuthIdentity {
  id             String       @id @default(uuid())
  userId         String
  provider       AuthProvider
  providerUserId String               // Google "sub", or the user id for LOCAL
  createdAt      DateTime     @default(now())
  user           User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@unique([provider, providerUserId])
  @@index([userId])
}

model Session {
  id               String    @id @default(uuid())
  userId           String
  familyId         String               // groups rotated refresh tokens
  refreshTokenHash String    @unique
  deviceName       String?
  userAgent        String?
  ip               String?
  lastUsedAt       DateTime  @default(now())
  expiresAt        DateTime
  revokedAt        DateTime?
  createdAt        DateTime  @default(now())
  user             User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
  @@index([familyId])
}

model OneTimeToken {
  id        String    @id @default(uuid())
  userId    String
  type      TokenType
  tokenHash String    @unique
  expiresAt DateTime
  usedAt    DateTime?
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId, type])
}

model Bank {
  id             String   @id @default(uuid())
  code           String   @unique            // e.g. HDFC, SBI, ICICI, AXIS, KOTAK
  name           String
  senderPatterns String[]
  isActive       Boolean  @default(true)
  templates      ParserTemplate[]
  accounts       Account[]
}

model ParserTemplate {
  id        String       @id @default(uuid())
  bankId    String?                       // null = generic fallback
  kind      TemplateKind
  pattern   String                        // regex source
  fieldMap  Json                          // group -> field mapping
  version   Int
  isActive  Boolean      @default(true)
  createdAt DateTime     @default(now())
  bank      Bank?        @relation(fields: [bankId], references: [id])
  @@index([version])
}

model Account {
  id             String      @id @default(uuid())
  userId         String
  bankId         String?
  name           String
  type           AccountType
  last4          String?
  currency       String      @default("INR")
  openingBalance Decimal     @default(0) @db.Decimal(14, 2)
  isArchived     Boolean     @default(false)
  createdAt      DateTime    @default(now())
  updatedAt      DateTime    @updatedAt
  deletedAt      DateTime?
  user           User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  bank           Bank?       @relation(fields: [bankId], references: [id])
  transactions   Transaction[]
  @@index([userId])
}

model Category {
  id           String       @id @default(uuid())
  userId       String?                       // null = system default category
  name         String
  kind         CategoryKind
  icon         String?
  color        String?
  isSystem     Boolean      @default(false)
  createdAt    DateTime     @default(now())
  user         User?        @relation(fields: [userId], references: [id], onDelete: Cascade)
  transactions Transaction[]
  budgets      Budget[]
  rules        MerchantRule[]
  @@index([userId])
}

model Transaction {
  id           String       @id @default(uuid())
  userId       String
  accountId    String
  categoryId   String?
  clientId     String                        // device-generated UUID, makes writes idempotent
  type         TxnType
  amount       Decimal      @db.Decimal(14, 2)
  occurredAt   DateTime
  description  String?
  merchant     String?
  paymentMode  PaymentMode?
  balanceAfter Decimal?     @db.Decimal(14, 2)
  notes        String?
  source       TxnSource    @default(MANUAL)
  providerRef  String?                       // UPI ref / UTR
  fingerprint  String?                       // only for SMS / IMPORT sources
  isTransfer   Boolean      @default(false)
  transferGroupId String?
  createdAt    DateTime     @default(now())
  updatedAt    DateTime     @updatedAt
  deletedAt    DateTime?
  user         User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  account      Account      @relation(fields: [accountId], references: [id])
  category     Category?    @relation(fields: [categoryId], references: [id], onDelete: SetNull)

  @@unique([userId, clientId])
  @@unique([userId, fingerprint])            // nulls are distinct in Postgres, so manual rows are unaffected
  @@unique([accountId, providerRef])
  @@index([userId, occurredAt])
  @@index([accountId, occurredAt])
  @@index([categoryId])
}

model Budget {
  id         String       @id @default(uuid())
  userId     String
  categoryId String?                          // null = overall budget
  period     BudgetPeriod
  amount     Decimal      @db.Decimal(14, 2)
  startDate  DateTime
  alertAt    Int[]                            // e.g. [50, 80, 100]
  createdAt  DateTime     @default(now())
  updatedAt  DateTime     @updatedAt
  user       User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  category   Category?    @relation(fields: [categoryId], references: [id], onDelete: Cascade)
  @@index([userId, period])
}

model MerchantRule {
  id         String   @id @default(uuid())
  userId     String
  pattern    String
  categoryId String
  priority   Int      @default(0)
  createdAt  DateTime @default(now())
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  category   Category @relation(fields: [categoryId], references: [id], onDelete: Cascade)
  @@index([userId])
}

model SmsEvent {
  id        String         @id @default(uuid())
  userId    String
  smsHash   String                            // hash only, never the SMS text
  status    SmsEventStatus
  createdAt DateTime       @default(now())
  user      User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@unique([userId, smsHash])
}

model ImportJob {
  id         String       @id @default(uuid())
  userId     String
  fileName   String
  status     ImportStatus @default(PENDING)
  total      Int          @default(0)
  imported   Int          @default(0)
  duplicates Int          @default(0)
  errors     Json?
  createdAt  DateTime     @default(now())
  user       User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}

model DeviceToken {
  id        String   @id @default(uuid())
  userId    String
  token     String   @unique
  platform  String
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}

model AuditLog {
  id        String   @id @default(uuid())
  userId    String?
  action    String
  ip        String?
  meta      Json?
  createdAt DateTime @default(now())
  @@index([userId, createdAt])
}
```

Notes:
- Money is `Decimal` only. Never floats.
- Timestamps in UTC; display in the user's timezone.
- Soft delete (`deletedAt`) plus `updatedAt` on synced tables prepares for offline sync later.
- Account balance = opening balance + credits − debits (excluding soft-deleted rows).
- Index for report queries: `(userId, occurredAt)`. Add partial indexes if data grows.
- Account deletion hard-deletes everything through `onDelete: Cascade`, and `AuditLog` rows are anonymized.

---

## 7. API Design (REST, versioned `/v1`)

Conventions: JSON, `Authorization: Bearer <access>`, cursor pagination, consistent error body `{ code, message, details?, requestId }`, `Idempotency` via `clientId` on create endpoints, OpenAPI at `/docs` (disabled or protected in production).

**Auth**
- `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`
- `POST /auth/google`
- `POST /auth/verify-email`, `POST /auth/resend-verification`
- `POST /auth/forgot-password`, `POST /auth/reset-password`
- `POST /auth/change-password`, `POST /auth/set-password`
- `GET /auth/sessions`, `DELETE /auth/sessions/:id`
- `GET /me`, `PATCH /me`, `DELETE /me`

**Banks & parser rules**
- `GET /banks`
- `GET /parser-rules?sinceVersion=N`

**Accounts**: `GET/POST /accounts`, `GET/PATCH/DELETE /accounts/:id`

**Transactions**
- `GET /transactions` (from, to, accountId, categoryId, type, q, min, max, cursor, limit)
- `POST /transactions`, `GET/PATCH/DELETE /transactions/:id`
- `POST /transactions/bulk`
- `POST /transactions/check-duplicates`
- `POST /transfers`

**Categories & rules**: `GET/POST/PATCH/DELETE /categories`, `/rules`, `POST /categorize/suggest`

**Budgets**: `GET/POST /budgets`, `PATCH/DELETE /budgets/:id`, `GET /budgets/progress`

**Reports**: `GET /dashboard/summary`, `/reports/monthly`, `/reports/category-wise`, `/reports/trend`, `/reports/merchants`, `/reports/export`

**Imports**: `POST /imports`, `GET /imports/:id`, `GET /imports/:id/errors`

**SMS events**: `POST /sms-events`, `GET /sms-events?since=`

**Devices & notifications**: `POST /devices`, `DELETE /devices/:token`, `GET/PATCH /notification-settings`

**Ops (not public)**: `GET /health/live`, `GET /health/ready`, `POST /internal/jobs/:name` (secret header, used by free schedulers)

---

## 8. Mobile Screens

1. Onboarding, privacy and permission explainers
2. Login / Register / **Continue with Google** / Forgot password
3. Biometric lock
4. Dashboard
5. **Review Detected Transactions**
6. Transactions list, filters, search
7. Add / Edit transaction, transaction detail
8. Accounts list / add (with bank picker)
9. Categories and merchant rules
10. Budgets list / create / detail
11. Reports (Daily, Weekly, Monthly, Yearly) + export
12. Import statement, history, errors
13. Notifications
14. Settings: profile, SMS, security and sessions, data export, delete account

Navigation: bottom tabs (Home, Transactions, Budgets, Reports, More) with a floating **+**.

Required app states: loading skeletons, empty states, offline banner, and a **"server is waking up" retry** (free hosting sleeps).

---

## 9. Security, Privacy & Compliance

**API**
- HTTPS only, `helmet`, strict CORS, request size limits, global validation (whitelist + forbid unknown fields)
- Throttling: strict on `/auth/*`, moderate elsewhere
- No stack traces in responses; structured error filter with request ids
- Secrets only in environment variables; never in git (secret scanning in CI)
- Parameterized queries via Prisma; no raw SQL with user input
- Audit log: login, failed login, password change, session revoke, export, delete
- Dependency scanning (Dependabot, `npm audit`) and lockfile-pinned builds

**Mobile**
- Tokens in Keychain/Keystore, access token in memory only
- Local cache encrypted (MMKV encryption key kept in Keystore)
- Block screenshots on sensitive screens (`FLAG_SECURE`) as an option
- No sensitive data in logs or crash reports (scrub amounts, merchants, SMS text)
- Release builds: minify/obfuscate (R8), signing keys backed up offline

**Privacy**
- SMS text is never uploaded. Only user-confirmed fields are sent
- Explicit consent for SMS access and for any telemetry; telemetry off by default
- Data export and full deletion available in-app (supports consent/erasure expectations under India's DPDP Act and similar laws; review with a legal expert if you go public)
- Retention: delete expired sessions/tokens regularly; purge soft-deleted rows after 30 days
- Publish a plain-language privacy policy (a free static page) before inviting other users

---

## 10. Free-Tier Infrastructure

> Free tiers change often. **Re-check limits before committing.** The list below reflects the situation at planning time.

| Need | Free option | Watch out for |
|---|---|---|
| PostgreSQL | **Neon** (free plan, scale to zero, no card) | Small storage cap; first query after idle is slower. Use the pooled URL at runtime and the direct URL for migrations |
| PostgreSQL (alt) | Supabase free (use only as Postgres) | Pauses after a week of inactivity; no automatic backups |
| PostgreSQL (alt) | Aiven free | Small single node |
| Avoid | Render free Postgres | Expires after 30 days |
| API hosting | **Oracle Cloud Always Free VM** (always on, self-managed) | Signup verification, capacity varies by region, you handle OS patches, TLS, backups |
| API hosting | Render free web service | Sleeps when idle, cold starts of tens of seconds |
| API hosting | Google Cloud Run free allowance | Needs a billing account on file; scales to zero |
| HTTPS / domain | Provider subdomain, or DuckDNS / Cloudflare Tunnel on the VM | A custom domain costs money, so skip it for now |
| Scheduled jobs | `pg-boss` on an always-on VM, or **GitHub Actions cron** / cron-job.org calling `/internal/jobs/:name` | Sleeping hosts cannot run in-process timers |
| Uptime + keep-warm | UptimeRobot free pings | Respect each provider's terms |
| Push | **Firebase Cloud Messaging** | Free; needs a Firebase project |
| Google login | Google Cloud OAuth clients | Free; consent screen setup |
| Email (verify/reset) | A free transactional-email tier (e.g. Brevo or Resend) | Daily/monthly caps; needs sender verification |
| Errors | Sentry free tier | Event quota; scrub PII |
| Logs/metrics | pino JSON logs to provider logs; Grafana Cloud free if needed | Short retention |
| CI/CD | GitHub Actions | Free minutes are limited for private repos |
| Android builds | Local Gradle build, or EAS free tier | EAS queues are slow on the free plan |
| App distribution | GitHub Releases / Firebase App Distribution | Play Store has a one-time fee and strict SMS-permission policy |
| Backups | Scheduled `pg_dump` via GitHub Actions to free object storage (encrypted) | Test restores regularly |

### Recommended free stack
- **DB:** Neon free
- **API:** Oracle Always Free VM (best uptime) with Docker + Caddy, or Render free if you accept cold starts
- **Jobs:** GitHub Actions cron + `/internal/jobs`
- **Push/Auth:** Firebase + Google OAuth
- **Monitoring:** Sentry + UptimeRobot
- **Distribution:** signed APK via GitHub Releases

### Environments
- `local` (Docker Compose Postgres), `staging` (separate Neon branch/project), `production`
- Same Docker image everywhere; config only through env vars
- `prisma migrate deploy` runs in the release pipeline, never `migrate dev` in production

---

## 11. Reliability & Operations

- **Health checks:** `/health/live` and `/health/ready` (checks DB)
- **Graceful shutdown**, DB connection retry, sensible pool size (free DBs have low connection limits)
- **Timeouts and retries** with backoff in the app's API client; clear error UI
- **Backups:** daily encrypted `pg_dump`, keep 7 daily + 4 weekly, **restore drill each quarter**
- **Migrations:** backward-compatible (expand, migrate, contract); test on staging first
- **Runbooks** (short markdown): deploy, rollback, restore from backup, rotate JWT keys, revoke all sessions, add a bank parser template
- **Rollback:** keep the last two Docker image tags; DB changes stay backward compatible
- **Observability:** request id in every log line; track error rate, p95 latency, auth failures, parse-failure rate (counts only, no content)
- **Alerting:** UptimeRobot + Sentry email alerts

---

## 12. Testing Strategy

| Layer | What |
|---|---|
| `sms-parser` | Table-driven tests with masked real messages per bank: UPI debit/credit, card spend, ATM, NEFT/IMPS/RTGS, salary, interest, refund, charges, OTP, promo, failed. Add a regression case for every bug |
| API unit | Services, guards, token rotation, Google verification (mocked) |
| API e2e | Supertest + real Postgres in CI: auth flows, transactions, dedupe, budgets, reports |
| **Security** | Cross-user access tests for every endpoint, refresh-token reuse, rate-limit, expired/forged tokens |
| Money | Decimal rounding, month/week boundaries, IST vs UTC edges |
| Mobile | Component tests; manual device matrix for permission flow, SMS reading, Google sign-in |
| Load | Simple k6 run on dashboard and transaction list (k6 is free) |

CI gates on every PR: lint, typecheck, unit + e2e tests, `npm audit`, secret scan, Prisma schema validation.

---

## 13. Phased Roadmap

### Phase 0: Foundation (3-4 days)
Monorepo, lint/format, CI, Docker Compose Postgres, NestJS + Prisma skeleton, config module, logging, health checks, RN app shell with navigation and theme.

### Phase 1: Auth & Multi-user core (1.5-2 weeks)
Register/login, JWT + rotating refresh, sessions, Google Sign-In, email verification, password reset, rate limits, app lock, tenant-isolation tests.
**Done when:** two users cannot see each other's data (proven by tests), and Google and password login both work on a real device.

### Phase 2: Core finance (2-3 weeks)
Banks seed, accounts, categories (seeded), manual transactions (with `clientId` idempotency), dashboard, monthly budget.
**Done when:** a user can add, edit and delete transactions and see correct totals.

### Phase 3: Multi-bank SMS detection (2-3 weeks)
`sms-parser` package + bank profiles/templates for several banks, generic fallback, permission flow, scan since last, dedupe, review screen, skipped tracking, unparsed list, remote parser-rule updates.
**Done when:** SMS from at least three different banks are detected, edited, added once, and never reappear.

### Phase 4: Categorization & Budgets (1.5 weeks)
Merchant rules + learning, category/weekly/yearly budgets, threshold alerts, search and filters.

### Phase 5: Reports, Import, Notifications (2 weeks)
Reports and charts, CSV export, statement import with column mapping, FCM push, summaries.

### Phase 6: Production hardening (1-1.5 weeks)
Backups + restore drill, Sentry, uptime checks, load test, security review checklist, privacy policy page, signed release build, staged rollout to a few testers.

### Phase 7: Later
Recurring transactions, goals, loans, subscriptions, offline-first sync (`/sync?since=` using `updatedAt` + `deletedAt`), real-time/background SMS, receipt OCR, iOS (no SMS), PDF export.

---

## 14. Production Readiness Checklist

- [ ] All endpoints guarded; cross-user tests pass
- [ ] Refresh-token rotation and reuse detection tested
- [ ] Google ID token verification checks audience, issuer, expiry, `email_verified`
- [ ] Rate limits and lockout on auth routes
- [ ] No secrets in git; env validated at startup
- [ ] Migrations run in CI/CD; rollback documented
- [ ] Daily backups running and a restore tested
- [ ] Health checks, structured logs, Sentry, uptime alert configured
- [ ] Parser covers target banks; unparsed list works
- [ ] Release APK signed; signing keys and SHA-1 registered for Google login
- [ ] Privacy policy published; data export and delete work end to end
- [ ] Cold-start / offline / error states handled in the app

---

## 15. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Free tiers change or shut off | Keep everything Docker/Postgres-standard; documented migration path; check limits quarterly |
| Free hosting sleeps | App retry UI, keep-warm ping, or use an always-on VM |
| iOS cannot read SMS | Android-first; iOS gets manual + import later |
| Play Store SMS policy and fee | Direct APK distribution |
| SMS formats vary by bank and change | Config-driven templates, remote updates, unparsed list, statement import as source of truth |
| Not every transaction sends an SMS | Reconcile via statement import |
| Another user's data exposed | Scoped queries, tests, optional RLS |
| Account takeover | Argon2id, lockout, token rotation, session revoke, email verification |
| Data loss on free DB | Encrypted off-site backups + tested restores |
| Handling other people's financial data | Minimal data, consent, deletion, clear privacy policy; consider legal review before a public launch |

---

## 16. Decisions Taken (change if you disagree)

1. Android-first React Native with a **development build** (not Expo Go), since SMS needs native code
2. Parse SMS **on device**; backend never sees raw SMS
3. **No Redis**; jobs on Postgres (`pg-boss`) or free external cron triggers
4. Own JWT for sessions; Google is only an identity provider
5. Parser rules are **data**, updatable without an app release
6. Distribute by **APK**, not Play Store
7. Manual transactions have no fingerprint; SMS/import rows do

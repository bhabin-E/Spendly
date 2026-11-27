# Pocketwise budget tracker

Pocketwise is an npm-workspaces monorepo with an Expo mobile app and a NestJS/PostgreSQL API. The mobile client supports email registration and sign-in, secure refresh-token storage, and server-backed accounts, transactions, budgets, dashboard, and reports. See [BUDGET_TRACKER_PLAN.md](./BUDGET_TRACKER_PLAN.md) for the full roadmap and remaining features.

## Requirements

- Node.js 22.13+ but below 23, 24.3+ but below 25, or 26+ (Expo SDK 58 does not support Node 25)
- npm 11
- A reachable PostgreSQL server and an existing `pocketwise` database

## Install

```powershell
Copy-Item apps\api\.env.example apps\api\.env
```

Set `DATABASE_URL` and `DIRECT_URL` in `apps\api\.env` to your PostgreSQL connection. The example uses the local server on port `4000`, the `postgres` user, and the `pocketwise` database; replace `your-url-encoded-password` with your password. URL-encode special characters in the password (for example, `@` as `%40`). Do not commit `apps\api\.env`.

Replace `JWT_ACCESS_SECRET` with a random value of at least 32 characters. For example:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Install the npm workspace dependencies:

```powershell
npm install
```

## Run the API locally

The PostgreSQL server and database must already exist. Apply the migrations and seed the shared bank/category data once, then start the API from the repository root:

```powershell
npm run --workspace=pocketwise-api db:deploy
npm run --workspace=pocketwise-api db:seed
npm run dev:api
```

The API listens on `http://localhost:3000`. Check it with `Invoke-RestMethod http://localhost:3000/v1/health/ready`. Interactive OpenAPI docs are available at `/docs` outside production. Configure `GOOGLE_CLIENT_IDS`, `RESEND_API_KEY`, and `EMAIL_FROM` to enable Google sign-in and email delivery. In development without an email provider, registration/reset responses return one-time tokens for local testing.

`DATABASE_URL` is used by the API at runtime and `DIRECT_URL` by Prisma migrations.

## Run the mobile app

```powershell
Copy-Item apps\mobile\.env.example apps\mobile\.env
npm run dev:mobile
```

Start the API first. The sample mobile API URL targets the Android emulator (`10.0.2.2`); use `http://localhost:3000/v1` for web/iOS simulators or your computer's LAN IP for a physical phone. Refresh tokens are stored with Expo SecureStore on Android/iOS; web sign-in is memory-only and is cleared when the page reloads.

### Android SMS scanning

SMS scanning is Android-only and requires an Expo development build; Expo Go does not include the native SMS reader. Install Android Studio/SDK and a JDK and connect an Android device or start an emulator. From the repository root, create and install the development build the first time:

```powershell
npm exec --workspace=pocketwise-mobile -- expo run:android
```

For later sessions, start Metro with:

```powershell
npm run dev:mobile
```

In the app, enable SMS scanning when adding or editing a bank account. Choose either "Since last scan" or a rolling window, set a custom history from 1 to 2160 hours, and optionally skip the initial scan. Android will request SMS access. Matching messages are parsed on-device and presented for editing; transactions are only saved after you confirm. Raw SMS text is not uploaded; only confirmed transaction fields and message hashes/statuses are sent to the API. SMS permission is restricted by Google Play policy, so store distribution may require eligibility/approval; local development builds can be used to test the feature.

## Checks

```powershell
npm run typecheck:api
npm run test:api
npm run test:e2e:api
npm run build:api
npm run --workspace=pocketwise-api lint
npm run typecheck:mobile
npm run test:mobile
```

The API unit and HTTP-boundary tests use a mocked database. Migration/seed commands use the PostgreSQL connection configured in `apps\api\.env`.

## Current backend coverage

The API includes email/password and Google authentication, verification/reset tokens, rotating refresh tokens, session management, user profile/deletion, accounts, banks/parser-rule reads, categories, merchant categorization rules, transactions/transfers, budgets, dashboard/reports/CSV export, SMS-event hashes, and database health probes.

Statement imports, notification/device-token delivery, bank-specific SMS templates, background jobs, production backups/monitoring, and production deployment remain roadmap work. SMS currently uses a conservative generic on-device parser and requires human review; bank sender patterns are intentionally not seeded until verified. The older local SQLite demo database is not used by the signed-in flow.

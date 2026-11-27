# Pocketwise API

NestJS 11 REST API using Prisma 7 and PostgreSQL. From the repository root, follow the setup and checks in [the main README](../../README.md).

## Local operations

```powershell
Copy-Item .env.example .env
npm run db:migrate
npm run db:seed
npm run start:dev
```

Configure both `DATABASE_URL` and `DIRECT_URL` in `.env`. The former is the runtime connection; the latter is used by Prisma migrations. Do not commit `.env` or production credentials.

`GET /v1/health/live` is the liveness probe and `GET /v1/health/ready` checks PostgreSQL. OpenAPI docs are served at `/docs` only outside production. Auth and application endpoints are under `/v1`.

The checked-in initial migration is generated from `prisma/schema.prisma`. Use `db:migrate` only for local development; production releases should run `db:deploy`.

CREATE TYPE "SmsScanMode" AS ENUM ('SINCE_LAST_SCAN', 'ROLLING_WINDOW');

ALTER TABLE "Account"
ADD COLUMN "smsScanningEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "smsScanMode" "SmsScanMode" NOT NULL DEFAULT 'SINCE_LAST_SCAN',
ADD COLUMN "smsHistoryMinutes" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN "smsLastScannedAt" TIMESTAMP(3);

ALTER TABLE "Account"
ADD CONSTRAINT "Account_smsHistoryMinutes_check"
CHECK ("smsHistoryMinutes" >= 60 AND "smsHistoryMinutes" <= 129600);

import type { TransactionType } from "../types";

export interface SmsReviewCandidate {
  smsHash: string;
  clientId: string;
  accountId: string;
  description: string;
  merchant: string;
  amountCents: number;
  type: TransactionType;
  occurredAt: string;
}

export interface ParsedSmsTransaction {
  description: string;
  merchant: string;
  amountCents: number;
  type: TransactionType;
}

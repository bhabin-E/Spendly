import type { BudgetPeriod } from "../types";
import type { SmsReviewCandidate } from "../sms/types";
import type { NavigatorScreenParams } from "@react-navigation/native";

export type RootStackParamList = {
  Main: NavigatorScreenParams<TabParamList> | undefined;
  TransactionEditor: { transactionId?: string } | undefined;
  AccountEditor: { accountId?: string } | undefined;
  BudgetEditor: undefined;
  SmsReview: {
    candidates: SmsReviewCandidate[];
    cursorUpdates: { accountId: string; scannedAt: string }[];
  };
};

export type TabParamList = {
  Home: undefined;
  Transactions: undefined;
  Budgets: undefined;
  Reports: undefined;
  More: undefined;
};

export type BudgetEditorParams = { period: BudgetPeriod };

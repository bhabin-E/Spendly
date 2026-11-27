export type TransactionType = "DEBIT" | "CREDIT";
export type AccountType = "BANK" | "CASH" | "WALLET" | "CREDIT_CARD";
export type SmsScanMode = "SINCE_LAST_SCAN" | "ROLLING_WINDOW";
export type BudgetPeriod = "WEEKLY" | "MONTHLY" | "YEARLY";
export type CategoryKind = "EXPENSE" | "INCOME";

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  last4: string | null;
  openingBalanceCents: number;
  balanceCents: number;
  smsScanningEnabled: boolean;
  smsScanMode: SmsScanMode;
  smsHistoryMinutes: number;
  smsLastScannedAt: string | null;
}

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string | null;
  color: string | null;
}

export interface Transaction {
  id: string;
  clientId: string;
  description: string;
  amountCents: number;
  type: TransactionType;
  category: string;
  categoryId: string | null;
  accountId: string;
  accountName: string;
  occurredAt: string;
  isTransfer: boolean;
}

export interface Budget {
  id: string;
  categoryId: string | null;
  category: string | null;
  amountCents: number;
  spentCents: number;
  percentage: number;
  period: BudgetPeriod;
}

export interface FinanceSnapshot {
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  categories: Category[];
  balanceCents: number;
  incomeCents: number;
  expenseCents: number;
  savingsRate: number;
  categoryTotals: { category: string; amountCents: number }[];
}

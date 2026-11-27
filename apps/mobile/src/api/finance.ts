import { apiRequest } from "./client";
import type {
  Account,
  AccountType,
  Budget,
  BudgetPeriod,
  Category,
  CategoryKind,
  FinanceSnapshot,
  SmsScanMode,
  Transaction,
  TransactionType,
} from "../types";

interface ApiAccount {
  id: string;
  name: string;
  type: AccountType;
  last4: string | null;
  openingBalance: string;
  balance?: string;
  isArchived: boolean;
  smsScanningEnabled: boolean;
  smsScanMode: SmsScanMode;
  smsHistoryMinutes: number;
  smsLastScannedAt: string | null;
}

interface ApiSmsEvent {
  id: string;
  smsHash: string;
  status: "ADDED" | "SKIPPED" | "IGNORED";
  createdAt: string;
}

interface ApiCategory {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string | null;
  color: string | null;
}

interface ApiTransaction {
  id: string;
  clientId: string;
  accountId: string;
  type: TransactionType;
  amount: string;
  occurredAt: string;
  description: string | null;
  merchant: string | null;
  isTransfer: boolean;
  account: { name: string };
  category: { id: string; name: string } | null;
}

interface ApiBudgetProgress {
  id: string;
  categoryId: string | null;
  category: { id: string; name: string } | null;
  period: BudgetPeriod;
  amount: string;
  spent: string;
  percentage: number;
}

interface ApiDashboard {
  baseCurrency: string;
  balances: { currency: string; amount: string }[];
  income: string;
  expenses: string;
  savingsRate: number;
}

interface ApiCategoryReportItem {
  category: ApiCategory | null;
  type: TransactionType;
  amount: string;
}

interface ApiTransactionPage {
  items: ApiTransaction[];
  nextCursor: string | null;
}

export interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}

export interface CategoryReportItem {
  category: string;
  amountCents: number;
}

export async function loadFinanceSnapshot(): Promise<{
  snapshot: FinanceSnapshot;
  nextCursor: string | null;
}> {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const to = now.toISOString();
  const range = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

  const [
    accountsResponse,
    categoriesResponse,
    budgetResponse,
    dashboard,
    report,
    page,
  ] = await Promise.all([
    apiRequest<ApiAccount[]>("/accounts"),
    apiRequest<ApiCategory[]>("/categories"),
    apiRequest<ApiBudgetProgress[]>("/budgets/progress"),
    apiRequest<ApiDashboard>("/dashboard/summary"),
    apiRequest<{ items: ApiCategoryReportItem[] }>(
      `/reports/category-wise${range}`,
    ),
    loadTransactionPage(),
  ]);

  const accounts: Account[] = accountsResponse
    .filter((account) => !account.isArchived)
    .map((account) => ({
      id: account.id,
      name: account.name,
      type: account.type,
      last4: account.last4,
      openingBalanceCents: toCents(account.openingBalance),
      balanceCents: toCents(account.balance ?? account.openingBalance),
      smsScanningEnabled: account.smsScanningEnabled,
      smsScanMode: account.smsScanMode,
      smsHistoryMinutes: account.smsHistoryMinutes,
      smsLastScannedAt: account.smsLastScannedAt,
    }));

  const categories: Category[] = categoriesResponse.map((category) => ({
    ...category,
  }));
  const budgets: Budget[] = budgetResponse.map((budget) => ({
    id: budget.id,
    categoryId: budget.categoryId,
    category: budget.category?.name ?? null,
    amountCents: toCents(budget.amount),
    spentCents: toCents(budget.spent),
    percentage: budget.percentage,
    period: budget.period,
  }));
  const balance = dashboard.balances.find(
    (item) => item.currency === dashboard.baseCurrency,
  );
  const categoryTotals = report.items
    .filter((item) => item.type === "DEBIT" && item.category)
    .map((item) => ({
      category: item.category?.name ?? "Other Expense",
      amountCents: toCents(item.amount),
    }))
    .sort((left, right) => right.amountCents - left.amountCents);

  return {
    snapshot: {
      accounts,
      transactions: page.items,
      budgets,
      categories,
      balanceCents: toCents(balance?.amount ?? "0"),
      incomeCents: toCents(dashboard.income),
      expenseCents: toCents(dashboard.expenses),
      savingsRate: dashboard.savingsRate,
      categoryTotals,
    },
    nextCursor: page.nextCursor,
  };
}

export async function loadTransactionPage(
  cursor?: string,
): Promise<TransactionPage> {
  const params = new URLSearchParams({ limit: "100" });
  if (cursor) params.set("cursor", cursor);
  const page = await apiRequest<ApiTransactionPage>(
    `/transactions?${params.toString()}`,
  );
  return {
    items: page.items.map(mapTransaction),
    nextCursor: page.nextCursor,
  };
}

export async function saveTransaction(input: {
  id?: string;
  clientId: string;
  description: string;
  amountCents: number;
  type: TransactionType;
  categoryId: string;
  accountId: string;
  occurredAt?: string;
  merchant?: string;
  source?: "MANUAL" | "SMS";
}) {
  const body = {
    accountId: input.accountId,
    categoryId: input.categoryId,
    type: input.type,
    amount: fromCents(input.amountCents),
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    description: input.description.trim(),
    ...(input.merchant ? { merchant: input.merchant.trim() } : {}),
  };
  if (input.id) {
    return apiRequest<ApiTransaction>(`/transactions/${input.id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  }
  return apiRequest<ApiTransaction>("/transactions", {
    method: "POST",
    body: JSON.stringify({
      ...body,
      clientId: input.clientId,
      source: input.source ?? "MANUAL",
    }),
  });
}

export async function saveAccount(input: {
  name: string;
  type: AccountType;
  last4: string;
  openingBalanceCents: number;
  smsScanningEnabled: boolean;
  smsScanMode: SmsScanMode;
  smsHistoryMinutes: number;
  skipInitialSmsScan: boolean;
}) {
  const account = await apiRequest<ApiAccount>("/accounts", {
    method: "POST",
    body: JSON.stringify({
      name: input.name.trim(),
      type: input.type,
      last4: input.last4.trim() || undefined,
      openingBalance: fromCents(input.openingBalanceCents),
      currency: "INR",
      smsScanningEnabled: input.smsScanningEnabled,
      smsScanMode: input.smsScanMode,
      smsHistoryMinutes: input.smsHistoryMinutes,
      skipInitialSmsScan: input.skipInitialSmsScan,
    }),
  });
  return mapAccount(account);
}

export async function updateAccount(input: {
  id: string;
  name: string;
  last4: string;
  openingBalanceCents: number;
  smsScanningEnabled: boolean;
  smsScanMode: SmsScanMode;
  smsHistoryMinutes: number;
  restartSmsScan: boolean;
}) {
  const account = await apiRequest<ApiAccount>(`/accounts/${input.id}`, {
    method: "PATCH",
    body: JSON.stringify({
      name: input.name.trim(),
      last4: input.last4.trim() || undefined,
      openingBalance: fromCents(input.openingBalanceCents),
      smsScanningEnabled: input.smsScanningEnabled,
      smsScanMode: input.smsScanMode,
      smsHistoryMinutes: input.smsHistoryMinutes,
      restartSmsScan: input.restartSmsScan,
    }),
  });
  return mapAccount(account);
}

export function updateSmsScanCursor(id: string, scannedAt: string) {
  return apiRequest<ApiAccount>(`/accounts/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ smsLastScannedAt: scannedAt }),
  });
}

export function loadSmsEvents(since?: string) {
  const query = since ? `?since=${encodeURIComponent(since)}` : "";
  return apiRequest<ApiSmsEvent[]>(`/sms-events${query}`);
}

export function saveSmsEvents(
  events: { smsHash: string; status: ApiSmsEvent["status"] }[],
) {
  return apiRequest<{ created: number }>("/sms-events", {
    method: "POST",
    body: JSON.stringify({ events }),
  });
}

export function saveBudget(input: {
  categoryId?: string;
  amountCents: number;
  period: BudgetPeriod;
}) {
  return apiRequest<ApiBudgetProgress>("/budgets", {
    method: "POST",
    body: JSON.stringify({
      categoryId: input.categoryId,
      amount: fromCents(input.amountCents),
      period: input.period,
      startDate: periodStart(input.period),
      alertAt: [50, 80, 100],
    }),
  });
}

export function deleteTransaction(id: string) {
  return apiRequest<{ message: string }>(`/transactions/${id}`, {
    method: "DELETE",
  });
}

export function restoreTransaction(id: string) {
  return apiRequest<ApiTransaction>(`/transactions/${id}/restore`, {
    method: "POST",
  });
}

function mapTransaction(transaction: ApiTransaction): Transaction {
  return {
    id: transaction.id,
    clientId: transaction.clientId,
    description:
      transaction.description ?? transaction.merchant ?? "Transaction",
    amountCents: toCents(transaction.amount),
    type: transaction.type,
    category:
      transaction.category?.name ??
      (transaction.isTransfer ? "Transfer" : "Other Expense"),
    categoryId: transaction.category?.id ?? null,
    accountId: transaction.accountId,
    accountName: transaction.account.name,
    occurredAt: transaction.occurredAt,
    isTransfer: transaction.isTransfer,
  };
}

function mapAccount(account: ApiAccount): Account {
  const openingBalanceCents = toCents(account.openingBalance);
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    last4: account.last4,
    openingBalanceCents,
    balanceCents: toCents(account.balance ?? account.openingBalance),
    smsScanningEnabled: account.smsScanningEnabled,
    smsScanMode: account.smsScanMode,
    smsHistoryMinutes: account.smsHistoryMinutes,
    smsLastScannedAt: account.smsLastScannedAt,
  };
}

function toCents(amount: string | number) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) {
    throw new Error("The API returned an invalid currency amount.");
  }
  const cents = Math.round(numericAmount * 100);
  if (!Number.isSafeInteger(cents)) {
    throw new Error("The API returned an amount outside the supported range.");
  }
  return cents;
}

function fromCents(amountCents: number) {
  if (!Number.isSafeInteger(amountCents)) {
    throw new Error("Enter a valid currency amount.");
  }
  return (amountCents / 100).toFixed(2);
}

function periodStart(period: BudgetPeriod) {
  const now = new Date();
  if (period === "WEEKLY") {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return monday.toISOString();
  }
  if (period === "YEARLY") {
    return new Date(now.getFullYear(), 0, 1).toISOString();
  }
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
}

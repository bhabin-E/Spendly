import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  deleteTransaction as deleteApiTransaction,
  loadFinanceSnapshot,
  loadTransactionPage,
  restoreTransaction as restoreApiTransaction,
  saveAccount as saveApiAccount,
  saveBudget as saveApiBudget,
  saveTransaction as saveApiTransaction,
  updateAccount as updateApiAccount,
} from "../api/finance";
import { useAuth } from "../auth/auth-context";
import type {
  AccountType,
  Account,
  BudgetPeriod,
  FinanceSnapshot,
  SmsScanMode,
  TransactionType,
} from "../types";

interface FinanceContextValue extends FinanceSnapshot {
  loading: boolean;
  loadingMore: boolean;
  hasMoreTransactions: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  loadMoreTransactions: () => Promise<void>;
  addTransaction: (input: {
    id?: string;
    clientId: string;
    description: string;
    amountCents: number;
    type: TransactionType;
    category: string;
    accountId: string;
    occurredAt?: string;
    merchant?: string;
    source?: "MANUAL" | "SMS";
  }) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  restoreTransaction: (id: string) => Promise<void>;
  addAccount: (input: {
    name: string;
    type: AccountType;
    last4: string;
    openingBalanceCents: number;
    smsScanningEnabled: boolean;
    smsScanMode: SmsScanMode;
    smsHistoryMinutes: number;
    skipInitialSmsScan: boolean;
  }) => Promise<Account>;
  updateAccount: (input: {
    id: string;
    name: string;
    last4: string;
    openingBalanceCents: number;
    smsScanningEnabled: boolean;
    smsScanMode: SmsScanMode;
    smsHistoryMinutes: number;
    restartSmsScan: boolean;
  }) => Promise<Account>;
  addBudget: (input: {
    category: string | null;
    amountCents: number;
    period: BudgetPeriod;
  }) => Promise<void>;
}

const emptySnapshot: FinanceSnapshot = {
  accounts: [],
  transactions: [],
  budgets: [],
  categories: [],
  balanceCents: 0,
  incomeCents: 0,
  expenseCents: 0,
  savingsRate: 0,
  categoryTotals: [],
};
const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: React.PropsWithChildren) {
  const { user } = useAuth();
  const [snapshot, setSnapshot] = useState(emptySnapshot);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMoreTransactions, setHasMoreTransactions] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextCursor = useRef<string | null>(null);

  const refreshSnapshot = useCallback(async () => {
    const result = await loadFinanceSnapshot();
    setSnapshot(result.snapshot);
    nextCursor.current = result.nextCursor;
    setHasMoreTransactions(Boolean(result.nextCursor));
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await refreshSnapshot();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [refreshSnapshot]);

  useEffect(() => {
    if (!user) {
      setSnapshot(emptySnapshot);
      setError(null);
      nextCursor.current = null;
      setHasMoreTransactions(false);
      setLoading(false);
      return;
    }
    void refresh();
  }, [user, refresh]);

  const loadMoreTransactions = useCallback(async () => {
    const cursor = nextCursor.current;
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await loadTransactionPage(cursor);
      setError(null);
      setSnapshot((current) => {
        const existingIds = new Set(current.transactions.map(({ id }) => id));
        return {
          ...current,
          transactions: [
            ...current.transactions,
            ...page.items.filter(({ id }) => !existingIds.has(id)),
          ],
        };
      });
      nextCursor.current = page.nextCursor;
      setHasMoreTransactions(Boolean(page.nextCursor));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore]);

  const addTransaction = useCallback(
    async (input: Parameters<FinanceContextValue["addTransaction"]>[0]) => {
      const kind = input.type === "DEBIT" ? "EXPENSE" : "INCOME";
      const category = snapshot.categories.find(
        (item) => item.name === input.category && item.kind === kind,
      );
      if (!category)
        throw new Error(
          "That category is no longer available. Refresh and try again.",
        );
      await saveApiTransaction({ ...input, categoryId: category.id });
      await refreshSnapshot();
    },
    [refreshSnapshot, snapshot.categories],
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      await deleteApiTransaction(id);
      await refreshSnapshot();
    },
    [refreshSnapshot],
  );

  const restoreTransaction = useCallback(
    async (id: string) => {
      await restoreApiTransaction(id);
      await refreshSnapshot();
    },
    [refreshSnapshot],
  );

  const addAccount = useCallback(
    async (input: Parameters<FinanceContextValue["addAccount"]>[0]) => {
      const account = await saveApiAccount(input);
      await refreshSnapshot();
      return account;
    },
    [refreshSnapshot],
  );

  const updateAccount = useCallback(
    async (input: Parameters<FinanceContextValue["updateAccount"]>[0]) => {
      const account = await updateApiAccount(input);
      await refreshSnapshot();
      return account;
    },
    [refreshSnapshot],
  );

  const addBudget = useCallback(
    async (input: Parameters<FinanceContextValue["addBudget"]>[0]) => {
      const category = input.category
        ? snapshot.categories.find(
            (item) => item.name === input.category && item.kind === "EXPENSE",
          )
        : undefined;
      if (input.category && !category) {
        throw new Error(
          "That category is no longer available. Refresh and try again.",
        );
      }
      await saveApiBudget({
        amountCents: input.amountCents,
        period: input.period,
        categoryId: category?.id,
      });
      await refreshSnapshot();
    },
    [refreshSnapshot, snapshot.categories],
  );

  const value = useMemo(
    () => ({
      ...snapshot,
      loading,
      loadingMore,
      hasMoreTransactions,
      error,
      refresh,
      loadMoreTransactions,
      addTransaction,
      deleteTransaction,
      restoreTransaction,
      addAccount,
      updateAccount,
      addBudget,
    }),
    [
      snapshot,
      loading,
      loadingMore,
      hasMoreTransactions,
      error,
      refresh,
      loadMoreTransactions,
      addTransaction,
      deleteTransaction,
      restoreTransaction,
      addAccount,
      updateAccount,
      addBudget,
    ],
  );

  return (
    <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
  );
}

export function useFinance() {
  const context = useContext(FinanceContext);
  if (!context)
    throw new Error("useFinance must be used inside FinanceProvider.");
  return context;
}

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Could not load your finance data.";
}

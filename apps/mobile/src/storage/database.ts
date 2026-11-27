import * as Crypto from "expo-crypto";
import * as SQLite from "expo-sqlite";

import type {
  Account,
  AccountType,
  Budget,
  BudgetPeriod,
  Transaction,
  TransactionType,
} from "../types";

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

type LocalAccount = Pick<
  Account,
  "id" | "name" | "type" | "last4" | "openingBalanceCents"
>;
type LocalTransaction = Omit<Transaction, "categoryId" | "isTransfer">;
type LocalBudget = Omit<Budget, "categoryId" | "spentCents" | "percentage">;

interface LocalFinanceSnapshot {
  accounts: LocalAccount[];
  transactions: LocalTransaction[];
  budgets: LocalBudget[];
}

function getDatabase() {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync("budget-tracker.db").catch(
      (error: unknown) => {
        databasePromise = null;
        throw error;
      },
    );
  }
  return databasePromise;
}

export async function initializeDatabase(): Promise<LocalFinanceSnapshot> {
  const db = await getDatabase();
  await db.execAsync(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      last4 TEXT,
      opening_balance_cents INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY NOT NULL,
      client_id TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      type TEXT NOT NULL CHECK (type IN ('DEBIT', 'CREDIT')),
      category TEXT NOT NULL,
      account_id TEXT NOT NULL REFERENCES accounts(id),
      occurred_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY NOT NULL,
      category TEXT,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      period TEXT NOT NULL CHECK (period IN ('WEEKLY', 'MONTHLY', 'YEARLY'))
    );
    CREATE INDEX IF NOT EXISTS transactions_occurred_at_idx ON transactions(occurred_at);
    CREATE INDEX IF NOT EXISTS transactions_account_id_idx ON transactions(account_id);
  `);
  const transactionColumns = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(transactions)",
  );
  if (!transactionColumns.some((column) => column.name === "deleted_at")) {
    await db.execAsync("ALTER TABLE transactions ADD COLUMN deleted_at TEXT");
  }

  const accountCount = await db.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) AS count FROM accounts",
  );
  if (accountCount?.count === 0) {
    await seedDatabase(db);
  }

  return loadSnapshot(db);
}

async function seedDatabase(db: SQLite.SQLiteDatabase) {
  const now = new Date();
  const atDay = (day: number, hour: number) => {
    const date = new Date(now.getFullYear(), now.getMonth(), day, hour, 0, 0);
    return date.toISOString();
  };
  const bankId = Crypto.randomUUID();
  const cashId = Crypto.randomUUID();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "INSERT INTO accounts (id, name, type, last4, opening_balance_cents) VALUES (?, ?, ?, ?, ?)",
      bankId,
      "Everyday account",
      "BANK",
      "4821",
      148_500_00,
    );
    await db.runAsync(
      "INSERT INTO accounts (id, name, type, last4, opening_balance_cents) VALUES (?, ?, ?, ?, ?)",
      cashId,
      "Cash wallet",
      "CASH",
      null,
      4_800_00,
    );

    const sampleTransactions = [
      [
        "Groceries at FreshMart",
        4_250_00,
        "DEBIT",
        "Food & drink",
        bankId,
        atDay(24, 18),
      ],
      ["Monthly salary", 82_000_00, "CREDIT", "Salary", bankId, atDay(22, 9)],
      ["Metro card top-up", 650_00, "DEBIT", "Transport", bankId, atDay(21, 8)],
      [
        "Lunch at Green Bowl",
        540_00,
        "DEBIT",
        "Food & drink",
        cashId,
        atDay(20, 13),
      ],
      ["Electricity bill", 2_180_00, "DEBIT", "Bills", bankId, atDay(18, 11)],
      ["Bookstore", 1_250_00, "DEBIT", "Shopping", bankId, atDay(16, 16)],
      ["Pharmacy", 380_00, "DEBIT", "Health", cashId, atDay(14, 10)],
      [
        "Streaming subscription",
        499_00,
        "DEBIT",
        "Entertainment",
        bankId,
        atDay(12, 20),
      ],
    ] as const;

    for (const [
      description,
      amountCents,
      type,
      category,
      accountId,
      occurredAt,
    ] of sampleTransactions) {
      await db.runAsync(
        `INSERT INTO transactions
          (id, client_id, description, amount_cents, type, category, account_id, occurred_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        Crypto.randomUUID(),
        Crypto.randomUUID(),
        description,
        amountCents,
        type,
        category,
        accountId,
        occurredAt,
      );
    }

    await db.runAsync(
      "INSERT INTO budgets (id, category, amount_cents, period) VALUES (?, ?, ?, ?)",
      Crypto.randomUUID(),
      "Food & drink",
      18_000_00,
      "MONTHLY",
    );
    await db.runAsync(
      "INSERT INTO budgets (id, category, amount_cents, period) VALUES (?, ?, ?, ?)",
      Crypto.randomUUID(),
      "Transport",
      6_000_00,
      "MONTHLY",
    );
    await db.runAsync(
      "INSERT INTO budgets (id, category, amount_cents, period) VALUES (?, ?, ?, ?)",
      Crypto.randomUUID(),
      null,
      55_000_00,
      "MONTHLY",
    );
  });
}

export async function loadSnapshot(
  existingDb?: SQLite.SQLiteDatabase,
): Promise<LocalFinanceSnapshot> {
  const db = existingDb ?? (await getDatabase());
  const accounts = await db.getAllAsync<AccountRow>(
    "SELECT id, name, type, last4, opening_balance_cents AS openingBalanceCents FROM accounts ORDER BY name",
  );
  const transactions = await db.getAllAsync<TransactionRow>(
    `SELECT t.id, t.client_id AS clientId, t.description, t.amount_cents AS amountCents,
       t.type, t.category, t.account_id AS accountId, a.name AS accountName, t.occurred_at AS occurredAt
     FROM transactions t JOIN accounts a ON a.id = t.account_id
     WHERE t.deleted_at IS NULL
     ORDER BY t.occurred_at DESC`,
  );
  const budgets = await db.getAllAsync<BudgetRow>(
    "SELECT id, category, amount_cents AS amountCents, period FROM budgets ORDER BY category",
  );

  return {
    accounts: accounts.map((account) => ({
      ...account,
      type: account.type as AccountType,
      openingBalanceCents: Number(account.openingBalanceCents),
    })),
    transactions: transactions.map((transaction) => ({
      ...transaction,
      type: transaction.type as TransactionType,
      amountCents: Number(transaction.amountCents),
    })),
    budgets: budgets.map((budget) => ({
      ...budget,
      period: budget.period as BudgetPeriod,
      amountCents: Number(budget.amountCents),
    })),
  };
}

interface AccountRow extends Omit<
  LocalAccount,
  "type" | "openingBalanceCents"
> {
  type: string;
  openingBalanceCents: number;
}

interface TransactionRow extends Omit<
  LocalTransaction,
  "type" | "amountCents"
> {
  type: string;
  amountCents: number;
}

interface BudgetRow extends Omit<LocalBudget, "period" | "amountCents"> {
  period: string;
  amountCents: number;
}

export async function saveTransaction(input: {
  id?: string;
  clientId?: string;
  description: string;
  amountCents: number;
  type: TransactionType;
  category: string;
  accountId: string;
}) {
  const db = await getDatabase();
  const trimmedDescription = input.description.trim();
  if (
    !trimmedDescription ||
    !Number.isSafeInteger(input.amountCents) ||
    input.amountCents <= 0
  ) {
    throw new Error("Enter a description and a valid amount.");
  }

  if (input.id) {
    await db.runAsync(
      `UPDATE transactions
       SET description = ?, amount_cents = ?, type = ?, category = ?, account_id = ?
       WHERE id = ?`,
      trimmedDescription,
      input.amountCents,
      input.type,
      input.category,
      input.accountId,
      input.id,
    );
    return;
  }

  await db.runAsync(
    `INSERT INTO transactions
      (id, client_id, description, amount_cents, type, category, account_id, occurred_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(client_id) DO NOTHING`,
    Crypto.randomUUID(),
    input.clientId ?? Crypto.randomUUID(),
    trimmedDescription,
    input.amountCents,
    input.type,
    input.category,
    input.accountId,
    new Date().toISOString(),
  );
}

export async function deleteTransaction(id: string) {
  const db = await getDatabase();
  await db.runAsync(
    "UPDATE transactions SET deleted_at = ? WHERE id = ?",
    new Date().toISOString(),
    id,
  );
}

export async function restoreTransaction(id: string) {
  const db = await getDatabase();
  await db.runAsync(
    "UPDATE transactions SET deleted_at = NULL WHERE id = ?",
    id,
  );
}

export async function saveAccount(input: {
  name: string;
  type: AccountType;
  last4: string;
  openingBalanceCents: number;
}) {
  const db = await getDatabase();
  const name = input.name.trim();
  const last4 = input.last4.trim();
  if (!name || (last4 && !/^\d{4}$/.test(last4))) {
    throw new Error(
      "Enter an account name and, if provided, exactly four account digits.",
    );
  }
  if (
    !Number.isSafeInteger(input.openingBalanceCents) ||
    input.openingBalanceCents < 0
  ) {
    throw new Error("Enter a valid opening balance.");
  }

  await db.runAsync(
    `INSERT INTO accounts (id, name, type, last4, opening_balance_cents)
     VALUES (?, ?, ?, ?, ?)`,
    Crypto.randomUUID(),
    name,
    input.type,
    last4 || null,
    input.openingBalanceCents,
  );
}

export async function saveBudget(input: {
  category: string | null;
  amountCents: number;
  period: BudgetPeriod;
}) {
  const db = await getDatabase();
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    throw new Error("Enter a valid budget amount.");
  }

  await db.runAsync(
    "INSERT INTO budgets (id, category, amount_cents, period) VALUES (?, ?, ?, ?)",
    Crypto.randomUUID(),
    input.category,
    input.amountCents,
    input.period,
  );
}

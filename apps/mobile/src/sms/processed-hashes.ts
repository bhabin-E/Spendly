import * as SQLite from "expo-sqlite";

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getSmsDatabase() {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync("pocketwise-sms.db").catch(
      (error: unknown) => {
        databasePromise = null;
        throw error;
      },
    );
  }
  const database = await databasePromise;
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS processed_sms_hashes (
      sms_hash TEXT PRIMARY KEY NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('ADDED', 'SKIPPED'))
    );
  `);
  return database;
}

export async function getProcessedSmsHashes() {
  const database = await getSmsDatabase();
  const events = await database.getAllAsync<{ sms_hash: string }>(
    "SELECT sms_hash FROM processed_sms_hashes",
  );
  return events.map((event) => event.sms_hash);
}

export async function rememberProcessedSmsHash(
  smsHash: string,
  status: "ADDED" | "SKIPPED",
) {
  const database = await getSmsDatabase();
  await database.runAsync(
    `INSERT INTO processed_sms_hashes (sms_hash, status)
     VALUES (?, ?)
     ON CONFLICT(sms_hash) DO UPDATE SET status = excluded.status`,
    smsHash,
    status,
  );
}

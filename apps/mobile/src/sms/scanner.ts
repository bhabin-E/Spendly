import * as Crypto from "expo-crypto";
import { PermissionsAndroid, Platform } from "react-native";

import {
  loadSmsEvents,
  saveSmsEvents,
  updateSmsScanCursor,
} from "../api/finance";
import type { Account } from "../types";
import { getInboxMessages } from "../../modules/pocketwise-sms/src";
import { parseSmsTransaction } from "./parser";
import {
  getProcessedSmsHashes,
  rememberProcessedSmsHash,
} from "./processed-hashes";
import type { SmsReviewCandidate } from "./types";

const PAGE_SIZE = 200;
const MAX_MESSAGES_PER_SCAN = 10_000;

export async function scanSmsForAccounts(accounts: Account[]): Promise<{
  candidates: SmsReviewCandidate[];
  cursorUpdates: { accountId: string; scannedAt: string }[];
}> {
  const enabledAccounts = accounts.filter(
    (account) => account.type === "BANK" && account.smsScanningEnabled,
  );
  if (enabledAccounts.length === 0) {
    return { candidates: [], cursorUpdates: [] };
  }
  if (Platform.OS !== "android") {
    throw new Error(
      "SMS inbox scanning is currently available only on Android.",
    );
  }

  const permission = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    {
      title: "Allow Pocketwise to review bank SMS",
      message:
        "Pocketwise reads messages on this device to find possible account transactions. Message text stays on your phone, and nothing is added without your confirmation.",
      buttonPositive: "Allow",
      buttonNegative: "Not now",
    },
  );
  if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
    throw new Error(
      "SMS permission was not granted. You can enable it in Android Settings and try scanning again.",
    );
  }

  const oldestCursor = enabledAccounts
    .map((account) => account.smsLastScannedAt)
    .filter((value): value is string => value !== null)
    .sort()[0];
  const [recordedEvents, localHashes] = await Promise.all([
    loadSmsEvents(oldestCursor),
    getProcessedSmsHashes(),
  ]);
  const knownHashes = new Set([
    ...recordedEvents.map((event) => event.smsHash),
    ...localHashes,
  ]);
  const candidates: SmsReviewCandidate[] = [];
  const queuedHashes = new Set<string>();
  const cursorUpdates: { accountId: string; scannedAt: string }[] = [];

  for (const account of enabledAccounts) {
    const now = Date.now();
    const rollingStart = now - account.smsHistoryMinutes * 60_000;
    const start =
      account.smsScanMode === "ROLLING_WINDOW" || !account.smsLastScannedAt
        ? rollingStart
        : new Date(account.smsLastScannedAt).getTime();
    if (!Number.isFinite(start)) {
      throw new Error(`The SMS scan time for ${account.name} is invalid.`);
    }

    let afterDate = start - 1;
    let afterId = -1;
    let scannedCount = 0;
    while (true) {
      const messages = await getInboxMessages(
        start,
        now,
        afterDate,
        afterId,
        PAGE_SIZE,
      );
      if (messages.length === 0) break;
      scannedCount += messages.length;
      if (scannedCount > MAX_MESSAGES_PER_SCAN) {
        throw new Error(
          `The SMS scan for ${account.name} found too many messages at once. Reduce the scan history and try again.`,
        );
      }

      for (const message of messages) {
        afterDate = message.date;
        afterId = message.id;
        const body = message.body?.trim();
        if (!body) continue;

        const parsed = parseSmsTransaction(body);
        if (!parsed) continue;
        const smsHash = await Crypto.digestStringAsync(
          Crypto.CryptoDigestAlgorithm.SHA256,
          `${message.sender ?? ""}\n${message.date}\n${body}`,
        );
        if (knownHashes.has(smsHash) || queuedHashes.has(smsHash)) continue;
        queuedHashes.add(smsHash);
        candidates.push({
          ...parsed,
          smsHash,
          clientId: Crypto.randomUUID(),
          accountId: account.id,
          occurredAt: new Date(message.date).toISOString(),
        });
      }
      if (messages.length < PAGE_SIZE) break;
    }

    cursorUpdates.push({
      accountId: account.id,
      scannedAt: new Date(now).toISOString(),
    });
  }

  if (candidates.length === 0) await updateSmsCursors(cursorUpdates);
  return { candidates, cursorUpdates };
}

export async function markSmsCandidates(
  smsHash: string,
  status: "ADDED" | "SKIPPED",
) {
  await saveSmsEvents([{ smsHash, status }]);
  await rememberProcessedSmsHash(smsHash, status);
}

export async function updateSmsCursors(
  cursors: { accountId: string; scannedAt: string }[],
) {
  for (const cursor of cursors) {
    await updateSmsScanCursor(cursor.accountId, cursor.scannedAt);
  }
}

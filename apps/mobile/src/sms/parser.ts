import type { ParsedSmsTransaction } from "./types";

const ignoredMessagePattern =
  /\b(?:otp|one[- ]time password|verification code|promotional message|promotional offer|declined|failed|unsuccessful|rejected)\b/i;
const amountPatterns = [
  /(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/i,
  /([\d,]+(?:\.\d{1,2})?)\s*(?:INR|Rs\.?)/i,
];

export function parseSmsTransaction(body: string): ParsedSmsTransaction | null {
  if (ignoredMessagePattern.test(body)) return null;

  const amountText = amountPatterns
    .map((pattern) => body.match(pattern)?.[1])
    .find(Boolean);
  if (!amountText) return null;

  const amount = Number(amountText.replace(/,/g, ""));
  const amountCents = Math.round(amount * 100);
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) return null;

  const debit =
    /\b(?:debited|debit|spent|withdrawn|paid|purchase|sent|charged)\b/i.test(
      body,
    );
  const credit =
    /\b(?:credited|credit|received|deposited|refund(?:ed)?)\b/i.test(body);
  if (debit === credit) return null;

  const merchant = extractMerchant(body);
  return {
    amountCents,
    type: debit ? "DEBIT" : "CREDIT",
    merchant,
    description: merchant ? `Transaction at ${merchant}` : "Bank transaction",
  };
}

function extractMerchant(body: string) {
  const match = body.match(/\b(?:at|to|via)\s+([^.;\n]{2,60})/i);
  if (!match) return "";
  return match[1]
    .replace(/\s+(?:on|ref(?:erence)?|balance|available)\b.*$/i, "")
    .trim()
    .slice(0, 120);
}

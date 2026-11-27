export async function getProcessedSmsHashes() {
  return [];
}

export async function rememberProcessedSmsHash() {
  throw new Error("SMS scan history is available only in the Android app.");
}

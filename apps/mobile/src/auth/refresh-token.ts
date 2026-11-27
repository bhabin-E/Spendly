import { Platform } from "react-native";

const refreshTokenKey = "pocketwise.refresh-token";
let webRefreshToken: string | null = null;

export async function getRefreshToken() {
  if (Platform.OS === "web") return webRefreshToken;
  const SecureStore = await import("expo-secure-store");
  return SecureStore.getItemAsync(refreshTokenKey);
}

export async function saveRefreshToken(token: string) {
  if (Platform.OS === "web") {
    webRefreshToken = token;
    return;
  }
  const SecureStore = await import("expo-secure-store");
  await SecureStore.setItemAsync(refreshTokenKey, token);
}

export async function clearRefreshToken() {
  if (Platform.OS === "web") {
    webRefreshToken = null;
    return;
  }
  const SecureStore = await import("expo-secure-store");
  await SecureStore.deleteItemAsync(refreshTokenKey);
}

import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import { PrimaryButton } from "../components/common";
import { useAuth } from "../auth/auth-context";
import { theme } from "../theme";

type AuthMode = "login" | "register" | "verify";

export function AuthScreen() {
  const { signIn, signUp, verifyEmail, restoreError, retryRestore } = useAuth();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === "login") {
        await signIn(email, password);
      } else if (mode === "register") {
        if (password.length < 12) {
          setError("Use a password with at least 12 characters.");
          return;
        }
        const signedIn = await signUp(email, password, name);
        if (!signedIn) {
          setMode("verify");
          setNotice(
            "Check your email for the verification token, then paste it below.",
          );
        }
      } else {
        if (!verificationToken.trim()) {
          setError("Enter the verification token from your email.");
          return;
        }
        await verifyEmail(verificationToken);
        await signIn(email, password);
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The request could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  };

  const field = (
    label: string,
    value: string,
    onChangeText: (text: string) => void,
    options: {
      secureTextEntry?: boolean;
      keyboardType?: "email-address" | "default";
      autoCapitalize?: "none" | "words";
    } = {},
  ) => (
    <View style={{ gap: 7 }}>
      <Text style={{ color: theme.ink, fontSize: 13, fontWeight: "700" }}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        autoCapitalize={options.autoCapitalize ?? "none"}
        autoCorrect={false}
        keyboardType={options.keyboardType}
        secureTextEntry={options.secureTextEntry}
        maxLength={label === "Email" ? 254 : label === "Password" ? 128 : 100}
        placeholder={label}
        placeholderTextColor={theme.muted}
        style={{
          minHeight: 50,
          paddingHorizontal: 15,
          borderRadius: 14,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: theme.line,
          backgroundColor: theme.surface,
          color: theme.ink,
          fontSize: 15,
        }}
      />
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: 24,
          paddingVertical: 40,
        }}
      >
        <View style={{ gap: 24 }}>
          <View style={{ gap: 8 }}>
            <Text
              style={{
                color: theme.greenDark,
                fontSize: 12,
                fontWeight: "800",
                letterSpacing: 1.1,
              }}
            >
              POCKETWISE
            </Text>
            <Text
              style={{
                color: theme.ink,
                fontSize: 30,
                fontWeight: "800",
                letterSpacing: -0.5,
              }}
            >
              {mode === "login"
                ? "Welcome back"
                : mode === "register"
                  ? "Create your account"
                  : "Verify your email"}
            </Text>
            <Text style={{ color: theme.muted, fontSize: 14, lineHeight: 21 }}>
              {mode === "verify"
                ? `Enter the verification token sent to ${email || "your email address"}.`
                : "Your accounts, budgets, and transactions stay private to your sign-in."}
            </Text>
          </View>

          <View style={{ gap: 15 }}>
            {mode === "register"
              ? field("Name (optional)", name, setName, {
                  autoCapitalize: "words",
                })
              : null}
            {field("Email", email, setEmail, { keyboardType: "email-address" })}
            {mode !== "verify"
              ? field("Password", password, setPassword, {
                  secureTextEntry: true,
                  autoCapitalize: "none",
                })
              : field(
                  "Verification token",
                  verificationToken,
                  setVerificationToken,
                )}
          </View>

          {restoreError ? (
            <View style={{ gap: 8 }}>
              <Text
                selectable
                style={{ color: theme.coral, fontSize: 13, lineHeight: 19 }}
              >
                {restoreError}
              </Text>
              <Pressable onPress={retryRestore} accessibilityRole="button">
                <Text style={{ color: theme.greenDark, fontWeight: "800" }}>
                  Retry session restore
                </Text>
              </Pressable>
            </View>
          ) : null}
          {notice ? (
            <Text
              style={{ color: theme.greenDark, fontSize: 13, lineHeight: 19 }}
            >
              {notice}
            </Text>
          ) : null}
          {error ? (
            <Text
              selectable
              style={{ color: theme.coral, fontSize: 13, lineHeight: 19 }}
            >
              {error}
            </Text>
          ) : null}

          <PrimaryButton
            title={
              busy
                ? "Please wait…"
                : mode === "login"
                  ? "Sign in"
                  : mode === "register"
                    ? "Create account"
                    : "Verify and sign in"
            }
            onPress={() => void handleSubmit()}
            disabled={busy}
          />

          {mode === "verify" ? (
            <Pressable
              onPress={() => setMode("register")}
              accessibilityRole="button"
              style={{ alignItems: "center" }}
            >
              <Text style={{ color: theme.greenDark, fontWeight: "800" }}>
                Back to registration
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => {
                setError(null);
                setNotice(null);
                setMode(mode === "login" ? "register" : "login");
              }}
              accessibilityRole="button"
              style={{ alignItems: "center" }}
            >
              <Text style={{ color: theme.greenDark, fontWeight: "800" }}>
                {mode === "login"
                  ? "New to Pocketwise? Create an account"
                  : "Already registered? Sign in"}
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

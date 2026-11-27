import { useEffect, useState } from "react";
import * as Crypto from "expo-crypto";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { PrimaryButton } from "../components/common";
import type { RootStackParamList } from "../navigation/types";
import { useFinance } from "../state/finance-context";
import type {
  AccountType,
  BudgetPeriod,
  SmsScanMode,
  TransactionType,
} from "../types";
import { theme } from "../theme";
import { parseMoneyToCents } from "../utils/money";
import { scanSmsForAccounts } from "../sms/scanner";

const accountTypes: { value: AccountType; label: string }[] = [
  { value: "BANK", label: "Bank" },
  { value: "CASH", label: "Cash" },
  { value: "WALLET", label: "Wallet" },
  { value: "CREDIT_CARD", label: "Credit card" },
];

const budgetPeriods: { value: BudgetPeriod; label: string }[] = [
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "YEARLY", label: "Yearly" },
];

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  maxLength,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: "default" | "decimal-pad" | "number-pad";
  maxLength?: number;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.ink, fontSize: 13, fontWeight: "700" }}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        keyboardType={keyboardType}
        maxLength={maxLength}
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
}

function ChoiceRow<T extends string | boolean>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={{ gap: 9 }}>
      <Text style={{ color: theme.ink, fontSize: 13, fontWeight: "700" }}>
        {label}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={String(option.value)}
              onPress={() => onChange(option.value)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={{
                paddingHorizontal: 13,
                paddingVertical: 10,
                borderRadius: 14,
                borderCurve: "continuous",
                backgroundColor: selected ? theme.ink : theme.surface,
                borderWidth: 1,
                borderColor: selected ? theme.ink : theme.line,
              }}
            >
              <Text
                style={{
                  color: selected ? "#FFFFFF" : theme.muted,
                  fontSize: 12,
                  fontWeight: "700",
                }}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function EditorLayout({ children }: React.PropsWithChildren) {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 92 : 24}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, paddingBottom: 36, gap: 20 }}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function TransactionEditorScreen({
  navigation,
  route,
}: NativeStackScreenProps<RootStackParamList, "TransactionEditor">) {
  const {
    accounts,
    categories,
    transactions,
    addTransaction,
    deleteTransaction,
    restoreTransaction,
  } = useFinance();
  const existing = transactions.find(
    (transaction) => transaction.id === route.params?.transactionId,
  );
  const [description, setDescription] = useState(existing?.description ?? "");
  const [amount, setAmount] = useState(
    existing ? String(existing.amountCents / 100) : "",
  );
  const [type, setType] = useState<TransactionType>(existing?.type ?? "DEBIT");
  const [category, setCategory] = useState(
    existing?.category ??
      categories.find((item) => item.kind === "EXPENSE")?.name ??
      "",
  );
  const [accountId, setAccountId] = useState(
    existing?.accountId ?? accounts[0]?.id ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clientId] = useState(() => Crypto.randomUUID());

  useEffect(() => {
    navigation.setOptions({
      title: existing ? "Edit transaction" : "New transaction",
    });
  }, [navigation, existing]);

  const handleSave = async () => {
    setError(null);
    const amountCents = parseMoneyToCents(amount);
    if (!description.trim()) {
      setError("Add a short description for this transaction.");
      return;
    }
    if (amountCents === null) {
      setError(
        "Enter an amount greater than zero, with up to two decimal places.",
      );
      return;
    }
    if (!accountId) {
      setError("Add an account before saving a transaction.");
      return;
    }

    setSaving(true);
    try {
      await addTransaction({
        id: existing?.id,
        clientId,
        description,
        amountCents,
        type,
        category,
        accountId,
        occurredAt: existing?.occurredAt,
      });
      navigation.goBack();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The transaction could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!existing) return;
    Alert.alert(
      "Delete transaction?",
      "This transaction will be removed from your account.",
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void deleteTransaction(existing.id)
              .then(() => {
                Alert.alert(
                  "Transaction deleted",
                  "You can undo this deletion now.",
                  [
                    {
                      text: "Undo",
                      onPress: () => {
                        void restoreTransaction(existing.id)
                          .then(() => navigation.goBack())
                          .catch(setDeleteError);
                      },
                    },
                    {
                      text: "Done",
                      style: "cancel",
                      onPress: () => navigation.goBack(),
                    },
                  ],
                  { cancelable: false },
                );
              })
              .catch(setDeleteError);
          },
        },
      ],
    );
  };

  const setDeleteError = (caught: unknown) => {
    setError(
      caught instanceof Error
        ? caught.message
        : "The transaction could not be updated.",
    );
  };

  const categoryOptions = categories
    .filter((item) => item.kind === (type === "DEBIT" ? "EXPENSE" : "INCOME"))
    .map((item) => ({ value: item.name, label: item.name }));

  return (
    <EditorLayout>
      <View style={{ gap: 8 }}>
        <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "700" }}>
          TRANSACTION TYPE
        </Text>
        <View
          style={{
            flexDirection: "row",
            padding: 4,
            borderRadius: 16,
            backgroundColor: "#E9EDE5",
          }}
        >
          {(["DEBIT", "CREDIT"] as const).map((value) => {
            const selected = type === value;
            return (
              <Pressable
                key={value}
                onPress={() => {
                  setType(value);
                  const nextKind = value === "DEBIT" ? "EXPENSE" : "INCOME";
                  if (
                    !categories.some(
                      (item) =>
                        item.name === category && item.kind === nextKind,
                    )
                  ) {
                    setCategory(
                      categories.find((item) => item.kind === nextKind)?.name ??
                        "",
                    );
                  }
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 13,
                  backgroundColor: selected ? theme.surface : "transparent",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: selected ? theme.ink : theme.muted,
                    fontWeight: "800",
                  }}
                >
                  {value === "DEBIT" ? "Expense" : "Income"}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Field
        label="Description"
        value={description}
        onChangeText={setDescription}
        placeholder="e.g. Lunch with friends"
      />
      <Field
        label="Amount (INR)"
        value={amount}
        onChangeText={setAmount}
        placeholder="0.00"
        keyboardType="decimal-pad"
      />
      <ChoiceRow
        label="Category"
        options={categoryOptions}
        value={category}
        onChange={setCategory}
      />
      <ChoiceRow
        label="Account"
        options={accounts.map((account) => ({
          value: account.id,
          label: account.last4
            ? `${account.name} ··${account.last4}`
            : account.name,
        }))}
        value={accountId}
        onChange={setAccountId}
      />
      {accounts.length === 0 ? (
        <Pressable
          onPress={() => navigation.navigate("AccountEditor")}
          style={{ paddingVertical: 5 }}
        >
          <Text style={{ color: theme.greenDark, fontWeight: "800" }}>
            Add an account first
          </Text>
        </Pressable>
      ) : null}
      {error ? (
        <Text
          selectable
          style={{ color: "#B54232", fontSize: 13, lineHeight: 19 }}
        >
          {error}
        </Text>
      ) : null}
      <PrimaryButton
        title={
          saving ? "Saving…" : existing ? "Save changes" : "Add transaction"
        }
        onPress={() => void handleSave()}
        disabled={saving}
      />
      {existing ? (
        <Pressable
          onPress={handleDelete}
          style={{ alignItems: "center", padding: 10 }}
        >
          <Text style={{ color: "#B54232", fontWeight: "700" }}>
            Delete transaction
          </Text>
        </Pressable>
      ) : null}
    </EditorLayout>
  );
}

export function AccountEditorScreen({
  navigation,
  route,
}: NativeStackScreenProps<RootStackParamList, "AccountEditor">) {
  const { accounts, addAccount, updateAccount, refresh } = useFinance();
  const existing = accounts.find(
    (account) => account.id === route.params?.accountId,
  );
  const [name, setName] = useState(existing?.name ?? "");
  const [type, setType] = useState<AccountType>(existing?.type ?? "BANK");
  const [last4, setLast4] = useState(existing?.last4 ?? "");
  const [openingBalance, setOpeningBalance] = useState(
    existing ? String(existing.openingBalanceCents / 100) : "",
  );
  const [smsScanningEnabled, setSmsScanningEnabled] = useState(
    existing?.smsScanningEnabled ?? true,
  );
  const [smsScanMode, setSmsScanMode] = useState<SmsScanMode>(
    existing?.smsScanMode ?? "SINCE_LAST_SCAN",
  );
  const [historyHours, setHistoryHours] = useState(
    String((existing?.smsHistoryMinutes ?? 60) / 60),
  );
  const [skipInitialScan, setSkipInitialScan] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    navigation.setOptions({ title: existing ? "Edit account" : "Add account" });
  }, [existing, navigation]);

  const handleSave = async () => {
    setError(null);
    const openingBalanceCents = openingBalance.trim()
      ? parseMoneyToCents(openingBalance)
      : 0;
    if (openingBalance.trim() && openingBalanceCents === null) {
      setError("Enter a valid opening balance, or leave it blank for zero.");
      return;
    }
    const hours = Number(historyHours);
    if (
      type === "BANK" &&
      smsScanningEnabled &&
      (!Number.isInteger(hours) || hours < 1 || hours > 2160)
    ) {
      setError("SMS history must be between 1 and 2160 hours (90 days).");
      return;
    }

    setSaving(true);
    try {
      const settings = {
        name,
        last4,
        openingBalanceCents: openingBalanceCents ?? 0,
        smsScanningEnabled: type === "BANK" && smsScanningEnabled,
        smsScanMode,
        smsHistoryMinutes: hours * 60,
      };
      if (existing) {
        const account = await updateAccount({
          id: existing.id,
          ...settings,
          restartSmsScan:
            existing.smsScanMode !== smsScanMode ||
            existing.smsHistoryMinutes !== hours * 60,
        });
        if (account.smsScanningEnabled) {
          try {
            const result = await scanSmsForAccounts([account]);
            await refresh();
            if (result.candidates.length) {
              navigation.replace("SmsReview", result);
              return;
            }
          } catch (scanError) {
            Alert.alert(
              "Account updated",
              scanError instanceof Error
                ? scanError.message
                : "SMS scanning could not start. Try again when ready.",
            );
          }
        }
        navigation.goBack();
        return;
      }

      const account = await addAccount({
        ...settings,
        type,
        skipInitialSmsScan: skipInitialScan,
      });
      if (account.smsScanningEnabled && !skipInitialScan) {
        try {
          const result = await scanSmsForAccounts([account]);
          await refresh();
          if (result.candidates.length) {
            navigation.replace("SmsReview", result);
            return;
          }
        } catch (scanError) {
          Alert.alert(
            "Account added",
            scanError instanceof Error
              ? scanError.message
              : "SMS scanning could not start. You can try again from the account settings.",
          );
        }
      }
      navigation.goBack();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The account could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <EditorLayout>
      <Field
        label="Account name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Salary account"
      />
      {existing ? (
        <Text style={{ color: theme.muted, fontSize: 13 }}>
          Account type: {existing.type.replace("_", " ").toLowerCase()}
        </Text>
      ) : (
        <ChoiceRow
          label="Account type"
          options={accountTypes}
          value={type}
          onChange={setType}
        />
      )}
      <Field
        label="Last four digits (optional)"
        value={last4}
        onChangeText={setLast4}
        placeholder="4821"
        keyboardType="number-pad"
        maxLength={4}
      />
      <Field
        label="Opening balance (INR)"
        value={openingBalance}
        onChangeText={setOpeningBalance}
        placeholder="0.00"
        keyboardType="decimal-pad"
      />
      <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 18 }}>
        Only enter the last four digits. Never add a bank password, PIN, or OTP.
      </Text>
      {type === "BANK" ? (
        <View style={{ gap: 14 }}>
          <ChoiceRow
            label="Scan SMS for this bank account"
            options={[
              { value: true, label: "On" },
              { value: false, label: "Off" },
            ]}
            value={smsScanningEnabled}
            onChange={setSmsScanningEnabled}
          />
          {smsScanningEnabled ? (
            <>
              <ChoiceRow
                label="When to scan"
                options={[
                  { value: "SINCE_LAST_SCAN", label: "Since last scan" },
                  { value: "ROLLING_WINDOW", label: "Rolling window" },
                ]}
                value={smsScanMode}
                onChange={setSmsScanMode}
              />
              <Text
                style={{ color: theme.muted, fontSize: 12, lineHeight: 18 }}
              >
                {smsScanMode === "SINCE_LAST_SCAN"
                  ? "Read the selected history the first time, then only newer messages after each successful scan."
                  : "Read messages from the selected number of hours every time you open or return to the app."}
              </Text>
              <Field
                label="SMS history (hours)"
                value={historyHours}
                onChangeText={setHistoryHours}
                placeholder="24"
                keyboardType="number-pad"
              />
              <Text
                style={{ color: theme.muted, fontSize: 12, lineHeight: 18 }}
              >
                Choose from 1 to 2160 hours (90 days). This is the first scan
                history and the rolling window, if selected.
              </Text>
              {!existing ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: skipInitialScan }}
                  onPress={() => setSkipInitialScan((value) => !value)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <Text style={{ color: theme.greenDark, fontSize: 18 }}>
                    {skipInitialScan ? "☑" : "☐"}
                  </Text>
                  <Text style={{ color: theme.ink, flex: 1 }}>
                    Skip the first SMS scan for now
                  </Text>
                </Pressable>
              ) : null}
              <Text
                style={{ color: theme.muted, fontSize: 12, lineHeight: 18 }}
              >
                Messages are parsed on this device. Nothing is saved as a
                transaction until you review and confirm it.
              </Text>
            </>
          ) : null}
        </View>
      ) : null}
      {error ? (
        <Text selectable style={{ color: "#B54232", fontSize: 13 }}>
          {error}
        </Text>
      ) : null}
      <PrimaryButton
        title={
          saving ? "Saving…" : existing ? "Save account changes" : "Add account"
        }
        onPress={() => void handleSave()}
        disabled={saving}
      />
    </EditorLayout>
  );
}

export function BudgetEditorScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "BudgetEditor">) {
  const { addBudget, categories } = useFinance();
  const [category, setCategory] = useState<string | null>(
    categories.find((item) => item.kind === "EXPENSE")?.name ?? null,
  );
  const [period, setPeriod] = useState<BudgetPeriod>("MONTHLY");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    const amountCents = parseMoneyToCents(amount);
    if (amountCents === null) {
      setError("Enter a budget amount greater than zero.");
      return;
    }
    setSaving(true);
    try {
      await addBudget({ category, amountCents, period });
      navigation.goBack();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The budget could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  const categoryOptions = [
    { value: "ALL", label: "Overall" },
    ...categories
      .filter((item) => item.kind === "EXPENSE")
      .map((item) => ({ value: item.name, label: item.name })),
  ];

  return (
    <EditorLayout>
      <Field
        label="Budget limit (INR)"
        value={amount}
        onChangeText={setAmount}
        placeholder="e.g. 15000"
        keyboardType="decimal-pad"
      />
      <ChoiceRow
        label="Budget for"
        options={categoryOptions}
        value={category ?? "ALL"}
        onChange={(value) => setCategory(value === "ALL" ? null : value)}
      />
      <ChoiceRow
        label="Frequency"
        options={budgetPeriods}
        value={period}
        onChange={setPeriod}
      />
      {error ? (
        <Text selectable style={{ color: "#B54232", fontSize: 13 }}>
          {error}
        </Text>
      ) : null}
      <PrimaryButton
        title={saving ? "Saving…" : "Create budget"}
        onPress={() => void handleSave()}
        disabled={saving}
      />
    </EditorLayout>
  );
}

import { useEffect, useState } from "react";
import {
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
import { theme } from "../theme";
import type { TransactionType } from "../types";
import { parseMoneyToCents } from "../utils/money";
import { markSmsCandidates, updateSmsCursors } from "../sms/scanner";

function ReviewField({
  label,
  value,
  onChangeText,
  keyboardType = "default",
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "decimal-pad";
}) {
  return (
    <View style={{ gap: 7 }}>
      <Text style={{ color: theme.ink, fontSize: 13, fontWeight: "700" }}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholderTextColor={theme.muted}
        style={{
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: 14,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: theme.line,
          backgroundColor: theme.surface,
          color: theme.ink,
          fontSize: 14,
        }}
      />
    </View>
  );
}

function ReviewChoice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.ink, fontSize: 13, fontWeight: "700" }}>
        {label}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={{
                paddingHorizontal: 13,
                paddingVertical: 10,
                borderRadius: 14,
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

export function SmsReviewScreen({
  navigation,
  route,
}: NativeStackScreenProps<RootStackParamList, "SmsReview">) {
  const { accounts, categories, addTransaction, refresh } = useFinance();
  const { candidates, cursorUpdates } = route.params;
  const [index, setIndex] = useState(0);
  const candidate = candidates[index];
  const [description, setDescription] = useState(candidate.description);
  const [merchant, setMerchant] = useState(candidate.merchant);
  const [amount, setAmount] = useState(
    (candidate.amountCents / 100).toFixed(2),
  );
  const [occurredAt, setOccurredAt] = useState(candidate.occurredAt);
  const [type, setType] = useState<TransactionType>(candidate.type);
  const [category, setCategory] = useState(
    categories.find(
      (item) =>
        item.kind === (candidate.type === "DEBIT" ? "EXPENSE" : "INCOME"),
    )?.name ?? "",
  );
  const [accountId, setAccountId] = useState(candidate.accountId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    navigation.setOptions({ title: "Review SMS transaction" });
  }, [navigation]);

  useEffect(() => {
    const next = candidates[index];
    if (!next) return;
    setDescription(next.description);
    setMerchant(next.merchant);
    setAmount((next.amountCents / 100).toFixed(2));
    setOccurredAt(next.occurredAt);
    setType(next.type);
    setCategory(
      categories.find(
        (item) => item.kind === (next.type === "DEBIT" ? "EXPENSE" : "INCOME"),
      )?.name ?? "",
    );
    setAccountId(next.accountId);
    setError(null);
  }, [candidates, categories, index]);

  const advance = async () => {
    if (index + 1 >= candidates.length) {
      await updateSmsCursors(cursorUpdates);
      await refresh();
      navigation.goBack();
    } else {
      setIndex((current) => current + 1);
    }
  };

  const handleAdd = async () => {
    setError(null);
    const amountCents = parseMoneyToCents(amount);
    if (
      !description.trim() ||
      amountCents === null ||
      !accountId ||
      !category
    ) {
      setError("Check the description, amount, account, and category.");
      return;
    }
    if (!Number.isFinite(Date.parse(occurredAt))) {
      setError("Enter a valid transaction date and time.");
      return;
    }

    setSaving(true);
    try {
      await addTransaction({
        clientId: candidate.clientId,
        description,
        merchant,
        amountCents,
        type,
        category,
        accountId,
        occurredAt: new Date(occurredAt).toISOString(),
        source: "SMS",
      });
      await markSmsCandidates(candidate.smsHash, "ADDED");
      await advance();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The transaction could not be added.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSaving(true);
    setError(null);
    try {
      await markSmsCandidates(candidate.smsHash, "SKIPPED");
      await advance();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "This SMS could not be marked as skipped.",
      );
    } finally {
      setSaving(false);
    }
  };

  const categoryOptions = categories
    .filter((item) => item.kind === (type === "DEBIT" ? "EXPENSE" : "INCOME"))
    .map((item) => ({ value: item.name, label: item.name }));

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 20,
          paddingBottom: 36,
          gap: 17,
        }}
      >
        <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 19 }}>
          Possible transaction {index + 1} of {candidates.length}. Check and
          edit the details before adding it. Message text stays on your phone.
        </Text>
        <ReviewChoice
          label="Transaction type"
          value={type}
          options={[
            { value: "DEBIT", label: "Expense" },
            { value: "CREDIT", label: "Income" },
          ]}
          onChange={(nextType) => {
            setType(nextType);
            setCategory(
              categories.find(
                (item) =>
                  item.kind === (nextType === "DEBIT" ? "EXPENSE" : "INCOME"),
              )?.name ?? "",
            );
          }}
        />
        <ReviewField
          label="Description"
          value={description}
          onChangeText={setDescription}
        />
        <ReviewField
          label="Merchant"
          value={merchant}
          onChangeText={setMerchant}
        />
        <ReviewField
          label="Amount (INR)"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
        />
        <ReviewField
          label="Date and time (ISO format)"
          value={occurredAt}
          onChangeText={setOccurredAt}
        />
        <ReviewChoice
          label="Category"
          value={category}
          options={categoryOptions}
          onChange={setCategory}
        />
        <ReviewChoice
          label="Account"
          value={accountId}
          options={accounts.map((account) => ({
            value: account.id,
            label: account.last4
              ? `${account.name} ··${account.last4}`
              : account.name,
          }))}
          onChange={setAccountId}
        />
        {error ? (
          <Text selectable style={{ color: "#B54232", fontSize: 13 }}>
            {error}
          </Text>
        ) : null}
        <PrimaryButton
          title={saving ? "Saving…" : "Confirm and add"}
          onPress={() => void handleAdd()}
          disabled={saving}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleSkip()}
          disabled={saving}
          style={{ alignItems: "center", padding: 12 }}
        >
          <Text style={{ color: theme.muted, fontWeight: "700" }}>
            Skip this SMS
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

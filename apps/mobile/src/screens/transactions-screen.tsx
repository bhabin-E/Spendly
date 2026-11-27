import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { AddButton, EmptyState, TransactionRow } from "../components/common";
import type { RootStackParamList } from "../navigation/types";
import { useFinance } from "../state/finance-context";
import { theme } from "../theme";
import { formatDate } from "../utils/money";

type Filter = "ALL" | "DEBIT" | "CREDIT";

export function TransactionsScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    transactions,
    hasMoreTransactions,
    loadingMore,
    error,
    loadMoreTransactions,
  } = useFinance();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return transactions.filter((transaction) => {
      const matchesType = filter === "ALL" || transaction.type === filter;
      const matchesQuery =
        !normalizedQuery ||
        `${transaction.description} ${transaction.category} ${transaction.accountName}`
          .toLocaleLowerCase()
          .includes(normalizedQuery);
      return matchesType && matchesQuery;
    });
  }, [transactions, query, filter]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: 116,
          gap: 12,
          flexGrow: 1,
        }}
        ListHeaderComponent={
          <View style={{ gap: 16, paddingBottom: 8 }}>
            <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 19 }}>
              Search and review all your recorded activity.
            </Text>
            <View
              style={{
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingHorizontal: 14,
                borderRadius: 15,
                backgroundColor: theme.surface,
                borderWidth: 1,
                borderColor: theme.line,
              }}
            >
              <Text style={{ color: theme.muted, fontSize: 17 }}>⌕</Text>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search merchant or category"
                placeholderTextColor={theme.muted}
                accessibilityLabel="Search transactions"
                style={{
                  flex: 1,
                  color: theme.ink,
                  fontSize: 14,
                  paddingVertical: 11,
                }}
                returnKeyType="search"
              />
            </View>
            <View style={{ flexDirection: "row", gap: 9 }}>
              {(["ALL", "DEBIT", "CREDIT"] as const).map((value) => {
                const active = filter === value;
                return (
                  <Pressable
                    key={value}
                    onPress={() => setFilter(value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={{
                      paddingVertical: 9,
                      paddingHorizontal: 15,
                      borderRadius: 20,
                      backgroundColor: active ? theme.ink : theme.surface,
                      borderWidth: 1,
                      borderColor: active ? theme.ink : theme.line,
                    }}
                  >
                    <Text
                      style={{
                        color: active ? "#FFFFFF" : theme.muted,
                        fontSize: 12,
                        fontWeight: "700",
                      }}
                    >
                      {value === "ALL"
                        ? "All"
                        : value === "DEBIT"
                          ? "Expenses"
                          : "Income"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={{
              padding: 14,
              backgroundColor: theme.surface,
              borderRadius: 18,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: theme.line,
              marginBottom: 10,
            }}
          >
            <TransactionRow
              description={item.description}
              category={item.category}
              amountCents={item.amountCents}
              type={item.type}
              date={formatDate(item.occurredAt)}
              onPress={
                item.isTransfer
                  ? undefined
                  : () =>
                      navigation.navigate("TransactionEditor", {
                        transactionId: item.id,
                      })
              }
            />
            <Text
              style={{
                color: theme.muted,
                fontSize: 11,
                marginTop: 9,
                paddingLeft: 56,
              }}
            >
              {item.accountName}
            </Text>
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon={query ? "magnify" : "receipt-text-outline"}
            title={query ? "No matching transactions" : "Nothing recorded yet"}
            message={
              query
                ? "Try another merchant name or clear the search."
                : "Add a transaction to start tracking your cash flow."
            }
            action={
              !query ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigation.navigate("TransactionEditor")}
                  style={{ padding: 8 }}
                >
                  <Text style={{ color: theme.greenDark, fontWeight: "800" }}>
                    Add transaction
                  </Text>
                </Pressable>
              ) : undefined
            }
          />
        }
        onEndReached={() => {
          if (hasMoreTransactions && !loadingMore) void loadMoreTransactions();
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator
              color={theme.greenDark}
              style={{ paddingVertical: 18 }}
            />
          ) : error && hasMoreTransactions ? (
            <Pressable
              onPress={() => void loadMoreTransactions()}
              style={{ padding: 18 }}
            >
              <Text style={{ color: theme.coral, textAlign: "center" }}>
                {error} Tap to retry.
              </Text>
            </Pressable>
          ) : undefined
        }
      />
      <AddButton onPress={() => navigation.navigate("TransactionEditor")} />
    </View>
  );
}

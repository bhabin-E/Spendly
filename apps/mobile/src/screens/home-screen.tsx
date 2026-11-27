import { Pressable, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import {
  EmptyState,
  PageScroll,
  Panel,
  ProgressBar,
  SectionHeading,
  TransactionRow,
} from "../components/common";
import type { RootStackParamList } from "../navigation/types";
import { useFinance } from "../state/finance-context";
import { theme } from "../theme";
import { formatDate, formatMoney } from "../utils/money";

export function HomeScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    accounts,
    transactions,
    budgets,
    balanceCents,
    incomeCents,
    expenseCents,
    savingsRate,
  } = useFinance();
  const income = incomeCents;
  const expense = expenseCents;
  const overallBudget = budgets.find(
    (budget) => budget.category === null && budget.period === "MONTHLY",
  );
  const budgetUsed = overallBudget?.spentCents ?? 0;
  const budgetRatio = overallBudget
    ? budgetUsed / overallBudget.amountCents
    : 0;
  const latestTransactions = transactions.slice(0, 4);
  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <PageScroll>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <View style={{ gap: 5 }}>
          <Text style={{ color: theme.muted, fontSize: 13, fontWeight: "600" }}>
            YOUR MONEY, IN ONE PLACE
          </Text>
          <Text
            style={{
              color: theme.ink,
              fontSize: 25,
              fontWeight: "800",
              letterSpacing: -0.5,
            }}
          >
            Good morning
          </Text>
        </View>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 16,
            backgroundColor: theme.green,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: theme.ink, fontSize: 16, fontWeight: "800" }}>
            B
          </Text>
        </View>
      </View>

      <Panel
        style={{
          padding: 22,
          backgroundColor: theme.darkCard,
          borderColor: theme.darkCard,
          gap: 18,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#B9C8BE", fontSize: 13, fontWeight: "600" }}>
            TOTAL BALANCE
          </Text>
          <MaterialCommunityIcons
            name="arrow-top-right"
            size={19}
            color={theme.green}
          />
        </View>
        <Text
          selectable
          style={{
            color: "#FFFFFF",
            fontSize: 34,
            fontWeight: "800",
            fontVariant: ["tabular-nums"],
          }}
        >
          {formatMoney(balanceCents)}
        </Text>
        <View style={{ height: 1, backgroundColor: "#34433C" }} />
        <View style={{ flexDirection: "row", gap: 28 }}>
          <View style={{ gap: 5 }}>
            <Text style={{ color: "#B9C8BE", fontSize: 12 }}>
              INCOME · {monthLabel}
            </Text>
            <Text
              selectable
              style={{ color: theme.green, fontSize: 16, fontWeight: "800" }}
            >
              {formatMoney(income)}
            </Text>
          </View>
          <View style={{ gap: 5 }}>
            <Text style={{ color: "#B9C8BE", fontSize: 12 }}>SPENDING</Text>
            <Text
              selectable
              style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "800" }}
            >
              {formatMoney(expense)}
            </Text>
          </View>
        </View>
      </Panel>

      <View style={{ flexDirection: "row", gap: 12 }}>
        <Panel style={{ flex: 1, padding: 15, gap: 7 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <MaterialCommunityIcons
              name="trending-up"
              size={17}
              color={theme.greenDark}
            />
            <Text style={{ color: theme.muted, fontSize: 12 }}>
              Savings rate
            </Text>
          </View>
          <Text
            selectable
            style={{ color: theme.ink, fontSize: 21, fontWeight: "800" }}
          >
            {savingsRate}%
          </Text>
          <Text style={{ color: theme.muted, fontSize: 11 }}>
            of income kept
          </Text>
        </Panel>
        <Panel style={{ flex: 1, padding: 15, gap: 7 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <MaterialCommunityIcons
              name="credit-card-outline"
              size={17}
              color="#5877AA"
            />
            <Text style={{ color: theme.muted, fontSize: 12 }}>Accounts</Text>
          </View>
          <Text
            selectable
            style={{ color: theme.ink, fontSize: 21, fontWeight: "800" }}
          >
            {accounts.length}
          </Text>
          <Text style={{ color: theme.muted, fontSize: 11 }}>
            connected wallets
          </Text>
        </Panel>
      </View>

      <View style={{ gap: 12 }}>
        <SectionHeading
          title="Monthly budget"
          action="See all"
          onPress={() => navigation.navigate("Main", { screen: "Budgets" })}
        />
        {overallBudget ? (
          <Panel>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View style={{ gap: 4 }}>
                <Text
                  style={{ color: theme.ink, fontSize: 15, fontWeight: "700" }}
                >
                  Overall spending
                </Text>
                <Text style={{ color: theme.muted, fontSize: 12 }}>
                  {monthLabel}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                <Text
                  selectable
                  style={{ color: theme.ink, fontSize: 15, fontWeight: "800" }}
                >
                  {formatMoney(budgetUsed)}
                </Text>
                <Text style={{ color: theme.muted, fontSize: 11 }}>
                  of {formatMoney(overallBudget.amountCents)}
                </Text>
              </View>
            </View>
            <ProgressBar value={budgetRatio} color={theme.greenDark} />
            <Text
              style={{
                color: budgetRatio >= 1 ? theme.coral : theme.muted,
                fontSize: 12,
              }}
            >
              {budgetRatio >= 1
                ? `Over budget by ${formatMoney(budgetUsed - overallBudget.amountCents)}`
                : `${formatMoney(overallBudget.amountCents - budgetUsed)} left this month`}
            </Text>
          </Panel>
        ) : (
          <Panel>
            <EmptyState
              title="Set a spending limit"
              message="Create a monthly budget to keep your plans on track."
              action={
                <Pressable onPress={() => navigation.navigate("BudgetEditor")}>
                  <Text style={{ color: theme.greenDark, fontWeight: "800" }}>
                    Create budget
                  </Text>
                </Pressable>
              }
            />
          </Panel>
        )}
      </View>

      <View style={{ gap: 12 }}>
        <SectionHeading
          title="Recent activity"
          action="View all"
          onPress={() =>
            navigation.navigate("Main", { screen: "Transactions" })
          }
        />
        <Panel>
          {latestTransactions.length ? (
            latestTransactions.map((transaction, index) => (
              <View key={transaction.id}>
                <TransactionRow
                  description={transaction.description}
                  category={transaction.category}
                  amountCents={transaction.amountCents}
                  type={transaction.type}
                  date={formatDate(transaction.occurredAt)}
                  onPress={
                    transaction.isTransfer
                      ? undefined
                      : () =>
                          navigation.navigate("TransactionEditor", {
                            transactionId: transaction.id,
                          })
                  }
                />
                {index < latestTransactions.length - 1 ? (
                  <View
                    style={{
                      height: 1,
                      backgroundColor: theme.line,
                      marginVertical: 9,
                    }}
                  />
                ) : null}
              </View>
            ))
          ) : (
            <EmptyState
              title="No activity yet"
              message="Add your first transaction and your dashboard will come to life."
            />
          )}
        </Panel>
      </View>
    </PageScroll>
  );
}

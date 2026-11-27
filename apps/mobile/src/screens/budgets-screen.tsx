import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import {
  EmptyState,
  PageScroll,
  Panel,
  ProgressBar,
} from "../components/common";
import type { RootStackParamList } from "../navigation/types";
import { useFinance } from "../state/finance-context";
import { theme } from "../theme";
import { categoryColor, categoryIcon } from "../components/common";
import { formatMoney } from "../utils/money";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export function BudgetsScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { budgets } = useFinance();
  const sortedBudgets = useMemo(
    () =>
      [...budgets].sort(
        (a, b) => Number(a.category === null) - Number(b.category === null),
      ),
    [budgets],
  );

  return (
    <PageScroll>
      <View style={{ gap: 5 }}>
        <Text style={{ color: theme.muted, fontSize: 13 }}>
          Plan ahead and spend with confidence.
        </Text>
      </View>
      {sortedBudgets.length ? (
        sortedBudgets.map((budget) => {
          const spent = budget.spentCents;
          const ratio = budget.percentage / 100;
          const label = budget.category ?? "Overall spending";
          const periodLabel =
            budget.period.charAt(0) + budget.period.slice(1).toLowerCase();
          return (
            <Panel key={budget.id} style={{ gap: 15 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 15,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: budget.category
                      ? categoryColor(budget.category)
                      : theme.green,
                  }}
                >
                  <MaterialCommunityIcons
                    name={
                      budget.category
                        ? categoryIcon(budget.category)
                        : "chart-donut"
                    }
                    size={21}
                    color={theme.ink}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={{
                      color: theme.ink,
                      fontSize: 15,
                      fontWeight: "800",
                    }}
                  >
                    {label}
                  </Text>
                  <Text style={{ color: theme.muted, fontSize: 12 }}>
                    {periodLabel} limit
                  </Text>
                </View>
                <Text
                  selectable
                  style={{ color: theme.ink, fontSize: 15, fontWeight: "800" }}
                >
                  {formatMoney(budget.amountCents)}
                </Text>
              </View>
              <ProgressBar value={ratio} />
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                }}
              >
                <Text selectable style={{ color: theme.muted, fontSize: 12 }}>
                  {formatMoney(spent)} spent
                </Text>
                <Text
                  style={{
                    color: ratio >= 1 ? theme.coral : theme.greenDark,
                    fontSize: 12,
                    fontWeight: "700",
                  }}
                >
                  {ratio >= 1
                    ? "Limit reached"
                    : `${formatMoney(budget.amountCents - spent)} remaining`}
                </Text>
              </View>
            </Panel>
          );
        })
      ) : (
        <Panel>
          <EmptyState
            icon="wallet-outline"
            title="Make room for what matters"
            message="Add a budget to keep an eye on spending by category or across everything."
          />
        </Panel>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.navigate("BudgetEditor")}
        style={({ pressed }) => ({
          minHeight: 54,
          borderRadius: 17,
          borderWidth: 1,
          borderColor: theme.line,
          backgroundColor: pressed ? "#EEF1E9" : theme.surface,
          flexDirection: "row",
          justifyContent: "center",
          alignItems: "center",
          gap: 8,
        })}
      >
        <MaterialCommunityIcons name="plus" size={19} color={theme.greenDark} />
        <Text style={{ color: theme.greenDark, fontWeight: "800" }}>
          Create a budget
        </Text>
      </Pressable>
    </PageScroll>
  );
}

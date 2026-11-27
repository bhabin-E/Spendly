import { Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { PageScroll, Panel, SectionHeading } from "../components/common";
import { useFinance } from "../state/finance-context";
import { theme } from "../theme";
import { formatMoney } from "../utils/money";
import { categoryColor, categoryIcon } from "../components/common";

export function ReportsScreen() {
  const {
    incomeCents: income,
    expenseCents: expenses,
    categoryTotals: byCategory,
  } = useFinance();
  const highest = byCategory[0];
  const maxCategory = Math.max(
    1,
    ...byCategory.map((item) => item.amountCents),
  );
  const monthName = new Intl.DateTimeFormat("en-IN", { month: "long" }).format(
    new Date(),
  );

  return (
    <PageScroll>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Panel style={{ flex: 1, padding: 16 }}>
          <Text style={{ color: theme.muted, fontSize: 12 }}>
            Income · {monthName}
          </Text>
          <Text
            selectable
            style={{
              color: theme.greenDark,
              fontSize: 19,
              fontWeight: "800",
              marginTop: 7,
            }}
          >
            {formatMoney(income)}
          </Text>
        </Panel>
        <Panel style={{ flex: 1, padding: 16 }}>
          <Text style={{ color: theme.muted, fontSize: 12 }}>
            Expenses · {monthName}
          </Text>
          <Text
            selectable
            style={{
              color: theme.ink,
              fontSize: 19,
              fontWeight: "800",
              marginTop: 7,
            }}
          >
            {formatMoney(expenses)}
          </Text>
        </Panel>
      </View>

      <Panel
        style={{
          backgroundColor: theme.darkCard,
          borderColor: theme.darkCard,
          gap: 16,
        }}
      >
        <SectionHeading title="Cash flow this month" />
        <View
          style={{
            height: 168,
            flexDirection: "row",
            alignItems: "flex-end",
            justifyContent: "space-around",
            gap: 12,
            paddingTop: 10,
          }}
        >
          {[
            { label: "Income", amount: income, color: theme.green },
            { label: "Spent", amount: expenses, color: theme.coral },
          ].map((item) => {
            const max = Math.max(income, expenses, 1);
            const height = Math.max(12, (item.amount / max) * 112);
            return (
              <View
                key={item.label}
                style={{ flex: 1, alignItems: "center", gap: 8 }}
              >
                <Text
                  selectable
                  style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}
                >
                  {formatMoney(item.amount)}
                </Text>
                <View
                  style={{
                    height,
                    width: "58%",
                    borderTopLeftRadius: 10,
                    borderTopRightRadius: 10,
                    backgroundColor: item.color,
                  }}
                />
                <Text style={{ color: "#B9C8BE", fontSize: 12 }}>
                  {item.label}
                </Text>
              </View>
            );
          })}
        </View>
      </Panel>

      <View style={{ gap: 12 }}>
        <SectionHeading title="Spending by category" />
        <Panel>
          {byCategory.length ? (
            byCategory.map((item, index) => (
              <View key={item.category} style={{ gap: 10, paddingVertical: 2 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 13,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: categoryColor(item.category),
                    }}
                  >
                    <MaterialCommunityIcons
                      name={categoryIcon(item.category)}
                      size={18}
                      color={theme.ink}
                    />
                  </View>
                  <Text
                    style={{
                      flex: 1,
                      color: theme.ink,
                      fontSize: 13,
                      fontWeight: "700",
                    }}
                  >
                    {item.category}
                  </Text>
                  <Text
                    selectable
                    style={{
                      color: theme.ink,
                      fontSize: 13,
                      fontWeight: "800",
                    }}
                  >
                    {formatMoney(item.amountCents)}
                  </Text>
                </View>
                <View
                  style={{
                    height: 6,
                    backgroundColor: "#EFF2EC",
                    borderRadius: 8,
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      width: `${(item.amountCents / maxCategory) * 100}%`,
                      height: "100%",
                      borderRadius: 8,
                      backgroundColor:
                        index === 0 ? theme.greenDark : "#A8B5AA",
                    }}
                  />
                </View>
              </View>
            ))
          ) : (
            <Text
              style={{
                color: theme.muted,
                textAlign: "center",
                paddingVertical: 16,
              }}
            >
              Add expenses to see your category breakdown.
            </Text>
          )}
        </Panel>
      </View>

      {highest ? (
        <Panel style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 15,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.coralLight,
            }}
          >
            <MaterialCommunityIcons
              name="lightbulb-on-outline"
              size={21}
              color={theme.coral}
            />
          </View>
          <Text
            style={{
              flex: 1,
              color: theme.muted,
              fontSize: 13,
              lineHeight: 19,
            }}
          >
            Your top category is{" "}
            <Text style={{ color: theme.ink, fontWeight: "800" }}>
              {highest.category}
            </Text>{" "}
            at{" "}
            <Text style={{ color: theme.ink, fontWeight: "800" }}>
              {formatMoney(highest.amountCents)}
            </Text>
            .
          </Text>
        </Panel>
      ) : null}
    </PageScroll>
  );
}

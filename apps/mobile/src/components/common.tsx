import type { PropsWithChildren, ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { theme } from "../theme";
import { formatMoney } from "../utils/money";

export function PageScroll({ children }: PropsWithChildren) {
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 112,
        gap: 20,
      }}
      style={{ flex: 1, backgroundColor: theme.background }}
    >
      {children}
    </ScrollView>
  );
}

export function Panel({
  children,
  style,
}: PropsWithChildren<{ style?: object }>) {
  return (
    <View
      style={[
        {
          padding: 18,
          backgroundColor: theme.surface,
          borderRadius: 22,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: theme.line,
          gap: 14,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionHeading({
  title,
  action,
  onPress,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <Text style={{ color: theme.ink, fontSize: 17, fontWeight: "700" }}>
        {title}
      </Text>
      {action ? (
        <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8}>
          <Text
            style={{ color: theme.greenDark, fontSize: 13, fontWeight: "700" }}
          >
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  disabled = false,
  icon,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => ({
        minHeight: 52,
        paddingHorizontal: 18,
        borderRadius: 16,
        borderCurve: "continuous",
        backgroundColor: disabled
          ? "#E1E5DD"
          : pressed
            ? "#B7E052"
            : theme.green,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 9,
      })}
    >
      {icon ? (
        <MaterialCommunityIcons name={icon} size={19} color={theme.ink} />
      ) : null}
      <Text style={{ color: theme.ink, fontSize: 15, fontWeight: "800" }}>
        {title}
      </Text>
    </Pressable>
  );
}

export function AddButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add transaction"
      onPress={onPress}
      style={({ pressed }) => ({
        position: "absolute",
        right: 22,
        bottom: 86,
        width: 58,
        height: 58,
        borderRadius: 29,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? "#B7E052" : theme.green,
        boxShadow: "0 4px 12px rgba(21, 34, 30, 0.18)",
      })}
    >
      <MaterialCommunityIcons name="plus" size={28} color={theme.ink} />
    </Pressable>
  );
}

export function TransactionRow({
  description,
  category,
  amountCents,
  type,
  date,
  onPress,
}: {
  description: string;
  category: string;
  amountCents: number;
  type: "DEBIT" | "CREDIT";
  date: string;
  onPress?: () => void;
}) {
  const icon = categoryIcon(category);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 5,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 15,
          borderCurve: "continuous",
          backgroundColor: categoryColor(category),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <MaterialCommunityIcons name={icon} size={21} color={theme.ink} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text
          numberOfLines={1}
          style={{ color: theme.ink, fontSize: 14, fontWeight: "700" }}
        >
          {description}
        </Text>
        <Text style={{ color: theme.muted, fontSize: 12 }}>
          {category} · {date}
        </Text>
      </View>
      <Text
        selectable
        style={{
          color: type === "CREDIT" ? theme.greenDark : theme.ink,
          fontSize: 14,
          fontWeight: "800",
          fontVariant: ["tabular-nums"],
        }}
      >
        {type === "CREDIT" ? "+" : "−"}
        {formatMoney(amountCents)}
      </Text>
    </Pressable>
  );
}

export function ProgressBar({
  value,
  color = theme.greenDark,
}: {
  value: number;
  color?: string;
}) {
  const progress = Math.max(0, Math.min(1, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
      style={{
        height: 9,
        backgroundColor: "#EFF2EC",
        borderRadius: 9,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: `${progress * 100}%`,
          height: "100%",
          borderRadius: 9,
          backgroundColor: value >= 1 ? theme.coral : color,
        }}
      />
    </View>
  );
}

export function EmptyState({
  icon = "chart-box-outline",
  title,
  message,
  action,
}: {
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 26, gap: 8 }}>
      <View
        style={{
          width: 54,
          height: 54,
          borderRadius: 18,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#ECF1E7",
        }}
      >
        <MaterialCommunityIcons name={icon} size={25} color={theme.greenDark} />
      </View>
      <Text style={{ color: theme.ink, fontSize: 16, fontWeight: "800" }}>
        {title}
      </Text>
      <Text
        style={{
          color: theme.muted,
          fontSize: 13,
          textAlign: "center",
          lineHeight: 19,
        }}
      >
        {message}
      </Text>
      {action}
    </View>
  );
}

export function LoadingState() {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.background,
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
      }}
    >
      <ActivityIndicator size="large" color={theme.greenDark} />
      <Text style={{ color: theme.muted, fontSize: 14 }}>
        Loading your finances…
      </Text>
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.background,
        alignItems: "center",
        justifyContent: "center",
        padding: 28,
        gap: 12,
      }}
    >
      <MaterialCommunityIcons
        name="alert-circle-outline"
        size={34}
        color={theme.coral}
      />
      <Text style={{ color: theme.ink, fontSize: 17, fontWeight: "800" }}>
        Your data could not load
      </Text>
      <Text
        selectable
        style={{ color: theme.muted, textAlign: "center", lineHeight: 20 }}
      >
        {message}
      </Text>
      <PrimaryButton title="Try again" onPress={onRetry} icon="refresh" />
    </View>
  );
}

export function categoryIcon(
  category: string,
): keyof typeof MaterialCommunityIcons.glyphMap {
  switch (category) {
    case "Food & drink":
    case "Food & Dining":
      return "silverware-fork-knife";
    case "Transport":
      return "train-car";
    case "Shopping":
      return "shopping-outline";
    case "Bills":
    case "Bills & Utilities":
      return "file-document-outline";
    case "Health":
      return "heart-pulse";
    case "Entertainment":
      return "movie-open-outline";
    case "Salary":
      return "wallet-plus-outline";
    case "Education":
      return "book-open-page-variant-outline";
    case "Home":
      return "home-outline";
    case "Personal Care":
      return "face-woman-shimmer-outline";
    case "Business":
      return "briefcase-outline";
    case "Investment":
      return "chart-line";
    case "Refund":
      return "cash-refund";
    default:
      return "shape-outline";
  }
}

export function categoryColor(category: string) {
  switch (category) {
    case "Food & drink":
    case "Food & Dining":
      return "#FBE2D5";
    case "Transport":
      return "#DDEBFF";
    case "Shopping":
      return "#EDE8FF";
    case "Bills":
    case "Bills & Utilities":
      return "#FCEAB9";
    case "Health":
      return "#F7DBE2";
    case "Entertainment":
      return "#DDF0E4";
    default:
      return "#E8ECE5";
  }
}

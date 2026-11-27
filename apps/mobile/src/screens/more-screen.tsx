import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import {
  EmptyState,
  PageScroll,
  Panel,
  PrimaryButton,
  SectionHeading,
} from "../components/common";
import type { RootStackParamList } from "../navigation/types";
import { useAuth } from "../auth/auth-context";
import { useFinance } from "../state/finance-context";
import { theme } from "../theme";
import { formatMoney } from "../utils/money";

const accountIcons = {
  BANK: "bank-outline",
  CASH: "cash-multiple",
  WALLET: "wallet-outline",
  CREDIT_CARD: "credit-card-outline",
} as const;

export function MoreScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { accounts } = useFinance();
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } catch (error) {
      Alert.alert(
        "Could not sign out",
        error instanceof Error
          ? error.message
          : "Try again when the API is available.",
      );
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <PageScroll>
      <View style={{ gap: 5 }}>
        <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 19 }}>
          Keep your accounts together and manage your money setup.
        </Text>
      </View>
      <View style={{ gap: 12 }}>
        <SectionHeading
          title="Your accounts"
          action="Add account"
          onPress={() => navigation.navigate("AccountEditor")}
        />
        {accounts.length ? (
          <Panel>
            {accounts.map((account, index) => {
              return (
                <View key={account.id}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${account.name} account`}
                    onPress={() =>
                      navigation.navigate("AccountEditor", {
                        accountId: account.id,
                      })
                    }
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      paddingVertical: 5,
                    }}
                  >
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 15,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: "#E8F0E3",
                      }}
                    >
                      <MaterialCommunityIcons
                        name={accountIcons[account.type]}
                        size={21}
                        color={theme.greenDark}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text
                        style={{
                          color: theme.ink,
                          fontSize: 14,
                          fontWeight: "800",
                        }}
                      >
                        {account.name}
                      </Text>
                      <Text style={{ color: theme.muted, fontSize: 12 }}>
                        {account.type.replace("_", " ").toLowerCase()}
                        {account.last4 ? ` · •••• ${account.last4}` : ""}
                      </Text>
                    </View>
                    <Text
                      selectable
                      style={{
                        color: theme.ink,
                        fontSize: 14,
                        fontWeight: "800",
                      }}
                    >
                      {formatMoney(account.balanceCents)}
                    </Text>
                  </Pressable>
                  {index < accounts.length - 1 ? (
                    <View
                      style={{
                        height: 1,
                        backgroundColor: theme.line,
                        marginVertical: 9,
                      }}
                    />
                  ) : null}
                </View>
              );
            })}
          </Panel>
        ) : (
          <Panel>
            <EmptyState
              icon="bank-outline"
              title="Add your first account"
              message="Track your bank, cash, wallet, or card balance in one place."
              action={
                <Pressable
                  onPress={() => navigation.navigate("AccountEditor")}
                  style={{ padding: 8 }}
                >
                  <Text style={{ color: theme.greenDark, fontWeight: "800" }}>
                    Add account
                  </Text>
                </Pressable>
              }
            />
          </Panel>
        )}
      </View>

      <Panel style={{ gap: 13 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 15,
              backgroundColor: theme.green,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialCommunityIcons
              name="shield-lock-outline"
              size={21}
              color={theme.ink}
            />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: theme.ink, fontSize: 14, fontWeight: "800" }}>
              Signed in
            </Text>
            <Text style={{ color: theme.muted, fontSize: 12 }}>
              {user?.email}
            </Text>
          </View>
        </View>
        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 18 }}>
          Your finance data is scoped to your account and loaded securely from
          the Pocketwise API.
        </Text>
        <PrimaryButton
          title={signingOut ? "Signing out…" : "Sign out"}
          onPress={() => void handleSignOut()}
          disabled={signingOut}
          icon="logout"
        />
      </Panel>
    </PageScroll>
  );
}

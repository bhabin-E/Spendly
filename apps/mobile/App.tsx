import { useEffect, useRef } from "react";
import { Alert, AppState, Pressable } from "react-native";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { ErrorState, LoadingState } from "./src/components/common";
import { AuthProvider, useAuth } from "./src/auth/auth-context";
import { AuthScreen } from "./src/screens/auth-screen";
import {
  BudgetEditorScreen,
  AccountEditorScreen,
  TransactionEditorScreen,
} from "./src/screens/editor-screens";
import { SmsReviewScreen } from "./src/screens/sms-review-screen";
import { HomeScreen } from "./src/screens/home-screen";
import { MoreScreen } from "./src/screens/more-screen";
import { ReportsScreen } from "./src/screens/reports-screen";
import { TransactionsScreen } from "./src/screens/transactions-screen";
import { BudgetsScreen } from "./src/screens/budgets-screen";
import { FinanceProvider, useFinance } from "./src/state/finance-context";
import type { RootStackParamList, TabParamList } from "./src/navigation/types";
import { theme } from "./src/theme";
import { scanSmsForAccounts, updateSmsCursors } from "./src/sms/scanner";

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();

const tabIcons = {
  Home: "home-variant-outline",
  Transactions: "swap-horizontal",
  Budgets: "chart-donut",
  Reports: "chart-box-outline",
  More: "dots-horizontal-circle-outline",
} as const;

const tabTitles = {
  Home: "Overview",
  Transactions: "Transactions",
  Budgets: "Budgets",
  Reports: "Reports",
  More: "Accounts & more",
} as const;

function TabNavigator() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { accounts, refresh } = useFinance();
  const scanning = useRef(false);
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;

  useEffect(() => {
    const scan = async () => {
      if (scanning.current) return;
      scanning.current = true;
      try {
        const result = await scanSmsForAccounts(accountsRef.current);
        if (result.candidates.length) {
          navigation.navigate("SmsReview", result);
        } else if (result.cursorUpdates.length > 0) {
          await refresh();
        }
      } catch (caught) {
        Alert.alert(
          "SMS scan could not run",
          caught instanceof Error
            ? caught.message
            : "Try again from the account settings.",
        );
      } finally {
        scanning.current = false;
      }
    };

    void scan();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void scan();
    });
    return () => subscription.remove();
  }, [navigation, refresh]);

  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerTitle: tabTitles[route.name],
        headerTitleStyle: { color: theme.ink, fontSize: 17, fontWeight: "800" },
        headerStyle: { backgroundColor: theme.background },
        headerShadowVisible: false,
        headerRight: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add transaction"
            onPress={() => navigation.navigate("TransactionEditor")}
            hitSlop={8}
            style={({ pressed }) => ({
              width: 38,
              height: 38,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 14,
              backgroundColor: pressed ? "#B7E052" : theme.green,
              marginRight: 8,
            })}
          >
            <MaterialCommunityIcons name="plus" size={22} color={theme.ink} />
          </Pressable>
        ),
        tabBarActiveTintColor: theme.ink,
        tabBarInactiveTintColor: "#8C9890",
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          paddingTop: 7,
          paddingBottom: 8,
          backgroundColor: theme.surface,
          borderTopColor: theme.line,
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: "700" },
        tabBarIcon: ({ color, size, focused }) => (
          <MaterialCommunityIcons
            name={tabIcons[route.name]}
            size={focused ? size + 1 : size}
            color={color}
          />
        ),
      })}
    >
      <Tabs.Screen name="Home" component={HomeScreen} />
      <Tabs.Screen name="Transactions" component={TransactionsScreen} />
      <Tabs.Screen name="Budgets" component={BudgetsScreen} />
      <Tabs.Screen name="Reports" component={ReportsScreen} />
      <Tabs.Screen name="More" component={MoreScreen} />
    </Tabs.Navigator>
  );
}

function AppNavigation() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.ink,
          headerTitleStyle: {
            color: theme.ink,
            fontSize: 17,
            fontWeight: "800",
          },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen
          name="Main"
          component={TabNavigator}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="TransactionEditor"
          component={TransactionEditorScreen}
          options={{ title: "New transaction", presentation: "modal" }}
        />
        <Stack.Screen
          name="AccountEditor"
          component={AccountEditorScreen}
          options={{ title: "Add account", presentation: "modal" }}
        />
        <Stack.Screen
          name="BudgetEditor"
          component={BudgetEditorScreen}
          options={{ title: "Create budget", presentation: "modal" }}
        />
        <Stack.Screen
          name="SmsReview"
          component={SmsReviewScreen}
          options={{ title: "Review SMS", presentation: "modal" }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function AppContent() {
  const { user, loading: authLoading } = useAuth();
  const { loading, error, refresh } = useFinance();
  if (authLoading) return <LoadingState />;
  if (!user) return <AuthScreen />;
  if (loading) return <LoadingState />;
  if (error)
    return <ErrorState message={error} onRetry={() => void refresh()} />;
  return <AppNavigation />;
}

export default function App() {
  return (
    <AuthProvider>
      <FinanceProvider>
        <StatusBar style="dark" />
        <AppContent />
      </FinanceProvider>
    </AuthProvider>
  );
}

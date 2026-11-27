export const theme = {
  background: "#F6F7F2",
  surface: "#FFFFFF",
  ink: "#15221E",
  muted: "#718078",
  line: "#E8ECE5",
  green: "#C8F169",
  greenDark: "#45642D",
  coral: "#F27E68",
  coralLight: "#FFF0EC",
  blue: "#DDEBFF",
  lavender: "#EDE8FF",
  darkCard: "#182722",
};

export const categories = [
  "Food & Dining",
  "Transport",
  "Shopping",
  "Bills & Utilities",
  "Health",
  "Entertainment",
  "Education",
  "Home",
  "Personal Care",
  "Other Expense",
  "Salary",
  "Business",
  "Investment",
  "Refund",
  "Other Income",
] as const;

export type CategoryName = (typeof categories)[number];

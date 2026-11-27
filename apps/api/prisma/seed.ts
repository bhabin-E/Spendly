import { PrismaPg } from '@prisma/adapter-pg';
import { CategoryKind, PrismaClient } from '../src/generated/prisma/client';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL must be set before seeding.');

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const banks = [
  { code: 'HDFC', name: 'HDFC Bank' },
  { code: 'SBI', name: 'State Bank of India' },
  { code: 'ICICI', name: 'ICICI Bank' },
  { code: 'AXIS', name: 'Axis Bank' },
  { code: 'KOTAK', name: 'Kotak Mahindra Bank' },
  { code: 'OTHER', name: 'Other bank' },
];

const categories: Array<{ name: string; kind: CategoryKind; icon: string }> = [
  { name: 'Food & Dining', kind: CategoryKind.EXPENSE, icon: 'restaurant' },
  { name: 'Transport', kind: CategoryKind.EXPENSE, icon: 'car' },
  { name: 'Shopping', kind: CategoryKind.EXPENSE, icon: 'cart' },
  { name: 'Bills & Utilities', kind: CategoryKind.EXPENSE, icon: 'receipt' },
  { name: 'Health', kind: CategoryKind.EXPENSE, icon: 'heart' },
  { name: 'Entertainment', kind: CategoryKind.EXPENSE, icon: 'film' },
  { name: 'Education', kind: CategoryKind.EXPENSE, icon: 'book' },
  { name: 'Home', kind: CategoryKind.EXPENSE, icon: 'home' },
  { name: 'Personal Care', kind: CategoryKind.EXPENSE, icon: 'user' },
  { name: 'Other Expense', kind: CategoryKind.EXPENSE, icon: 'more-horizontal' },
  { name: 'Salary', kind: CategoryKind.INCOME, icon: 'briefcase' },
  { name: 'Business', kind: CategoryKind.INCOME, icon: 'building' },
  { name: 'Investment', kind: CategoryKind.INCOME, icon: 'trending-up' },
  { name: 'Refund', kind: CategoryKind.INCOME, icon: 'rotate-ccw' },
  { name: 'Other Income', kind: CategoryKind.INCOME, icon: 'plus-circle' },
];

async function seed() {
  for (const bank of banks) {
    await prisma.bank.upsert({
      where: { code: bank.code },
      update: { name: bank.name, isActive: true },
      create: { ...bank, senderPatterns: [] },
    });
  }

  for (const category of categories) {
    const existing = await prisma.category.findFirst({
      where: {
        userId: null,
        name: category.name,
        kind: category.kind,
      },
    });
    if (existing) {
      await prisma.category.update({
        where: { id: existing.id },
        data: { isSystem: true, icon: category.icon },
      });
    } else {
      await prisma.category.create({
        data: { ...category, isSystem: true },
      });
    }
  }
}

seed()
  .catch((error: unknown) => {
    console.error('Database seed failed.', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

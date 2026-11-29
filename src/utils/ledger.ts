import type {
  CreditRecord,
  ExpenseCategory,
  ExpenseRecord,
  InventoryItem,
  SaleRecord,
} from '../types/business';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

export function getTodayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLastNDates(days: number, now: Date = new Date()): string[] {
  const result: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - i);
    result.push(getTodayISO(dt));
  }
  return result;
}

export function getCreditBalance(credit: Pick<CreditRecord, 'totalCredit' | 'paidAmount'>): number {
  return Math.max(0, Number((credit.totalCredit - credit.paidAmount).toFixed(2)));
}

export interface SummaryMetrics {
  todaySales: number;
  todayExpenses: number;
  todayProfit: number;
  totalSales: number;
  totalExpenses: number;
  netProfit: number;
  profitMarginPct: number;
  pendingCreditTotal: number;
  openCreditCustomers: number;
  lowStockCount: number;
  inventoryValue: number;
}

export function calculateSummaryMetrics(
  sales: SaleRecord[],
  expenses: ExpenseRecord[],
  inventory: InventoryItem[],
  credits: CreditRecord[],
  targetDate: string = getTodayISO()
): SummaryMetrics {
  let todaySales = 0;
  let totalSales = 0;
  for (const s of sales) {
    totalSales += s.amount;
    if (s.date === targetDate) {
      todaySales += s.amount;
    }
  }

  let todayExpenses = 0;
  let totalExpenses = 0;
  for (const e of expenses) {
    totalExpenses += e.amount;
    if (e.date === targetDate) {
      todayExpenses += e.amount;
    }
  }

  const todayProfit = todaySales - todayExpenses;
  const netProfit = totalSales - totalExpenses;
  const profitMarginPct = totalSales > 0 ? Number(((netProfit / totalSales) * 100).toFixed(1)) : 0;

  let pendingCreditTotal = 0;
  let openCreditCustomers = 0;
  for (const c of credits) {
    const due = getCreditBalance(c);
    if (due > 0 && c.status === 'open') {
      pendingCreditTotal += due;
      openCreditCustomers += 1;
    }
  }

  let lowStockCount = 0;
  let inventoryValue = 0;
  for (const item of inventory) {
    if (item.quantity <= item.reorderLevel) {
      lowStockCount += 1;
    }
    inventoryValue += item.quantity * item.unitPrice;
  }

  return {
    todaySales,
    todayExpenses,
    todayProfit,
    totalSales,
    totalExpenses,
    netProfit,
    profitMarginPct,
    pendingCreditTotal,
    openCreditCustomers,
    lowStockCount,
    inventoryValue,
  };
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  sales: number;
  expenses: number;
  profit: number;
}

export function calculateDailyTrend(
  sales: SaleRecord[],
  expenses: ExpenseRecord[],
  days: number = 7,
  now: Date = new Date()
): DailyTrendPoint[] {
  const dates = getLastNDates(days, now);
  return dates.map((date) => {
    const daySales = sales
      .filter((s) => s.date === date)
      .reduce((acc, s) => acc + s.amount, 0);
    const dayExpenses = expenses
      .filter((e) => e.date === date)
      .reduce((acc, e) => acc + e.amount, 0);
    const parsed = new Date(`${date}T00:00:00`);
    const label = parsed.toLocaleDateString('en-IN', { weekday: 'short' });
    return {
      date,
      label,
      sales: daySales,
      expenses: dayExpenses,
      profit: daySales - dayExpenses,
    };
  });
}

export interface CategoryBreakdownRow {
  category: ExpenseCategory;
  total: number;
  percentage: number;
}

export function calculateExpenseBreakdown(expenses: ExpenseRecord[]): CategoryBreakdownRow[] {
  const totals = new Map<ExpenseCategory, number>();
  let grandTotal = 0;
  for (const e of expenses) {
    grandTotal += e.amount;
    totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount);
  }
  const rows: CategoryBreakdownRow[] = [];
  for (const [category, total] of totals.entries()) {
    rows.push({
      category,
      total,
      percentage: grandTotal > 0 ? Number(((total / grandTotal) * 100).toFixed(1)) : 0,
    });
  }
  return rows.sort((a, b) => b.total - a.total);
}

const MULTILINGUAL_ITEM_ALIASES: Record<string, string[]> = {
  rice: ['బియ్యం', 'biyyam', 'चावल', 'chawal', 'அரிசி', 'arisi', 'ಅಕ್ಕಿ', 'akki', 'അരി', 'sona masoori', 'basmati'],
  biscuits: ['బిస్కెట్లు', 'biscuit', 'बिस्कुट', 'பிஸ்கட்', 'parle', 'good day'],
  dal: ['పప్పు', 'pappu', 'दाल', 'dal', 'பருப்பு', 'paruppu', 'ಬೇಳೆ', 'toor', 'moong', 'lentils'],
  oil: ['నూనె', 'nune', 'तेल', 'tel', 'எண்ணெய்', 'ennai', 'ಎಣ್ಣೆ', 'sunflower', 'groundnut'],
  sugar: ['చక్కెర', 'panchadara', 'चीनी', 'chini', 'शक्कर', 'சர்க்கரை', 'sakkarai', 'ಸಕ್ಕರೆ', 'sugar'],
  milk: ['పాలు', 'paalu', 'दूध', 'doodh', 'பால்', 'paal', 'ಹಾಲು', 'haalu', 'പാൽ', 'amul', 'curd'],
  tea: ['టీ', 'chai', 'चाय', 'தேநீர்', 'ಟೀ', 'tea', 'tata tea'],
  salt: ['ఉప్పు', 'uppu', 'नमक', 'namak', 'உப்பு', 'ಉಪ್ಪು', 'salt'],
};

export function matchInventoryItemByName(
  inventory: InventoryItem[],
  query: string
): InventoryItem | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  const exact = inventory.find((item) => item.name.toLowerCase() === q);
  if (exact) return exact;

  const directPartial = inventory.find(
    (item) =>
      item.name.toLowerCase().includes(q) || q.includes(item.name.toLowerCase())
  );
  if (directPartial) return directPartial;

  for (const [canonical, aliases] of Object.entries(MULTILINGUAL_ITEM_ALIASES)) {
    const queryMatchesAlias =
      q.includes(canonical) || aliases.some((a) => q.includes(a.toLowerCase()));
    if (queryMatchesAlias) {
      const matched = inventory.find((item) => {
        const lower = item.name.toLowerCase();
        return (
          lower.includes(canonical) ||
          aliases.some((a) => lower.includes(a.toLowerCase()))
        );
      });
      if (matched) return matched;
    }
  }

  return null;
}

export function validateSaleInput(input: {
  amount: number;
  itemSummary: string;
  date: string;
}): string | null {
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 10000000) {
    return 'Enter a valid sale amount between ₹1 and ₹1,00,00,000.';
  }
  const summaryLen = Array.from(input.itemSummary.trim()).length;
  if (summaryLen < 1 || summaryLen > 200) {
    return 'Item summary must be 1 to 200 characters.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return 'Date must use YYYY-MM-DD format.';
  }
  return null;
}

export function validateExpenseInput(input: {
  amount: number;
  description: string;
  date: string;
}): string | null {
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 10000000) {
    return 'Enter a valid expense amount between ₹1 and ₹1,00,00,000.';
  }
  const descLen = Array.from(input.description.trim()).length;
  if (descLen < 1 || descLen > 200) {
    return 'Description must be 1 to 200 characters.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return 'Date must use YYYY-MM-DD format.';
  }
  return null;
}

export function validateInventoryInput(input: {
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  reorderLevel: number;
}): string | null {
  const nameLen = Array.from(input.name.trim()).length;
  if (nameLen < 1 || nameLen > 120) {
    return 'Item name must be 1 to 120 characters.';
  }
  if (!Number.isFinite(input.quantity) || input.quantity < 0 || input.quantity > 1000000) {
    return 'Quantity must be 0 or greater.';
  }
  const unitLen = Array.from(input.unit.trim()).length;
  if (unitLen < 1 || unitLen > 20) {
    return 'Unit must be 1 to 20 characters.';
  }
  if (!Number.isFinite(input.unitPrice) || input.unitPrice < 0 || input.unitPrice > 1000000) {
    return 'Unit price must be 0 or greater.';
  }
  if (!Number.isFinite(input.reorderLevel) || input.reorderLevel < 0 || input.reorderLevel > 100000) {
    return 'Reorder threshold must be 0 or greater.';
  }
  return null;
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildLedgerCsv(
  sales: SaleRecord[],
  expenses: ExpenseRecord[],
  credits: CreditRecord[]
): string {
  const lines: string[] = [
    ['Type', 'Date', 'PartyOrCategory', 'Description', 'PaymentMethod', 'AmountINR', 'Source']
      .map(escapeCsvCell)
      .join(','),
  ];

  for (const s of sales) {
    lines.push(
      [
        'Sale',
        s.date,
        s.customerName || 'Walk-in Customer',
        s.itemSummary,
        s.paymentMethod.toUpperCase(),
        s.amount,
        s.source,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const e of expenses) {
    lines.push(
      [
        'Expense',
        e.date,
        e.category,
        e.description,
        e.paymentMethod.toUpperCase(),
        -e.amount,
        e.source,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const c of credits) {
    const due = getCreditBalance(c);
    lines.push(
      [
        'KhataCredit',
        c.dueDate || getTodayISO(),
        c.customerName,
        c.lastNote || `Status: ${c.status}`,
        'CREDIT',
        due,
        'khata',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\n');
}

export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

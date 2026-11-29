export type BuiltInLanguageCode =
  | 'auto'
  | 'en'
  | 'te'
  | 'hi'
  | 'ta'
  | 'kn'
  | 'ml'
  | 'bn'
  | 'mr'
  | 'gu'
  | 'pa'
  | 'ur'
  | 'ar'
  | 'zh'
  | 'ja'
  | 'ko'
  | 'fr'
  | 'de'
  | 'es'
  | 'pt'
  | 'mixed';

// Supports all built-in languages plus any custom BCP-47 / ISO language code or name
export type LanguageMode = BuiltInLanguageCode | (string & {});

export type AppPage =
  | 'dashboard'
  | 'voice'
  | 'sales'
  | 'expenses'
  | 'inventory'
  | 'credit'
  | 'reports'
  | 'settings';

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'credit';
export type ExpensePaymentMethod = 'cash' | 'upi' | 'bank';
export type ExpenseCategory = 'stock' | 'rent' | 'electricity' | 'transport' | 'staff' | 'misc';
export type InventoryCategory =
  | 'grains'
  | 'snacks'
  | 'beverages'
  | 'dairy'
  | 'personal_care'
  | 'spices'
  | 'other';

export interface ShopProfile {
  ownerId: string;
  shopName: string;
  ownerName: string;
  phone?: string;
  address?: string;
  preferredLanguage: LanguageMode;
  lowStockThreshold: number;
  voiceReplyEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SaleRecord {
  id: string;
  ownerId: string;
  amount: number;
  itemSummary: string;
  paymentMethod: PaymentMethod;
  customerName?: string;
  source: 'manual' | 'voice';
  note?: string;
  date: string; // YYYY-MM-DD
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExpenseRecord {
  id: string;
  ownerId: string;
  amount: number;
  category: ExpenseCategory;
  description: string;
  paymentMethod: ExpensePaymentMethod;
  source: 'manual' | 'voice';
  date: string; // YYYY-MM-DD
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  ownerId: string;
  name: string;
  category: InventoryCategory;
  quantity: number;
  unit: string;
  unitPrice: number;
  reorderLevel: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CreditRecord {
  id: string;
  ownerId: string;
  customerName: string;
  phone?: string;
  totalCredit: number;
  paidAmount: number;
  status: 'open' | 'settled';
  lastNote?: string;
  dueDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VoiceInteractionLog {
  id: string;
  ownerId: string;
  transcript: string;
  language: LanguageMode;
  intent: string;
  replyText: string;
  confirmed: boolean;
  createdAt?: unknown;
}

export type VoiceIntentType =
  | 'record_sale'
  | 'record_expense'
  | 'add_inventory'
  | 'record_credit'
  | 'receive_credit_payment'
  | 'query_inventory'
  | 'query_summary'
  | 'general_help';

export interface VoiceExtractedData {
  amount?: number;
  itemSummary?: string;
  paymentMethod?: PaymentMethod | ExpensePaymentMethod;
  expenseCategory?: ExpenseCategory;
  description?: string;
  itemName?: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number;
  inventoryCategory?: InventoryCategory;
  customerName?: string;
  note?: string;
  date?: string;
  queryMetric?: 'sales' | 'expenses' | 'profit' | 'credit' | 'overview';
}

export interface ParsedVoiceCommand {
  intent: VoiceIntentType;
  requiresConfirmation: boolean;
  detectedLanguage: LanguageMode;
  replyText: string;
  speakText: string;
  extractedData: VoiceExtractedData;
  summaryTitle: string;
}

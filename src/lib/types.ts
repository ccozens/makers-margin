import type { Timestamp } from 'firebase/firestore';

// ─── PLATFORMS ────────────────────────────────────────────────────────────────

export type Platform = 'etsy' | 'ebay' | 'vinted' | 'facebook';

export const PLATFORM_LABELS: Record<Platform, string> = {
  etsy: 'Etsy',
  ebay: 'eBay',
  vinted: 'Vinted',
  facebook: 'Facebook Marketplace'
};

export const PLATFORM_COLOURS: Record<Platform, string> = {
  etsy: 'bg-orange-100 text-orange-800',
  ebay: 'bg-blue-100 text-blue-800',
  vinted: 'bg-teal-100 text-teal-800',
  facebook: 'bg-indigo-100 text-indigo-800'
};

// ─── SALES ────────────────────────────────────────────────────────────────────

export interface Sale {
  id: string;
  platform: Platform;
  title: string;
  saleAmount: number;        // Gross sale price — pence
  platformFee: number;       // Transaction + listing fees — pence
  postage: number;           // Postage cost paid by seller — pence
  postageCharged: number;    // Postage charged to buyer — pence
  materialsCost: number;     // Materials cost — pence (from recipe card or manual)
  recipeCardId?: string;
  notes?: string;
  saleDate: Timestamp;
  taxYear: string;           // e.g. "2026-27"
  source: 'api' | 'manual';
  externalId?: string;       // Etsy receipt ID or eBay transaction ID
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// Derived — calculated client-side, never stored
export interface SaleWithDerived extends Sale {
  netProfit: number;         // saleAmount - platformFee - postage - materialsCost
  postageProfit: number;     // postageCharged - postage
}

export function deriveSale(sale: Sale): SaleWithDerived {
  return {
    ...sale,
    netProfit: sale.saleAmount - sale.platformFee - sale.postage - sale.materialsCost,
    postageProfit: sale.postageCharged - sale.postage
  };
}

// ─── EXPENSES ─────────────────────────────────────────────────────────────────

export type ExpenseCategory =
  | 'materials'
  | 'postage'
  | 'packaging'
  | 'platform_subscription'
  | 'bank_fees'
  | 'other';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  materials: 'Materials',
  postage: 'Postage',
  packaging: 'Packaging',
  platform_subscription: 'Platform subscription',
  bank_fees: 'Bank / payment fees',
  other: 'Other'
};

export const EXPENSE_DEDUCTIBILITY: Record<ExpenseCategory, string> = {
  materials: 'Allowable — wholly and exclusively for business',
  postage: 'Allowable — cost of postage paid by you',
  packaging: 'Allowable — wholly and exclusively for business',
  platform_subscription: 'Allowable — business subscription (e.g. Etsy Plus)',
  bank_fees: 'Allowable — business banking and payment processing fees',
  other: 'May be allowable if wholly and exclusively for business — verify with HMRC'
};

export interface Expense {
  id: string;
  category: ExpenseCategory;
  description: string;
  amount: number;            // Pence
  supplier?: string;
  expenseDate: Timestamp;
  taxYear: string;
  notes?: string;
  receiptUrl?: string;
  createdAt: Timestamp;
}

// ─── RECIPE CARDS ─────────────────────────────────────────────────────────────

export interface RecipeMaterial {
  name: string;
  supplier?: string;
  unitCost: number;          // Pence
  quantity: number;
  unit: string;              // e.g. "board", "ml", "g", "sheet"
}

export interface RecipeFinish {
  product: string;           // e.g. "Polyx Oil Raw"
  brand: string;             // e.g. "Osmo"
  method: string;            // e.g. "2 coats, lint-free cloth"
  costPerUse?: number;       // Pence — optional
}

export interface RecipeCard {
  id: string;
  name: string;
  description?: string;
  category?: string;
  materials: RecipeMaterial[];
  finishes: RecipeFinish[];
  estimatedMaterialCost: number;   // Auto-sum of materials (pence)
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ─── INTEGRATIONS ─────────────────────────────────────────────────────────────

export type IntegrationPlatform = 'etsy' | 'ebay';

export interface Integration {
  platform: IntegrationPlatform;
  connected: boolean;
  shopId?: string;
  accessToken: string;
  refreshToken: string;
  tokenExpiry: Timestamp;
  lastSyncedAt?: Timestamp;
  lastSyncCount?: number;
}

// ─── PLATFORM FEES ────────────────────────────────────────────────────────────

export const PLATFORM_FEE_DEFAULTS: Record<Platform, { description: string; estimate: (amount: number) => number }> = {
  etsy: {
    description: 'Etsy charges £0.16 listing fee + 6.5% transaction fee + 4% + £0.20 payment processing',
    estimate: (amount) => Math.round(16 + amount * 0.065 + amount * 0.04 + 20)
  },
  ebay: {
    description: 'eBay charges approximately 12.8% final value fee (category-dependent — actual fee pulled from API)',
    estimate: (amount) => Math.round(amount * 0.128)
  },
  vinted: {
    description: 'Vinted charges no seller fees — buyers pay a protection fee',
    estimate: () => 0
  },
  facebook: {
    description: 'Facebook Marketplace charges no fees',
    estimate: () => 0
  }
};

// ─── TAX YEARS ────────────────────────────────────────────────────────────────

export interface TaxYearSummary {
  taxYear: string;
  grossIncome: number;
  platformFees: number;
  postageCosts: number;
  materialsCosts: number;
  packagingCosts: number;
  otherExpenses: number;
  totalAllowableExpenses: number;
  taxableProfit: number;
  estimatedIncomeTax: number;
  estimatedClass2NI: number;
  estimatedClass4NI: number;
  estimatedTotalLiability: number;
  byPlatform: Record<Platform, { gross: number; fees: number; count: number }>;
}

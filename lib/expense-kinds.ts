/** Shared by the server and the expenses screen; no database here. */

export const EXPENSE_KINDS = ['STOCK', 'RENT', 'ELECTRICITY', 'WAGES', 'TRANSPORT', 'OTHER'] as const;
export type ExpenseKind = (typeof EXPENSE_KINDS)[number];

/** Largest single expense accepted: ₹10 lakh. A typo guard, not a policy. */
export const MAX_EXPENSE_PAISE = 10_00_000_00;

export type MonthSummary = {
  salesPaise: number;
  spentPaise: number;
  /** Sales less spent; negative when more went out than came in. */
  earnedPaise: number;
  byKind: Record<ExpenseKind, number>;
};

export interface AccountRef {
  id: string;
  number: string;
  name: string;
  archived?: boolean;
}

/** One past decision. A correction is when the user changed the suggestion. */
export interface HistoryEntry {
  vendorNormalized: string;
  vendorDisplay: string;
  accountId: string;
  at: number; // epoch ms
  correction: boolean;
}

/** One filed receipt's account, used to learn what a person (or a role) files most often. */
export interface UsageEntry {
  accountId: string;
  at: number; // epoch ms
}

export interface Suggestion {
  accountId: string;
  reason: string;
  source: "history" | "claude" | "habit" | "role";
  score: number;
}

export interface ExampleExpense {
  vendor: string;
  name: string;
  accountNumber: string;
  accountName: string;
  totalCents: number | null;
}

export interface ReceiptFacts {
  vendor: string;
  name: string;
  totalCents: number | null;
  lineItems: string[];
}

/** Injected so the module stays pure and testable. Returns up to 3 {accountId, reason}. */
export type LlmRanker = (input: {
  receipt: ReceiptFacts;
  accounts: AccountRef[];
  examples: ExampleExpense[];
  /** The user's job title, e.g. "Pastor for Discipleship"; accounts for that role are likelier. */
  userRole?: string;
  /** Accounts this person files under most, and accounts others in their role file under. */
  habits?: { mine: AccountRef[]; role: AccountRef[] };
}) => Promise<{ accountId: string; reason: string }[]>;

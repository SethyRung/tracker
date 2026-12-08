import type { Currency } from "./money";
import type { BillShare } from "./weight";

export interface SettlementEntry {
  amountMinor: number;
  paidByMembershipId: string;
  splitEqually?: boolean;
  clearedAt?: Date | string | null;
  weights: ReadonlyArray<BillShare>;
}

export interface SettlementMember {
  id: string;
  joinedAt: Date;
  leftAt: Date | null;
}

export interface SettlementBalance {
  membershipId: string;
  paid: number;
  owed: number;
  net: number;
}

export interface SettlementTransfer {
  fromMembershipId: string;
  toMembershipId: string;
  amountMinor: number;
  amountTenThousandths?: number;
  approximate?: boolean;
}

export interface SettlementResult {
  balances: Array<SettlementBalance>;
  transfers: Array<SettlementTransfer>;

  totalImbalance: number;
}

export interface SuggestedTransfer extends SettlementTransfer {
  fromName: string;
  toName: string;
}

export interface ClearingResult {
  clearedAt: string | null;
  bills: Array<{
    id: string;
    date: string;
    notes: string | null;
    categoryName: string | null;
    paidBy: string;
    currency: Currency;
    amountMinor: number;
  }>;
  plans: Array<{ currency: Currency; suggestTransfer: Array<SuggestedTransfer> }>;
}

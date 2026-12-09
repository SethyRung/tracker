export type LedgerStatusFilter = "all" | "uncleared" | "cleared" | "undo_requested";

export interface LedgerFilterState {
  search: string;
  currency: string;
  categoryId: string;
  paidByMembershipId: string;
  status: LedgerStatusFilter;
}

export interface FilterableLedgerEntry {
  currency: string;
  categoryId: string | null;
  paidByMembershipId: string;
  isFormerPayer: boolean;
  clearedAt: string | null;
  clearUndoRequestedAt: string | null;
  title: string;
  categoryName: string;
  payerName: string;
  searchAttendees: string;
  formattedAmount: string;
  rawAmountText: string;
}

export function matchesLedgerFilters(
  entry: FilterableLedgerEntry,
  filters: LedgerFilterState,
  locale: string,
): boolean {
  if (filters.currency !== "all" && entry.currency !== filters.currency) {
    return false;
  }

  if (
    filters.categoryId !== "all" &&
    entry.categoryId !== filters.categoryId &&
    !(filters.categoryId === "uncategorized" && !entry.categoryId)
  ) {
    return false;
  }

  if (
    filters.paidByMembershipId !== "all" &&
    entry.paidByMembershipId !== filters.paidByMembershipId &&
    !(filters.paidByMembershipId === "former" && entry.isFormerPayer)
  ) {
    return false;
  }

  switch (filters.status) {
    case "uncleared":
      if (entry.clearedAt) {
        return false;
      }
      break;
    case "cleared":
      if (!entry.clearedAt || entry.clearUndoRequestedAt) {
        return false;
      }
      break;
    case "undo_requested":
      if (!entry.clearUndoRequestedAt) {
        return false;
      }
      break;
    default:
      break;
  }

  const query = filters.search.trim().toLocaleLowerCase(locale);
  if (!query) {
    return true;
  }

  return [
    entry.title,
    entry.categoryName,
    entry.payerName,
    entry.searchAttendees,
    entry.formattedAmount,
    entry.rawAmountText,
  ].some((value) => value.toLocaleLowerCase(locale).includes(query));
}

import { describe, expect, it } from "vitest";
import type { FilterableLedgerEntry, LedgerFilterState } from "../../shared/utils/ledger-filter";
import { matchesLedgerFilters } from "../../shared/utils/ledger-filter";

function makeEntry(overrides: Partial<FilterableLedgerEntry> = {}): FilterableLedgerEntry {
  return {
    currency: "USD",
    categoryId: "cat-rent",
    paidByMembershipId: "m-alice",
    isFormerPayer: false,
    clearedAt: null,
    clearUndoRequestedAt: null,
    title: "Monthly Rent",
    categoryName: "Rent",
    payerName: "Alice",
    searchAttendees: "Alice Bob",
    formattedAmount: "$120.00",
    rawAmountText: "120.00",
    ...overrides,
  };
}

function makeFilters(overrides: Partial<LedgerFilterState> = {}): LedgerFilterState {
  return {
    search: "",
    currency: "all",
    categoryId: "all",
    paidByMembershipId: "all",
    status: "all",
    ...overrides,
  };
}

describe("matchesLedgerFilters", () => {
  it("matches all entries when filters are at default", () => {
    expect(matchesLedgerFilters(makeEntry(), makeFilters(), "en")).toBe(true);
  });

  it("filters by currency, category, and uncategorized", () => {
    const usdRent = makeEntry();
    const khrUncat = makeEntry({
      currency: "KHR",
      categoryId: null,
      categoryName: "Uncategorized",
    });

    expect(matchesLedgerFilters(usdRent, makeFilters({ currency: "KHR" }), "en")).toBe(false);
    expect(matchesLedgerFilters(khrUncat, makeFilters({ currency: "KHR" }), "en")).toBe(true);
    expect(matchesLedgerFilters(khrUncat, makeFilters({ categoryId: "uncategorized" }), "en")).toBe(
      true,
    );
    expect(matchesLedgerFilters(usdRent, makeFilters({ categoryId: "uncategorized" }), "en")).toBe(
      false,
    );
  });

  it("filters by payer including former roommates", () => {
    const active = makeEntry({ paidByMembershipId: "m-alice", isFormerPayer: false });
    const former = makeEntry({ paidByMembershipId: "m-old", isFormerPayer: true });

    expect(matchesLedgerFilters(active, makeFilters({ paidByMembershipId: "m-alice" }), "en")).toBe(
      true,
    );
    expect(matchesLedgerFilters(active, makeFilters({ paidByMembershipId: "m-bob" }), "en")).toBe(
      false,
    );
    expect(matchesLedgerFilters(former, makeFilters({ paidByMembershipId: "former" }), "en")).toBe(
      true,
    );
    expect(matchesLedgerFilters(active, makeFilters({ paidByMembershipId: "former" }), "en")).toBe(
      false,
    );
  });

  it("filters by clearing status", () => {
    const uncleared = makeEntry();
    const cleared = makeEntry({ clearedAt: "2026-12-01T00:00:00Z" });
    const undoPending = makeEntry({
      clearedAt: "2026-12-01T00:00:00Z",
      clearUndoRequestedAt: "2026-12-02T00:00:00Z",
    });

    expect(matchesLedgerFilters(uncleared, makeFilters({ status: "uncleared" }), "en")).toBe(true);
    expect(matchesLedgerFilters(cleared, makeFilters({ status: "uncleared" }), "en")).toBe(false);

    expect(matchesLedgerFilters(cleared, makeFilters({ status: "cleared" }), "en")).toBe(true);
    expect(matchesLedgerFilters(undoPending, makeFilters({ status: "cleared" }), "en")).toBe(false);

    expect(matchesLedgerFilters(undoPending, makeFilters({ status: "undo_requested" }), "en")).toBe(
      true,
    );
    expect(matchesLedgerFilters(cleared, makeFilters({ status: "undo_requested" }), "en")).toBe(
      false,
    );
  });

  it("searches across title, category, payer, attendees, and formatted/raw amount", () => {
    const entry = makeEntry({
      title: "Electricity Bill",
      categoryName: "Utilities",
      payerName: "Sokha",
      searchAttendees: "Sokha Dara",
      formattedAmount: "៛45,000",
      rawAmountText: "45000",
    });

    expect(matchesLedgerFilters(entry, makeFilters({ search: "  electr " }), "en")).toBe(true);
    expect(matchesLedgerFilters(entry, makeFilters({ search: "util" }), "en")).toBe(true);
    expect(matchesLedgerFilters(entry, makeFilters({ search: "dara" }), "en")).toBe(true);
    expect(matchesLedgerFilters(entry, makeFilters({ search: "45,000" }), "en")).toBe(true);
    expect(matchesLedgerFilters(entry, makeFilters({ search: "45000" }), "en")).toBe(true);
    expect(matchesLedgerFilters(entry, makeFilters({ search: "groceries" }), "en")).toBe(false);
  });
});

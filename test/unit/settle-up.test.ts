import { describe, expect, it } from "vitest";
import type { SuggestedTransfer } from "../../shared/types/settlement";
import { getClearableBills, splitViewerTransfers } from "../../shared/utils/settle-up";

const transfer = (
  fromMembershipId: string,
  toMembershipId: string,
  amountMinor: number,
): SuggestedTransfer => ({
  fromMembershipId,
  fromName: fromMembershipId,
  toMembershipId,
  toName: toMembershipId,
  amountMinor,
});

describe("splitViewerTransfers", () => {
  it("groups USD and KHR transfers into youOwe and owedToYou for the viewer", () => {
    const usdToAlice = transfer("me", "alice", 1250);
    const bobToMe = transfer("bob", "me", 500);
    const khrToCarol = transfer("me", "carol", 20_000);
    const unrelated = transfer("alice", "bob", 300);

    expect(
      splitViewerTransfers(
        {
          usd: [usdToAlice, bobToMe, unrelated],
          khr: [khrToCarol],
        },
        "me",
      ),
    ).toEqual({
      youOwe: [
        { currency: "USD", transfer: usdToAlice },
        { currency: "KHR", transfer: khrToCarol },
      ],
      owedToYou: [{ currency: "USD", transfer: bobToMe }],
    });
  });

  it("returns empty lists when viewerMembershipId is missing", () => {
    expect(splitViewerTransfers({ usd: [transfer("me", "alice", 100)] }, undefined)).toEqual({
      youOwe: [],
      owedToYou: [],
    });
  });
});

describe("getClearableBills", () => {
  it("returns only published, uncleared bills paid by the viewer sorted newest-first", () => {
    const older = {
      id: "older",
      status: "published",
      clearedAt: null,
      paidByMembershipId: "me",
      date: "2026-12-01T00:00:00.000Z",
      createdAt: "2026-12-01T01:00:00.000Z",
    };
    const newerSameDay = {
      id: "newer-same-day",
      status: "published",
      clearedAt: null,
      paidByMembershipId: "me",
      date: "2026-12-05T00:00:00.000Z",
      createdAt: "2026-12-05T08:00:00.000Z",
    };
    const earlierSameDay = {
      id: "earlier-same-day",
      status: "published",
      clearedAt: null,
      paidByMembershipId: "me",
      date: "2026-12-05T00:00:00.000Z",
      createdAt: "2026-12-05T02:00:00.000Z",
    };
    const draft = {
      id: "draft",
      status: "draft",
      clearedAt: null,
      paidByMembershipId: "me",
      date: "2026-12-09T00:00:00.000Z",
      createdAt: "2026-12-09T00:00:00.000Z",
    };
    const alreadyCleared = {
      id: "cleared",
      status: "published",
      clearedAt: "2026-12-06T00:00:00.000Z",
      paidByMembershipId: "me",
      date: "2026-12-08T00:00:00.000Z",
      createdAt: "2026-12-08T00:00:00.000Z",
    };
    const otherPayer = {
      id: "other",
      status: "published",
      clearedAt: null,
      paidByMembershipId: "alice",
      date: "2026-12-07T00:00:00.000Z",
      createdAt: "2026-12-07T00:00:00.000Z",
    };

    expect(
      getClearableBills(
        [older, earlierSameDay, draft, alreadyCleared, otherPayer, newerSameDay],
        "me",
      ).map((entry) => entry.id),
    ).toEqual(["newer-same-day", "earlier-same-day", "older"]);
  });

  it("returns empty array when viewerMembershipId is undefined", () => {
    expect(
      getClearableBills(
        [
          {
            id: "1",
            status: "published",
            clearedAt: null,
            paidByMembershipId: "me",
            date: "2026-12-01T00:00:00.000Z",
            createdAt: "2026-12-01T00:00:00.000Z",
          },
        ],
        undefined,
      ),
    ).toEqual([]);
  });
});

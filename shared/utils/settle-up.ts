import type { Currency } from "../types/money";
import type { SuggestedTransfer } from "../types/settlement";

export interface ViewerTransfer {
  currency: Currency;
  transfer: SuggestedTransfer;
}

export interface ClearableEntryCandidate {
  id: string;
  status: string;
  clearedAt: string | Date | null;
  paidByMembershipId: string;
  date: string;
  createdAt: string;
}

export interface ViewerTransfersSummary {
  youOwe: Array<ViewerTransfer>;
  owedToYou: Array<ViewerTransfer>;
}

export function splitViewerTransfers(
  plans: {
    usd?: ReadonlyArray<SuggestedTransfer>;
    khr?: ReadonlyArray<SuggestedTransfer>;
  },
  viewerMembershipId: string | undefined,
): ViewerTransfersSummary {
  const youOwe: Array<ViewerTransfer> = [];
  const owedToYou: Array<ViewerTransfer> = [];

  if (!viewerMembershipId) {
    return { youOwe, owedToYou };
  }

  const buckets: Array<{ currency: Currency; transfers: ReadonlyArray<SuggestedTransfer> }> = [
    { currency: "USD", transfers: plans.usd ?? [] },
    { currency: "KHR", transfers: plans.khr ?? [] },
  ];

  for (const bucket of buckets) {
    for (const transfer of bucket.transfers) {
      if (transfer.fromMembershipId === viewerMembershipId) {
        youOwe.push({ currency: bucket.currency, transfer });
      } else if (transfer.toMembershipId === viewerMembershipId) {
        owedToYou.push({ currency: bucket.currency, transfer });
      }
    }
  }

  return { youOwe, owedToYou };
}

export function getClearableBills<T extends ClearableEntryCandidate>(
  entries: ReadonlyArray<T>,
  viewerMembershipId: string | undefined,
): Array<T> {
  if (!viewerMembershipId) {
    return [];
  }

  return entries
    .filter(
      (entry) =>
        entry.status === "published" &&
        !entry.clearedAt &&
        entry.paidByMembershipId === viewerMembershipId,
    )
    .toSorted(
      (a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime() ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
}

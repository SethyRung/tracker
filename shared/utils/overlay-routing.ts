export const DASHBOARD_OVERLAY_NAMES = [
  "send",
  "receive",
  "categories",
  "members",
  "ledger",
  "summary",
  "settings",
  "account",
  "addBill",
  "foodPick",
  "quickSplit",
  "settleUp",
  "notifications",
] as const;

export type DashboardOverlayName = (typeof DASHBOARD_OVERLAY_NAMES)[number];

const LAYER_HASH_RE = /^#layer-([1-9]\d*)$/;

export function parseDashboardOverlay(value: unknown): DashboardOverlayName | null {
  const raw: unknown = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") {
    return null;
  }
  return DASHBOARD_OVERLAY_NAMES.find((name) => name === raw) ?? null;
}

export function formatLayerHash(depth: number): string {
  return depth > 0 ? `#layer-${depth}` : "";
}

export function parseLayerDepth(hash: string): number {
  const match = LAYER_HASH_RE.exec(hash);
  return match?.[1] ? Number.parseInt(match[1], 10) : 0;
}

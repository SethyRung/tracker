export function splitLabel(
  weights: ReadonlyArray<{ membershipId: string; weightBps: number }>,
  nameOf: (membershipId: string) => string,
): string {
  const rows = weights.map((weight) => ({
    name: nameOf(weight.membershipId),
    weightBps: weight.weightBps,
  }));
  const [firstRow, secondRow] = rows;
  if (!firstRow) {
    return "—";
  }
  if (!secondRow) {
    return `${firstRow.name} (100%)`;
  }

  const first = firstRow.weightBps;
  const equal = rows.every((row) => Math.abs(row.weightBps - first) <= 1);
  if (rows.length === 2) {
    return `${firstRow.name} & ${secondRow.name} (${pct(firstRow.weightBps)}/${pct(secondRow.weightBps)})`;
  }
  if (equal) {
    return `Equal (${pct(first)}% each)`;
  }
  return rows.map((row) => `${pct(row.weightBps)}%`).join("/");
}

function pct(bps: number) {
  return Math.round(bps / 100);
}

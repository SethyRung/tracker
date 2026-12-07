interface ClearingImageOptions {
  roomName: string;
  locale: string;
  members: ReadonlyMap<string, { color?: string | null }>;
  labels: {
    title: string;
    billsCleared: string;
    billColumns: [string, string, string, string];
    member: string;
    uncategorized: string;
    suggestedTransfers: string;
    noTransfers: string;
    toSettle: (amount: string) => string;
  };
}

const width = 800;
const pageHeight = 1440;
const inset = 42;
const right = width - inset;
const contentWidth = right - inset;
const lineHeight = 34;
const ink = "#251b1b";
const muted = "#675c5a";
const border = "#e6e1df";

export async function createClearingImages(result: ClearingResult, options: ClearingImageOptions) {
  if (!result.clearedAt || !result.bills.length) {
    return [];
  }
  const { labels, locale, members, roomName } = options;
  await Promise.allSettled(
    [400, 600, 750].flatMap((weight) => [
      document.fonts.load(`${weight} 24px Inter`, "Clearing 0123456789"),
      document.fonts.load(`${weight} 24px "Noto Sans Khmer"`, "សង្ខេប៛"),
    ]),
  );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = pageHeight;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas is unavailable");
  }
  const ctx = context;

  const dates = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: PHNOM_PENH_TZ,
  });
  const fullDate = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: PHNOM_PENH_TZ,
  });
  const subtitle = `${roomName} · ${fullDate.format(new Date(result.clearedAt))}`;
  const words =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(locale, { granularity: "word" })
      : undefined;
  const graphemes =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(locale, { granularity: "grapheme" })
      : undefined;
  const pages: Array<Blob> = [];
  let y = 0;

  function font(size: number, weight = 400) {
    ctx.font = `${weight} ${size}px Inter, "Noto Sans Khmer", sans-serif`;
  }

  function wrap(text: string, maxWidth: number, size: number, weight = 400) {
    font(size, weight);
    const lines: Array<string> = [];
    let line = "";
    const fits = (value: string) => ctx.measureText(value).width <= maxWidth;
    const normalized = text.trim().replaceAll(/\s+/g, " ");
    const segments = words
      ? Array.from(words.segment(normalized), ({ segment }) => segment)
      : (normalized.match(/\S+|\s+/g) ?? []);
    for (const segment of segments) {
      if (fits(line + segment)) {
        line += segment;
        continue;
      }
      if (line.trim()) {
        lines.push(line.trimEnd());
      }
      line = "";
      const word = segment.trimStart();
      const characters = graphemes
        ? Array.from(graphemes.segment(word), ({ segment }) => segment)
        : Array.from(word);
      for (const char of characters) {
        if (line && !fits(line + char)) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    if (line.trim()) {
      lines.push(line.trimEnd());
    }
    return lines;
  }

  function text(
    lines: Array<string>,
    x: number,
    top: number,
    size: number,
    weight: number,
    color = ink,
    align: CanvasTextAlign = "left",
  ) {
    font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    for (const [index, line] of lines.entries()) {
      ctx.fillText(line, x, top + index * lineHeight);
    }
  }

  function rounded(x: number, top: number, w: number, h: number, fill?: string) {
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, top, w, h, 15);
    } else {
      ctx.rect(x, top, w, h);
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    } else {
      ctx.strokeStyle = border;
      ctx.stroke();
    }
  }

  function divider() {
    ctx.fillStyle = border;
    ctx.fillRect(inset, y, contentWidth, 1);
  }

  function startPage() {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, pageHeight);
    ctx.fillStyle = "#b52229";
    ctx.fillRect(0, 0, width, 10);
    const title = wrap(labels.title, contentWidth, 48, 750);
    text(title, inset, 69, 48, 750);
    const detail = wrap(subtitle, contentWidth, 23);
    text(detail, inset, 108 + (title.length - 1) * lineHeight, 23, 400, muted);
    y = 118 + (title.length + detail.length - 1) * lineHeight;
  }

  async function savePage() {
    const cropped = document.createElement("canvas");
    cropped.width = width;
    cropped.height = Math.min(pageHeight, y + inset);
    const croppedContext = cropped.getContext("2d");
    if (!croppedContext) {
      throw new Error("Could not create clearing image canvas");
    }
    croppedContext.drawImage(canvas, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => {
      cropped.toBlob(resolve, "image/png");
    });
    if (!blob) {
      throw new Error("Could not encode clearing image");
    }
    pages.push(blob);
  }

  const billColumns = [
    { width: 229, x: inset + 16, weight: 600, align: "left" },
    { width: 128, x: inset + 245, weight: 400, align: "left" },
    { width: 157, x: inset + 373, weight: 400, align: "left" },
    { width: 202, x: right - 16, weight: 600, align: "right" },
  ] as const;
  function billTable() {
    text([labels.billsCleared], inset, y + 27, 26, 750);
    y += 44;
    const top = y;
    const columns = billColumns.map((column, index) => ({
      ...column,
      lines: wrap(labels.billColumns[index] ?? "", column.width - 30, 20, 600),
    }));
    const height = 14 + Math.max(...columns.map(({ lines }) => lines.length)) * lineHeight;
    rounded(inset, y, contentWidth, height, "#f8f2f1");
    columns.forEach(({ lines, x, align }) => text(lines, x, y + 29, 20, 600, muted, align));
    y += height;
    return top;
  }

  startPage();
  let top = billTable();
  let firstBillRowY = y;
  async function nextBillPage() {
    rounded(inset, top, contentWidth, y - top);
    await savePage();
    startPage();
    top = billTable();
    firstBillRowY = y;
  }
  for (const bill of result.bills) {
    const values = [
      entryTitle(bill.notes, bill.categoryName ?? labels.uncategorized),
      dates.format(new Date(bill.date)),
      bill.paidBy || labels.member,
      formatMoney({ amount_minor: bill.amountMinor, currency: bill.currency }),
    ];
    const cells = billColumns.map((column, index) => ({
      ...column,
      lines: wrap(values[index] ?? "", column.width - 30, 23, column.weight),
    }));
    let remaining = Math.max(...cells.map(({ lines }) => lines.length));
    if (y > firstBillRowY && y + 18 + remaining * lineHeight > pageHeight - inset) {
      await nextBillPage();
    }
    while (remaining > 0) {
      const linesOnPage = Math.min(
        remaining,
        Math.floor((pageHeight - inset - y - 18) / lineHeight),
      );
      divider();
      cells.forEach(({ lines, x, weight, align }) =>
        text(lines.splice(0, linesOnPage), x, y + 31, 23, weight, ink, align),
      );
      y += 18 + linesOnPage * lineHeight;
      remaining -= linesOnPage;
      if (remaining > 0) {
        await nextBillPage();
      }
    }
  }
  rounded(inset, top, contentWidth, y - top);
  y += 26;

  function avatar(id: string, name: string, x: number, rowTop: number) {
    const color = members.get(id)?.color;
    rounded(x, rowTop + 12, 39, 39, "#f1edeb");
    if (color && /^#[\da-f]{6}$/i.test(color)) {
      ctx.globalAlpha = 0.22;
      rounded(x, rowTop + 12, 39, 39, color);
      ctx.globalAlpha = 1;
    }
    text([payerInitials(name)], x + 19.5, rowTop + 38, 20, 750, ink, "center");
  }

  const plans = result.plans.filter((plan) => plan.suggestTransfer.length);
  let showTransferTitle = true;
  if (!plans.length) {
    if (y + 106 > pageHeight - inset) {
      await savePage();
      startPage();
    }
    text([labels.suggestedTransfers], inset, y + 27, 26, 750);
    const message = wrap(labels.noTransfers, contentWidth, 23);
    text(message, inset, y + 70, 23, 400, muted);
    y += 74 + message.length * lineHeight;
  }
  for (const { currency, suggestTransfer } of plans) {
    const total = labels.toSettle(
      formatMoney({
        amount_minor: suggestTransfer.reduce(
          (sum, transfer) => sum + roundDisplayMinor(transfer.amountMinor, currency),
          0,
        ),
        currency,
      }),
    );
    const rows = suggestTransfer.map((transfer) => {
      const amount = formatMoney({
        amount_minor: roundDisplayMinor(transfer.amountMinor, currency),
        currency,
      });
      font(23, 750);
      const nameWidth = (contentWidth - ctx.measureText(amount).width - 198) / 2;
      const from = wrap(transfer.fromName, nameWidth, 23, 600);
      const arrowX = inset + 66 + Math.max(0, ...from.map((line) => ctx.measureText(line).width));
      const to = wrap(transfer.toName, nameWidth, 23, 600);
      const height = Math.max(64, 20 + Math.max(from.length, to.length) * lineHeight);
      return { transfer, amount, from, to, arrowX, height };
    });
    function transferHeader() {
      if (showTransferTitle) {
        text([labels.suggestedTransfers], inset, y + 27, 26, 750);
        y += 42;
        showTransferTitle = false;
      }
      text([currency], inset, y + 25, 22, 750, muted);
      text([total], right, y + 25, 20, 400, muted, "right");
      y += 38;
      return y;
    }
    if (y + (showTransferTitle ? 80 : 38) + (rows[0]?.height ?? 0) > pageHeight - inset) {
      await savePage();
      startPage();
      showTransferTitle = true;
    }
    top = transferHeader();
    for (const row of rows) {
      if (y + row.height > pageHeight - inset) {
        rounded(inset, top, contentWidth, y - top);
        await savePage();
        startPage();
        showTransferTitle = true;
        top = transferHeader();
      }
      if (y > top) {
        divider();
      }
      avatar(row.transfer.fromMembershipId, row.transfer.fromName, inset + 16, y);
      text(row.from, inset + 67, y + 40, 23, 600);
      text(["→"], row.arrowX + 15, y + 40, 23, 400, muted);
      avatar(row.transfer.toMembershipId, row.transfer.toName, row.arrowX + 45, y);
      text(row.to, row.arrowX + 95, y + 40, 23, 600);
      text([row.amount], right - 16, y + 40, 23, 750, ink, "right");
      y += row.height;
    }
    rounded(inset, top, contentWidth, y - top);
    y += 13;
  }
  await savePage();
  return pages.map(
    (blob, index) =>
      new File([blob], `tracker-clearing-summary${pages.length > 1 ? `-${index + 1}` : ""}.png`, {
        type: "image/png",
      }),
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import { Prisma } from '@prisma/client';

export function toMoney(value: Prisma.Decimal | number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

export interface AggregatedProductQty {
  quantity: number;
  unitCost?: number;
}

export function aggregateItemsByProduct<
  T extends { productId: string; quantity: number; unitCost?: Prisma.Decimal | number | null },
>(items: readonly T[]): Map<string, AggregatedProductQty> {
  const map = new Map<string, AggregatedProductQty>();

  for (const item of items) {
    if (!item.productId) continue;
    const qty = Math.max(0, Math.floor(Number(item.quantity || 0)));
    const existing = map.get(item.productId);
    if (existing) {
      existing.quantity += qty;
      if (item.unitCost !== undefined && item.unitCost !== null) {
        existing.unitCost = toMoney(item.unitCost);
      }
    } else {
      map.set(item.productId, {
        quantity: qty,
        ...(item.unitCost !== undefined && item.unitCost !== null
          ? { unitCost: toMoney(item.unitCost) }
          : {}),
      });
    }
  }

  return map;
}

export async function generateUniqueVoucherNumber(
  tx: Prisma.TransactionClient,
  prefix = 'VCH-2026-',
): Promise<string> {
  const existing = await tx.financialTransaction.findMany({
    select: { voucherNumber: true },
  });

  let maxNum = 100;
  for (const row of existing) {
    const match = row.voucherNumber.match(/(\d+)$/);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }

  let candidate = maxNum + 1;
  while (true) {
    const code = `${prefix}${String(candidate).padStart(3, '0')}`;
    const conflict = await tx.financialTransaction.findUnique({
      where: { voucherNumber: code },
      select: { id: true },
    });
    if (!conflict) {
      return code;
    }
    candidate++;
  }
}

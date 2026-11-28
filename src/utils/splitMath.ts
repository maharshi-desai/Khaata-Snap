import type { Bill, MemberShareBreakdown } from '../types/receipt';
export type { Bill, SettlementTransfer } from '../types/receipt';

/** Allocates integer paise by nonnegative weights using Hamilton's method. */
export function distributePaise(totalPaise: number, weights: number[]): number[] {
  if (!Number.isSafeInteger(totalPaise)) {
    throw new RangeError('totalPaise must be a safe integer');
  }
  if (weights.length === 0) {
    if (totalPaise === 0) return [];
    throw new RangeError('Cannot distribute paise without recipients');
  }
  if (weights.some((weight) => !Number.isFinite(weight) || weight < 0)) {
    throw new RangeError('weights must be finite, nonnegative numbers');
  }

  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  if (!Number.isFinite(weightTotal)) throw new RangeError('weight total is too large');
  const effectiveWeights = weightTotal === 0 ? weights.map(() => 1) : weights;
  const denominator = weightTotal === 0 ? weights.length : weightTotal;
  const sign = Math.sign(totalPaise);
  const magnitude = Math.abs(totalPaise);
  const ratios = effectiveWeights.map((weight) => weight / denominator);
  const quotas = ratios.map((ratio) => magnitude * ratio);
  const shares = quotas.map(Math.floor);
  const remainder = magnitude - shares.reduce((sum, share) => sum + share, 0);
  const order = quotas
    .map((quota, index) => ({ index, fraction: quota - shares[index] }))
    .sort((left, right) => right.fraction - left.fraction || left.index - right.index);

  for (let index = 0; index < Math.max(0, remainder); index += 1) {
    shares[order[index % order.length].index] += 1;
  }
  const correction = magnitude - shares.reduce((sum, share) => sum + share, 0);
  if (correction !== 0) {
    const largestShareIndex = shares.reduce(
      (largest, share, index) => share > shares[largest] ? index : largest,
      0,
    );
    const targetIndex = correction > 0 ? order[0].index : largestShareIndex;
    shares[targetIndex] += correction;
  }
  return shares.map((share) => share * sign);
}

/** Returns the bill's item and charge total minus its recorded grand total. */
export function getReconciliationDeltaPaise(bill: Bill): number {
  const itemTotal = bill.items.reduce((sum, item) => sum + item.totalPricePaise, 0);
  return itemTotal + bill.charges.taxPaise + bill.charges.deliveryOrPackagingPaise
    - bill.charges.discountPaise - bill.grandTotalPaise;
}

/** Calculates item shares, proportional charges, and totals for the requested members. */
export function calculateBillSplit(bill: Bill, memberIds: string[]): MemberShareBreakdown[] {
  const ids = [...new Set(memberIds)];
  if (ids.length === 0) return [];
  const idIndex = new Map(ids.map((id, index) => [id, index]));
  const itemsSubtotal = ids.map(() => 0);

  for (const item of bill.items) {
    const assigned = [...new Set(item.assignedMemberIds)].filter((id) => idIndex.has(id));
    const recipients = assigned.length > 0 ? assigned : ids;
    const shares = distributePaise(item.totalPricePaise, recipients.map(() => 1));
    recipients.forEach((id, index) => { itemsSubtotal[idIndex.get(id)!] += shares[index]; });
  }

  const allocate = (amount: number) => distributePaise(amount, itemsSubtotal);
  const tax = allocate(bill.charges.taxPaise);
  const fees = allocate(bill.charges.deliveryOrPackagingPaise);
  const discounts = allocate(bill.charges.discountPaise);
  const breakdowns = ids.map((memberId, index): MemberShareBreakdown => ({
    memberId,
    itemsSubtotalPaise: itemsSubtotal[index],
    taxSharePaise: tax[index],
    feeSharePaise: fees[index],
    discountSharePaise: discounts[index],
    finalTotalPaise: itemsSubtotal[index] + tax[index] + fees[index] - discounts[index],
  }));

  const residual = bill.grandTotalPaise - breakdowns.reduce((sum, share) => sum + share.finalTotalPaise, 0);
  // The payer absorbs any OCR/recorded-total mismatch; fall back to the first member.
  const payerIndex = Math.max(0, ids.indexOf(bill.paidByMemberId));
  breakdowns[payerIndex].finalTotalPaise += residual;
  return breakdowns;
}

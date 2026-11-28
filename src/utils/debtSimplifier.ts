import { calculateBillSplit, type Bill, type SettlementTransfer } from './splitMath.ts';

/** Calculates each member's net position across all bills, in integer paise. */
export function calculateGroupNetBalances(
  bills: Bill[],
  memberIds: string[],
): Record<string, number> {
  const ids = [...new Set(memberIds)];
  const balances = Object.fromEntries(ids.map((id) => [id, 0])) as Record<string, number>;

  for (const bill of bills) {
    if (bill.settlementTransfer) {
      const { fromMemberId, toMemberId, amountPaise } = bill.settlementTransfer;
      balances[fromMemberId] = (balances[fromMemberId] ?? 0) + amountPaise;
      balances[toMemberId] = (balances[toMemberId] ?? 0) - amountPaise;
      continue;
    }
    balances[bill.paidByMemberId] = (balances[bill.paidByMemberId] ?? 0) + bill.grandTotalPaise;
    for (const share of calculateBillSplit(bill, ids)) {
      balances[share.memberId] = (balances[share.memberId] ?? 0) - share.finalTotalPaise;
    }
  }
  return balances;
}

/** Finds a minimum transfer set, exploring largest-first pairings deterministically. */
export function simplifyGroupDebts(
  netBalances: Record<string, number>,
): SettlementTransfer[] {
  const entries = Object.entries(netBalances).sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
  if (entries.some(([, balance]) => !Number.isSafeInteger(balance))) {
    throw new RangeError('Net balances must be integer paise amounts');
  }
  if (entries.reduce((sum, [, balance]) => sum + balance, 0) !== 0) {
    throw new RangeError('Net balances must sum to zero');
  }

  const memo = new Map<string, SettlementTransfer[]>();

  function solve(balances: number[]): SettlementTransfer[] {
    const key = balances.join(',');
    const cached = memo.get(key);
    if (cached) return cached;
    if (balances.every((balance) => balance === 0)) return [];
    const compareLargest = (left: number, right: number) =>
      Math.abs(balances[right]) - Math.abs(balances[left])
      || (entries[left][0] < entries[right][0] ? -1 : entries[left][0] > entries[right][0] ? 1 : 0);

    const debtors = balances.map((balance, index) => balance < 0 ? index : -1)
      .filter((index) => index >= 0).sort(compareLargest);
    const creditors = balances.map((balance, index) => balance > 0 ? index : -1)
      .filter((index) => index >= 0).sort(compareLargest);
    let best: SettlementTransfer[] | undefined;

    for (const debtorIndex of debtors) {
      for (const creditorIndex of creditors) {
        const amountPaise = Math.min(-balances[debtorIndex], balances[creditorIndex]);
        const next = [...balances];
        next[debtorIndex] += amountPaise;
        next[creditorIndex] -= amountPaise;
        const candidate = [
          {
            fromMemberId: entries[debtorIndex][0],
            toMemberId: entries[creditorIndex][0],
            amountPaise,
          },
          ...solve(next),
        ];
        if (!best || candidate.length < best.length) best = candidate;
      }
    }

    const result = best ?? [];
    memo.set(key, result);
    return result;
  }

  return solve(entries.map(([, balance]) => balance));
}

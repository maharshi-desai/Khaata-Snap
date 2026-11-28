import { calculateBillSplit, type Bill, type SettlementTransfer } from './splitMath';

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

/** Greedily settles the largest debt against the largest credit until balanced. */
export function simplifyGroupDebts(
  netBalances: Record<string, number>,
): SettlementTransfer[] {
  const entries = Object.entries(netBalances);
  if (entries.some(([, balance]) => !Number.isSafeInteger(balance))) {
    throw new RangeError('Net balances must be integer paise amounts');
  }
  if (entries.reduce((sum, [, balance]) => sum + balance, 0) !== 0) {
    throw new RangeError('Net balances must sum to zero');
  }

  const compare = (left: { id: string; amount: number }, right: { id: string; amount: number }) =>
    right.amount - left.amount || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
  const debtors = entries.filter(([, balance]) => balance < 0)
    .map(([id, balance]) => ({ id, amount: -balance }));
  const creditors = entries.filter(([, balance]) => balance > 0)
    .map(([id, amount]) => ({ id, amount }));
  const transfers: SettlementTransfer[] = [];

  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort(compare);
    creditors.sort(compare);
    const debtor = debtors[0];
    const creditor = creditors[0];
    const amountPaise = Math.min(debtor.amount, creditor.amount);
    transfers.push({ fromMemberId: debtor.id, toMemberId: creditor.id, amountPaise });
    debtor.amount -= amountPaise;
    creditor.amount -= amountPaise;
    if (debtor.amount === 0) debtors.shift();
    if (creditor.amount === 0) creditors.shift();
  }
  return transfers;
}

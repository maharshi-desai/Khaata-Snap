import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Bill } from '../../types/receipt';

const splitMath: typeof import('../splitMath') = await import(
  new URL('../splitMath.ts', import.meta.url).href
);
const { calculateBillSplit, distributePaise, getReconciliationDeltaPaise } = splitMath;
const debtMath: typeof import('../debtSimplifier') = await import(
  new URL('../debtSimplifier.ts', import.meta.url).href
);

function makeBill(overrides: Partial<Bill> = {}): Bill {
  return {
    id: 'bill-1',
    groupId: 'group-1',
    title: 'Dinner',
    paidByMemberId: 'member-a',
    items: [
      { id: 'main', name: 'Main', quantity: 1, unitPricePaise: 30000, totalPricePaise: 30000, assignedMemberIds: ['member-a'] },
      { id: 'drink', name: 'Drink', quantity: 1, unitPricePaise: 10000, totalPricePaise: 10000, assignedMemberIds: ['member-b'] },
    ],
    charges: { taxPaise: 4000, deliveryOrPackagingPaise: 2000, discountPaise: 4000 },
    grandTotalPaise: 42000,
    createdAt: '2026-11-28T00:00:00.000Z',
    ...overrides,
  };
}

test('distributes an unequal remainder deterministically in paise', () => {
  const shares = distributePaise(10000, [1, 1, 1]);
  assert.deepEqual(shares, [3334, 3333, 3333]);
  assert.equal(shares.reduce((sum, share) => sum + share, 0), 10000);
});

test('splits tax, delivery fee, and discount proportionally by item subtotal', () => {
  const split = calculateBillSplit(makeBill(), ['member-a', 'member-b']);
  assert.deepEqual(split.map(({ taxSharePaise }) => taxSharePaise), [3000, 1000]);
  assert.deepEqual(split.map(({ feeSharePaise }) => feeSharePaise), [1500, 500]);
  assert.deepEqual(split.map(({ discountSharePaise }) => discountSharePaise), [3000, 1000]);
  assert.deepEqual(split.map(({ finalTotalPaise }) => finalTotalPaise), [31500, 10500]);
  assert.equal(split.reduce((sum, share) => sum + share.finalTotalPaise, 0), 42000);
});

test('combines a three-way shared dish with individually assigned drinks', () => {
  const bill = makeBill({
    items: [
      { id: 'pizza', name: 'Shared pizza', quantity: 1, unitPricePaise: 25000, totalPricePaise: 25000, assignedMemberIds: ['member-a', 'member-b', 'member-c'] },
      { id: 'drink-a', name: 'Drink A', quantity: 1, unitPricePaise: 500, totalPricePaise: 500, assignedMemberIds: ['member-a'] },
      { id: 'drink-b', name: 'Drink B', quantity: 1, unitPricePaise: 700, totalPricePaise: 700, assignedMemberIds: ['member-b'] },
      { id: 'drink-c', name: 'Drink C', quantity: 1, unitPricePaise: 800, totalPricePaise: 800, assignedMemberIds: ['member-c'] },
    ],
    charges: { taxPaise: 2700, deliveryOrPackagingPaise: 901, discountPaise: 101 },
    grandTotalPaise: 29500,
  });
  const split = calculateBillSplit(bill, ['member-a', 'member-b', 'member-c']);

  assert.deepEqual(split.map(({ itemsSubtotalPaise }) => itemsSubtotalPaise), [8834, 9033, 9133]);
  assert.equal(split.reduce((sum, share) => sum + share.finalTotalPaise, 0), bill.grandTotalPaise);
});

test('reconciles a recorded grand-total residual against the payer share', () => {
  const split = calculateBillSplit(makeBill({ grandTotalPaise: 42003 }), ['member-a', 'member-b']);
  assert.deepEqual(split.map(({ finalTotalPaise }) => finalTotalPaise), [31503, 10500]);
  assert.equal(split.reduce((sum, share) => sum + share.finalTotalPaise, 0), 42003);
});

test('reports balanced, positive, and negative OCR reconciliation deltas', () => {
  const bill = makeBill();
  assert.equal(getReconciliationDeltaPaise(bill), 0);
  assert.equal(getReconciliationDeltaPaise({
    ...bill,
    items: [{ ...bill.items[0], totalPricePaise: bill.items[0].totalPricePaise + 7 }, bill.items[1]],
  }), 7);
  assert.equal(getReconciliationDeltaPaise({
    ...bill,
    items: [{ ...bill.items[0], totalPricePaise: bill.items[0].totalPricePaise - 4 }, bill.items[1]],
  }), -4);
});

test('finds the minimum number of transfers when largest-first greedy is suboptimal', () => {
  const balances = { a: -500, b: -400, c: 400, d: 300, e: 200 };
  const transfers = debtMath.simplifyGroupDebts(balances);
  const settled = { ...balances };

  for (const transfer of transfers) {
    settled[transfer.fromMemberId as keyof typeof settled] += transfer.amountPaise;
    settled[transfer.toMemberId as keyof typeof settled] -= transfer.amountPaise;
  }
  assert.equal(transfers.length, 3);
  assert.deepEqual(Object.values(settled), [0, 0, 0, 0, 0]);
});

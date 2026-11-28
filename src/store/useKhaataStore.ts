import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Bill, Group, Member, SettlementTransfer } from '../types/receipt';

const STORAGE_KEY = 'khaatasnap_state_v1';

interface PersistedKhaataData {
  members: Member[];
  groups: Group[];
  bills: Bill[];
}

interface KhaataActions {
  flushPersistence(): Promise<void>;
  addGroup(group: Group): Promise<void>;
  addBillToGroup(bill: Bill): Promise<void>;
  recordSettlement(groupId: string, transfer: SettlementTransfer): Promise<void>;
  resetDemoData(): Promise<void>;
}

export interface KhaataStoreState extends PersistedKhaataData, KhaataActions {
  /** True after local data has been loaded or first-launch data has been seeded. */
  isHydrated: boolean;
}

const DEMO_MEMBER_IDS = {
  maharshi: 'member-maharshi',
  aarav: 'member-aarav',
  riya: 'member-riya',
  kabir: 'member-kabir',
};

function createDemoData(): PersistedKhaataData {
  const { maharshi, aarav, riya, kabir } = DEMO_MEMBER_IDS;
  return {
    members: [
      { id: maharshi, name: 'Maharshi', upiId: 'maharshi@okaxis', avatarColor: '#2563EB' },
      { id: aarav, name: 'Aarav', upiId: 'aarav@oksbi', avatarColor: '#16A34A' },
      { id: riya, name: 'Riya', upiId: 'riya@okicici', avatarColor: '#DB2777' },
      { id: kabir, name: 'Kabir', upiId: 'kabir@okhdfcbank', avatarColor: '#D97706' },
    ],
    groups: [
      {
        id: 'group-hostel-304',
        name: 'Hostel Flat 304',
        memberIds: [maharshi, aarav, riya],
        createdAt: '2026-08-01T10:00:00.000Z',
      },
      {
        id: 'group-lonavala',
        name: 'Weekend Lonavala Trip',
        memberIds: [maharshi, aarav, riya, kabir],
        createdAt: '2026-09-12T08:30:00.000Z',
      },
    ],
    bills: [
      {
        id: 'bill-swiggy-hostel-dinner',
        groupId: 'group-hostel-304',
        title: 'Swiggy · Hostel dinner',
        paidByMemberId: maharshi,
        items: [
          { id: 'hostel-biryani', name: 'Paneer biryani', quantity: 2, unitPricePaise: 22000, totalPricePaise: 44000, assignedMemberIds: [maharshi, aarav] },
          { id: 'hostel-dosa', name: 'Masala dosa', quantity: 1, unitPricePaise: 12000, totalPricePaise: 12000, assignedMemberIds: [riya] },
          { id: 'hostel-lassi', name: 'Mango lassi', quantity: 2, unitPricePaise: 7000, totalPricePaise: 14000, assignedMemberIds: [maharshi, aarav] },
        ],
        charges: { taxPaise: 3900, deliveryOrPackagingPaise: 2000, discountPaise: 5000 },
        grandTotalPaise: 70900,
        createdAt: '2026-11-20T19:15:00.000Z',
      },
      {
        id: 'bill-lonavala-dinner',
        groupId: 'group-lonavala',
        title: 'Mapro Garden · Trip dinner',
        paidByMemberId: aarav,
        items: [
          { id: 'lonavala-pizza', name: 'Farmhouse pizza', quantity: 1, unitPricePaise: 69900, totalPricePaise: 69900, assignedMemberIds: [maharshi, aarav] },
          { id: 'lonavala-fries', name: 'Peri-peri fries', quantity: 1, unitPricePaise: 19900, totalPricePaise: 19900, assignedMemberIds: [riya, kabir] },
          { id: 'lonavala-coffee', name: 'Cold coffee', quantity: 1, unitPricePaise: 18000, totalPricePaise: 18000, assignedMemberIds: [maharshi] },
          { id: 'lonavala-pasta', name: 'White sauce pasta', quantity: 1, unitPricePaise: 45000, totalPricePaise: 45000, assignedMemberIds: [aarav, riya, kabir] },
        ],
        charges: { taxPaise: 9140, deliveryOrPackagingPaise: 2500, discountPaise: 10000 },
        grandTotalPaise: 154440,
        createdAt: '2026-11-22T20:40:00.000Z',
      },
    ],
  };
}

function isPersistedData(value: unknown): value is PersistedKhaataData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Record<string, unknown>;
  return Array.isArray(data.members) && Array.isArray(data.groups) && Array.isArray(data.bills);
}

const listeners = new Set<() => void>();
let state: KhaataStoreState;
let hydrationPromise: Promise<void> = Promise.resolve();
let writeQueue: Promise<void> = Promise.resolve();

function publish(data: Partial<KhaataStoreState>): void {
  state = { ...state, ...data };
  listeners.forEach((listener) => listener());
}

function persistedData(): PersistedKhaataData {
  return { members: state.members, groups: state.groups, bills: state.bills };
}

function persist(data: PersistedKhaataData): Promise<void> {
  const serialized = JSON.stringify(data);
  writeQueue = writeQueue.catch(() => undefined)
    .then(() => AsyncStorage.setItem(STORAGE_KEY, serialized));
  return writeQueue;
}

function updateData(update: (current: PersistedKhaataData) => PersistedKhaataData): Promise<void> {
  return hydrationPromise.then(async () => {
    const next = update(persistedData());
    publish({ ...next, isHydrated: true });
    await persist(next);
  });
}

function createSettlementId(): string {
  return `settlement-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const actions: KhaataActions = {
  flushPersistence() {
    return hydrationPromise.then(() => persist(persistedData()));
  },
  addGroup(group) {
    return updateData((current) => {
      if (current.groups.some((entry) => entry.id === group.id)) throw new Error('Group ID already exists');
      return { ...current, groups: [...current.groups, group] };
    });
  },
  addBillToGroup(bill) {
    return updateData((current) => {
      if (!current.groups.some((group) => group.id === bill.groupId)) throw new Error('Bill group does not exist');
      if (current.bills.some((entry) => entry.id === bill.id)) throw new Error('Bill ID already exists');
      return { ...current, bills: [...current.bills, bill] };
    });
  },
  recordSettlement(groupId, transfer) {
    return updateData((current) => {
      const group = current.groups.find((entry) => entry.id === groupId);
      if (!group) throw new Error('Settlement group does not exist');
      if (transfer.fromMemberId === transfer.toMemberId || !group.memberIds.includes(transfer.fromMemberId)
        || !group.memberIds.includes(transfer.toMemberId)) throw new Error('Settlement members must be distinct group members');
      if (!Number.isSafeInteger(transfer.amountPaise) || transfer.amountPaise <= 0) {
        throw new RangeError('Settlement amount must be positive integer paise');
      }

      const bill: Bill = {
        id: createSettlementId(),
        groupId,
        title: 'Member settlement',
        paidByMemberId: transfer.fromMemberId,
        items: [],
        charges: { taxPaise: 0, deliveryOrPackagingPaise: 0, discountPaise: 0 },
        grandTotalPaise: transfer.amountPaise,
        settlementTransfer: { ...transfer },
        createdAt: new Date().toISOString(),
      };
      return { ...current, bills: [...current.bills, bill] };
    });
  },
  resetDemoData() {
    return updateData(() => createDemoData());
  },
};

state = { members: [], groups: [], bills: [], isHydrated: false, ...actions };

async function hydrate(): Promise<void> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (stored === null) {
      const demo = createDemoData();
      publish({ ...demo, isHydrated: true });
      await persist(demo).catch(() => undefined);
      return;
    }
    const parsed: unknown = JSON.parse(stored);
    publish(isPersistedData(parsed)
      ? { ...parsed, isHydrated: true }
      : { members: [], groups: [], bills: [], isHydrated: true });
  } catch {
    publish({ members: [], groups: [], bills: [], isHydrated: true });
  }
}

hydrationPromise = hydrate();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): KhaataStoreState {
  return state;
}

/** Subscribes React components to the offline-first KhaataSnap state store. */
export function useKhaataStore(): KhaataStoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

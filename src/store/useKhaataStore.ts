import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Bill, Group, Member, SettlementTransfer } from '../types/receipt';

const STORAGE_KEY = 'khaatasnap_state_v2';

interface PersistedKhaataData {
  currentUser: Member | null;
  members: Member[];
  groups: Group[];
  bills: Bill[];
}

export interface NewGroupFriend {
  name: string;
  upiId?: string;
}

interface KhaataActions {
  flushPersistence(): Promise<void>;
  setCurrentUser(name: string, upiId?: string): Promise<Member>;
  createGroup(name: string, friends: NewGroupFriend[]): Promise<Group>;
  addGroup(group: Group): Promise<void>;
  addBillToGroup(bill: Bill): Promise<void>;
  recordSettlement(groupId: string, transfer: SettlementTransfer): Promise<void>;
  loadDemoData(): Promise<void>;
}

export interface KhaataStoreState extends PersistedKhaataData, KhaataActions {
  /** True after local data has loaded or the empty first-launch state was saved. */
  isHydrated: boolean;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function cleanData(data: PersistedKhaataData): PersistedKhaataData {
  return {
    currentUser: data.currentUser,
    members: data.members,
    groups: data.groups,
    bills: data.bills,
  };
}

function createDemoData(currentUser: Member): PersistedKhaataData {
  const aarav = { id: 'member-aarav', name: 'Aarav', upiId: 'aarav@oksbi', avatarColor: '#16A34A' };
  const riya = { id: 'member-riya', name: 'Riya', upiId: 'riya@okicici', avatarColor: '#DB2777' };
  const kabir = { id: 'member-kabir', name: 'Kabir', upiId: 'kabir@okhdfcbank', avatarColor: '#D97706' };
  const m1 = { ...currentUser, id: 'm1', avatarColor: '#2563EB' };
  return {
    currentUser: m1,
    members: [m1, aarav, riya, kabir],
    groups: [
      { id: 'group-hostel-304', name: 'Hostel Flat 304', memberIds: ['m1', aarav.id, riya.id], createdAt: '2026-08-01T10:00:00.000Z' },
      { id: 'group-lonavala', name: 'Weekend Lonavala Trip', memberIds: ['m1', aarav.id, riya.id, kabir.id], createdAt: '2026-09-12T08:30:00.000Z' },
    ],
    bills: [
      {
        id: 'bill-swiggy-hostel-dinner', groupId: 'group-hostel-304', title: 'Swiggy · Hostel dinner', paidByMemberId: 'm1',
        items: [
          { id: 'hostel-biryani', name: 'Paneer biryani', quantity: 2, unitPricePaise: 22000, totalPricePaise: 44000, assignedMemberIds: ['m1', aarav.id] },
          { id: 'hostel-dosa', name: 'Masala dosa', quantity: 1, unitPricePaise: 12000, totalPricePaise: 12000, assignedMemberIds: [riya.id] },
          { id: 'hostel-lassi', name: 'Mango lassi', quantity: 2, unitPricePaise: 7000, totalPricePaise: 14000, assignedMemberIds: ['m1', aarav.id] },
        ],
        charges: { taxPaise: 3900, deliveryOrPackagingPaise: 2000, discountPaise: 5000 }, grandTotalPaise: 70900, createdAt: '2026-11-20T19:15:00.000Z',
      },
      {
        id: 'bill-lonavala-dinner', groupId: 'group-lonavala', title: 'Mapro Garden · Trip dinner', paidByMemberId: aarav.id,
        items: [
          { id: 'lonavala-pizza', name: 'Farmhouse pizza', quantity: 1, unitPricePaise: 69900, totalPricePaise: 69900, assignedMemberIds: ['m1', aarav.id] },
          { id: 'lonavala-fries', name: 'Peri-peri fries', quantity: 1, unitPricePaise: 19900, totalPricePaise: 19900, assignedMemberIds: [riya.id, kabir.id] },
          { id: 'lonavala-coffee', name: 'Cold coffee', quantity: 1, unitPricePaise: 18000, totalPricePaise: 18000, assignedMemberIds: ['m1'] },
          { id: 'lonavala-pasta', name: 'White sauce pasta', quantity: 1, unitPricePaise: 45000, totalPricePaise: 45000, assignedMemberIds: [aarav.id, riya.id, kabir.id] },
        ],
        charges: { taxPaise: 9140, deliveryOrPackagingPaise: 2500, discountPaise: 10000 }, grandTotalPaise: 154440, createdAt: '2026-11-22T20:40:00.000Z',
      },
    ],
  };
}

function isPersistedData(value: unknown): value is PersistedKhaataData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Record<string, unknown>;
  return (data.currentUser === null || (typeof data.currentUser === 'object' && data.currentUser !== null))
    && Array.isArray(data.members) && Array.isArray(data.groups) && Array.isArray(data.bills);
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
  return cleanData(state);
}

function persist(data: PersistedKhaataData): Promise<void> {
  const serialized = JSON.stringify(data);
  writeQueue = writeQueue.catch(() => undefined).then(() => AsyncStorage.setItem(STORAGE_KEY, serialized));
  return writeQueue;
}

function updateData(update: (current: PersistedKhaataData) => PersistedKhaataData): Promise<void> {
  return hydrationPromise.then(async () => {
    const next = update(persistedData());
    publish({ ...next, isHydrated: true });
    await persist(next);
  });
}

const actions: KhaataActions = {
  flushPersistence() {
    return hydrationPromise.then(() => persist(persistedData()));
  },
  async setCurrentUser(name, upiId) {
    const trimmedName = name.trim();
    if (!trimmedName) throw new Error('Please enter your name.');
    const member: Member = {
      id: 'm1', name: trimmedName, ...(upiId?.trim() ? { upiId: upiId.trim() } : {}), avatarColor: '#2563EB',
    };
    await updateData((current) => ({
      ...current,
      currentUser: member,
      members: [member, ...current.members.filter((entry) => entry.id !== 'm1')],
    }));
    return member;
  },
  async createGroup(name, friends) {
    const groupName = name.trim();
    const cleanFriends = friends.map((friend) => ({ name: friend.name.trim(), upiId: friend.upiId?.trim() })).filter((friend) => friend.name);
    if (!groupName || cleanFriends.length < 1) throw new Error('Enter a group name and at least one friend.');
    let created: Group | undefined;
    await updateData((current) => {
      if (!current.currentUser) throw new Error('Complete your profile before creating a group.');
      const added = cleanFriends.map((friend, index): Member => ({
        id: makeId('member'), name: friend.name, ...(friend.upiId ? { upiId: friend.upiId } : {}),
        avatarColor: ['#16A34A', '#DB2777', '#D97706', '#7C3AED'][index % 4],
      }));
      created = { id: makeId('group'), name: groupName, memberIds: [current.currentUser.id, ...added.map((member) => member.id)], createdAt: new Date().toISOString() };
      return { ...current, members: [...current.members, ...added], groups: [...current.groups, created] };
    });
    if (!created) throw new Error('The group could not be created.');
    return created;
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
      if (!Number.isSafeInteger(transfer.amountPaise) || transfer.amountPaise <= 0) throw new RangeError('Settlement amount must be positive integer paise');
      const bill: Bill = {
        id: makeId('settlement'), groupId, title: 'Member settlement', paidByMemberId: transfer.fromMemberId, items: [],
        charges: { taxPaise: 0, deliveryOrPackagingPaise: 0, discountPaise: 0 }, grandTotalPaise: transfer.amountPaise,
        settlementTransfer: { ...transfer }, createdAt: new Date().toISOString(),
      };
      return { ...current, bills: [...current.bills, bill] };
    });
  },
  loadDemoData() {
    return updateData((current) => {
      if (!current.currentUser) throw new Error('Complete your profile before loading demo data.');
      return createDemoData(current.currentUser);
    });
  },
};

const emptyData: PersistedKhaataData = { currentUser: null, members: [], groups: [], bills: [] };
state = { ...emptyData, isHydrated: false, ...actions };

async function hydrate(): Promise<void> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (stored === null) {
      publish({ ...emptyData, isHydrated: true });
      await persist(emptyData).catch(() => undefined);
      return;
    }
    const parsed: unknown = JSON.parse(stored);
    publish(isPersistedData(parsed) ? { ...parsed, isHydrated: true } : { ...emptyData, isHydrated: true });
  } catch {
    publish({ ...emptyData, isHydrated: true });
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

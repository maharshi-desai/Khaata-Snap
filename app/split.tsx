import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MemberChipBar } from '../src/components/MemberChipBar';
import { useKhaataStore } from '../src/store/useKhaataStore';
import type { Bill, Group, Member, ReceiptItem } from '../src/types/receipt';
import { calculateBillSplit } from '../src/utils/splitMath';

const FALLBACK_GROUP_ID = 'group-hostel-304';
const SAMPLE_BILL: Bill = {
  id: 'split-sample-bill', groupId: FALLBACK_GROUP_ID, title: 'Swiggy · Dinner order',
  paidByMemberId: 'member-maharshi',
  items: [
    { id: 'split-biryani', name: 'Paneer Biryani', quantity: 1, unitPricePaise: 24000, totalPricePaise: 24000, assignedMemberIds: [] },
    { id: 'split-dosa', name: 'Masala Dosa', quantity: 1, unitPricePaise: 12000, totalPricePaise: 12000, assignedMemberIds: [] },
    { id: 'split-lassi', name: 'Mango Lassi', quantity: 2, unitPricePaise: 6000, totalPricePaise: 12000, assignedMemberIds: [] },
  ],
  charges: { taxPaise: 2400, deliveryOrPackagingPaise: 2500, discountPaise: 5000 },
  grandTotalPaise: 47900, createdAt: new Date().toISOString(),
};

const formatRupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

function parseBillDraft(value?: string): Bill {
  if (!value) return SAMPLE_BILL;
  try {
    const parsed = JSON.parse(value) as Partial<Bill>;
    const charges = parsed.charges;
    const validItems = Array.isArray(parsed.items) && parsed.items.every((item) => (
      typeof item.id === 'string' && typeof item.name === 'string' && Number.isFinite(item.quantity)
      && Number.isSafeInteger(item.unitPricePaise) && Number.isSafeInteger(item.totalPricePaise)
      && Array.isArray(item.assignedMemberIds)
    ));
    if (typeof parsed.id === 'string' && typeof parsed.groupId === 'string' && typeof parsed.title === 'string'
      && typeof parsed.paidByMemberId === 'string' && validItems && charges
      && Number.isSafeInteger(charges.taxPaise) && Number.isSafeInteger(charges.deliveryOrPackagingPaise)
      && Number.isSafeInteger(charges.discountPaise) && Number.isSafeInteger(parsed.grandTotalPaise)) {
      return parsed as Bill;
    }
  } catch {
    // Malformed route JSON falls back to the local sample bill below.
  }
  return SAMPLE_BILL;
}

function getInitialPayerId(group: Group | undefined, members: Member[], preferredId: string): string {
  if (group?.memberIds.includes(preferredId)) return preferredId;
  const maharshi = members.find((member) => member.name.toLowerCase() === 'maharshi' && group?.memberIds.includes(member.id));
  return maharshi?.id ?? group?.memberIds[0] ?? members[0]?.id ?? preferredId;
}

export default function SplitScreen() {
  const { groupId: routeGroupId, billDraft } = useLocalSearchParams<{ groupId?: string; billDraft?: string }>();
  const store = useKhaataStore();
  const insets = useSafeAreaInsets();
  const parsedBill = useMemo(() => parseBillDraft(typeof billDraft === 'string' ? billDraft : undefined), [billDraft]);
  const requestedGroupId = typeof routeGroupId === 'string' ? routeGroupId : parsedBill.groupId || FALLBACK_GROUP_ID;
  const group = store.groups.find((entry) => entry.id === requestedGroupId);
  const members = group ? group.memberIds.flatMap((id) => {
    const member = store.members.find((entry) => entry.id === id);
    return member ? [member] : [];
  }) : [];
  const resolvedGroup = group ?? store.groups.find((entry) => entry.id === parsedBill.groupId)
    ?? store.groups.find((entry) => entry.id === FALLBACK_GROUP_ID);
  const groupMembers = resolvedGroup ? resolvedGroup.memberIds.flatMap((id) => {
    const member = store.members.find((entry) => entry.id === id);
    return member ? [member] : [];
  }) : [];
  const [draft, setDraft] = useState<Bill>(() => ({ ...parsedBill, groupId: requestedGroupId }));
  const [payerId, setPayerId] = useState(() => getInitialPayerId(resolvedGroup, groupMembers, parsedBill.paidByMemberId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const currentGroupId = resolvedGroup?.id ?? requestedGroupId;
  const activeMembers = groupMembers.length ? groupMembers : members;
  const memberIds = activeMembers.map((member) => member.id);
  const defaultPayerId = getInitialPayerId(resolvedGroup, activeMembers, 'member-maharshi');
  const selectedPayerId = activeMembers.some((member) => member.id === payerId) ? payerId : defaultPayerId;
  const billForSplit = { ...draft, groupId: currentGroupId, paidByMemberId: selectedPayerId };
  const shares = useMemo(() => calculateBillSplit(billForSplit, memberIds), [billForSplit, memberIds]);
  const sharesByMemberId = new Map(shares.map((share) => [share.memberId, share]));

  const toggleItemMember = (itemId: string, memberId: string) => {
    setDraft((current) => ({
      ...current,
      items: current.items.map((item) => {
        if (item.id !== itemId) return item;
        const selected = item.assignedMemberIds.length
          ? item.assignedMemberIds.filter((id) => memberIds.includes(id))
          : memberIds;
        const next = selected.includes(memberId)
          ? selected.filter((id) => id !== memberId)
          : [...selected, memberId];
        if (next.length === 0) return item;
        return { ...item, assignedMemberIds: next };
      }),
    }));
  };

  const saveBill = async () => {
    if (!resolvedGroup || saving) return;
    setSaving(true);
    setError('');
    const finalizedBill: Bill = {
      ...billForSplit,
      id: `bill-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    try {
      await store.addBillToGroup(finalizedBill);
      router.replace({ pathname: '/group/[id]', params: { id: resolvedGroup.id } });
    } catch {
      setError('Could not save this bill. Please try again.');
      setSaving(false);
    }
  };

  const listHeader = (
    <View>
      <View style={styles.headingRow}>
        <View style={styles.headingCopy}>
          <Text style={styles.eyebrow}>SPLIT RECEIPT</Text>
          <Text style={styles.title}>Who had what?</Text>
          <Text style={styles.subtitle}>Tap names to claim each item. Shared items can have multiple members.</Text>
        </View>
        <Text style={styles.billTotal}>{formatRupees(draft.grandTotalPaise)}</Text>
      </View>
      <View style={styles.payerCard}>
        <Text style={styles.sectionTitle}>Paid By</Text>
        <Text style={styles.helper}>Who paid the restaurant or app?</Text>
        <MemberChipBar
          accessibilityLabel="Choose who paid"
          members={activeMembers}
          onToggle={setPayerId}
          selectedMemberIds={[selectedPayerId]}
        />
      </View>
      <Text style={styles.itemsHeading}>Tap to claim items</Text>
    </View>
  );

  const footer = (
    <View style={styles.bottomCard}>
      <View style={styles.summaryHeading}>
        <View style={styles.summaryTitleWrap}>
          <Text style={styles.summaryTitle}>Live split</Text>
          <Text style={styles.summaryCaption}>Includes proportional tax, fees and discount</Text>
        </View>
        <Text style={styles.summaryTotal}>{formatRupees(draft.grandTotalPaise)}</Text>
      </View>
      <View style={styles.shareRows}>
        {activeMembers.map((member) => (
          <View key={member.id} style={styles.shareRow}>
            <View style={styles.shareNameWrap}>
              <View style={[styles.memberDot, { backgroundColor: member.avatarColor }]} />
              <Text numberOfLines={1} style={styles.shareName}>{member.name}</Text>
            </View>
            <Text style={styles.shareAmount}>{formatRupees(sharesByMemberId.get(member.id)?.finalTotalPaise ?? 0)}</Text>
          </View>
        ))}
      </View>
    </View>
  );

  const renderItem = ({ item }: { item: ReceiptItem }) => {
    const selectedMemberIds = item.assignedMemberIds.length
      ? item.assignedMemberIds.filter((id) => memberIds.includes(id))
      : memberIds;
    return (
      <View style={styles.itemCard}>
        <View style={styles.itemSummary}>
          <Text style={styles.itemName}>{item.name || 'Receipt item'}</Text>
          <Text style={styles.itemPrice}>{formatRupees(item.totalPricePaise)}</Text>
        </View>
        <Text style={styles.itemQuantity}>{item.quantity} × {formatRupees(item.unitPricePaise)}</Text>
        <MemberChipBar
          accessibilityLabel={`Members sharing ${item.name}`}
          members={activeMembers}
          onToggle={(memberId) => toggleItemMember(item.id, memberId)}
          selectedMemberIds={selectedMemberIds}
        />
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      {!store.isHydrated ? (
        <View style={styles.loading}><ActivityIndicator color="#176B45" /><Text style={styles.helper}>Loading group…</Text></View>
      ) : !resolvedGroup || activeMembers.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.title}>Group unavailable</Text>
          <Text style={styles.subtitle}>This receipt needs a group with at least one saved member.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.saveButton}>
            <Text style={styles.saveButtonText}>Back to Review</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <FlatList
            contentContainerStyle={styles.listContent}
            data={draft.items}
            keyExtractor={(item) => item.id}
            ListEmptyComponent={<Text style={styles.emptyItems}>No receipt items were found.</Text>}
            ListHeaderComponent={listHeader}
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
          />
          <View style={[styles.pinnedArea, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            {footer}
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => void saveBill()} style={[styles.saveButton, saving && styles.disabledButton]}>
              <Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save Split Bill'}</Text>
            </Pressable>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: '#F7F7F9', flex: 1 },
  listContent: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 12 },
  headingRow: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between', marginBottom: 18 },
  headingCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: '#176B45', fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#202027', flexShrink: 1, fontSize: 25, fontWeight: '700', marginTop: 6 },
  subtitle: { color: '#777780', flexShrink: 1, fontSize: 12, lineHeight: 18, marginTop: 5 },
  billTotal: { color: '#176B45', flexShrink: 0, fontSize: 15, fontWeight: '700' },
  payerCard: { backgroundColor: '#fff', borderRadius: 15, marginBottom: 18, padding: 14 },
  sectionTitle: { color: '#303038', fontSize: 14, fontWeight: '700' },
  helper: { color: '#85858E', fontSize: 11, marginBottom: 10, marginTop: 4 },
  itemsHeading: { color: '#303038', fontSize: 14, fontWeight: '700', marginBottom: 10 },
  itemCard: { backgroundColor: '#fff', borderColor: '#ECECF0', borderRadius: 15, borderWidth: 1, marginBottom: 10, padding: 14 },
  itemSummary: { alignItems: 'flex-start', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  itemName: { color: '#222229', flex: 1, flexShrink: 1, fontSize: 15, fontWeight: '700', lineHeight: 21 },
  itemPrice: { color: '#222229', flexShrink: 0, fontSize: 14, fontWeight: '700' },
  itemQuantity: { color: '#85858E', fontSize: 11, marginBottom: 12, marginTop: 4 },
  emptyItems: { color: '#777780', fontSize: 13, paddingVertical: 18 },
  pinnedArea: { backgroundColor: '#F7F7F9', borderTopColor: '#E9E9ED', borderTopWidth: 1, paddingHorizontal: 14, paddingTop: 9 },
  bottomCard: { backgroundColor: '#fff', borderRadius: 14, padding: 12 },
  summaryHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  summaryTitleWrap: { flex: 1, minWidth: 0 },
  summaryTitle: { color: '#303038', fontSize: 13, fontWeight: '700' },
  summaryCaption: { color: '#85858E', flexShrink: 1, fontSize: 9, marginTop: 3 },
  summaryTotal: { color: '#176B45', flexShrink: 0, fontSize: 14, fontWeight: '700', marginLeft: 8 },
  shareRows: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
  shareRow: { alignItems: 'center', backgroundColor: '#F7F7F9', borderRadius: 9, flexDirection: 'row', gap: 9, justifyContent: 'space-between', minHeight: 31, minWidth: '47%', paddingHorizontal: 9 },
  shareNameWrap: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 5, minWidth: 0 },
  memberDot: { borderRadius: 4, height: 7, width: 7 },
  shareName: { color: '#55555E', flexShrink: 1, fontSize: 10, fontWeight: '600' },
  shareAmount: { color: '#26262C', flexShrink: 0, fontSize: 10, fontWeight: '700' },
  errorText: { color: '#A93227', fontSize: 11, marginTop: 5, textAlign: 'center' },
  saveButton: { alignItems: 'center', backgroundColor: '#176B45', borderRadius: 13, justifyContent: 'center', marginTop: 8, minHeight: 48 },
  disabledButton: { opacity: 0.65 },
  saveButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  loading: { alignItems: 'center', flex: 1, gap: 10, justifyContent: 'center' },
  emptyState: { flex: 1, justifyContent: 'center', padding: 22 },
});

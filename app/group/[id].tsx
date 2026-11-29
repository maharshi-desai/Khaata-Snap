import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DebtBanner from '../../src/components/DebtBanner';
import UpiSettleModal from '../../src/components/UpiSettleModal';
import { useKhaataStore } from '../../src/store/useKhaataStore';
import type { Bill, Member, SettlementTransfer } from '../../src/types/receipt';
import { calculateGroupNetBalances, simplifyGroupDebts } from '../../src/utils/debtSimplifier';

function formatRupees(paise: number): string {
  const amount = Math.abs(paise);
  const rupees = Math.floor(amount / 100).toLocaleString('en-IN');
  return `₹${rupees}.${String(amount % 100).padStart(2, '0')}`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function BillCard({ bill, members }: { bill: Bill; members: Member[] }) {
  const payerName = members.find((member) => member.id === bill.paidByMemberId)?.name ?? 'Unknown member';
  return (
    <View style={styles.billCard}>
      <View style={styles.billDetails}>
        <Text numberOfLines={1} style={styles.billTitle}>{bill.title}</Text>
        <Text style={styles.billMeta}>Paid by {payerName} · {formatDate(bill.createdAt)}</Text>
        <Text style={styles.billItems}>
          {bill.settlementTransfer ? 'Settlement' : `${bill.items.length} ${bill.items.length === 1 ? 'item' : 'items'}`}
        </Text>
      </View>
      <Text style={styles.billAmount}>{formatRupees(bill.grandTotalPaise)}</Text>
    </View>
  );
}

export default function GroupDetailScreen() {
  const { id: routeId } = useLocalSearchParams<{ id: string }>();
  const id = typeof routeId === 'string' ? routeId : '';
  const { members, groups, bills, isHydrated } = useKhaataStore();
  const [settlementTransfer, setSettlementTransfer] = useState<SettlementTransfer | null>(null);
  const group = groups.find((entry) => entry.id === id);
  const groupMembers = group
    ? group.memberIds.flatMap((memberId) => {
        const member = members.find((entry) => entry.id === memberId);
        return member ? [member] : [];
      })
    : [];
  const groupBills = group
    ? bills.filter((bill) => bill.groupId === group.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : [];
  const netBalances = group ? calculateGroupNetBalances(groupBills, group.memberIds) : {};
  const transfers = simplifyGroupDebts(netBalances);
  const handleSettleUp = (transfer: SettlementTransfer) => setSettlementTransfer(transfer);
  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  if (!isHydrated || !group) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.unavailablePage}>
          <Pressable accessibilityRole="button" onPress={handleBack} style={styles.backButton}>
            <Ionicons name="arrow-back" size={20} color="#26262C" />
            <Text style={styles.backLabel}>Back</Text>
          </Pressable>
          <View style={styles.unavailableMessage}>
            <Text style={styles.unavailableTitle}>{isHydrated ? 'Group not found' : 'Loading group'}</Text>
            <Text style={styles.unavailableBody}>
              {isHydrated ? 'This group may have been removed or the link is invalid.' : 'Your saved groups are loading.'}
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={groupBills}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <BillCard bill={item} members={members} />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={(
          <View>
            <View style={styles.navigationRow}>
              <Pressable accessibilityRole="button" onPress={handleBack} style={styles.backButton}>
                <Ionicons name="arrow-back" size={20} color="#26262C" />
                <Text style={styles.backLabel}>Back</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/scan', params: { groupId: id } })}
                style={styles.scanButton}
              >
                <Ionicons name="scan-outline" size={17} color="#176B45" />
                <Text style={styles.scanLabel}>+ Scan Receipt</Text>
              </Pressable>
            </View>

            <Text style={styles.groupTitle}>{group.name}</Text>
            <Text style={styles.groupMeta}>{groupMembers.length} members · {groupBills.length} bills</Text>

            <DebtBanner groupId={id} transfers={transfers} members={members} onSettleUp={handleSettleUp} />
            <Text style={styles.sectionTitle}>Bills</Text>
          </View>
        )}
        ListEmptyComponent={(
          <View style={styles.emptyState}>
            <Ionicons name="receipt-outline" size={24} color="#85858E" />
            <Text style={styles.emptyTitle}>No bills yet</Text>
            <Text style={styles.emptyBody}>Scan a receipt to add the first group expense.</Text>
          </View>
        )}
      />
      <UpiSettleModal
        groupId={id}
        members={groupMembers}
        onClose={() => setSettlementTransfer(null)}
        transfer={settlementTransfer}
        visible={settlementTransfer !== null}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  listContent: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28 },
  navigationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 21 },
  backButton: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 8, paddingRight: 10 },
  backLabel: { color: '#303038', fontSize: 14, fontWeight: '600' },
  scanButton: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E8F4ED', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9 },
  scanLabel: { color: '#176B45', fontSize: 12, fontWeight: '700' },
  groupTitle: { color: '#17171B', fontSize: 27, fontWeight: '700', letterSpacing: -0.4 },
  groupMeta: { color: '#777780', fontSize: 13, marginTop: 5, marginBottom: 20 },
  sectionTitle: { color: '#202027', fontSize: 19, fontWeight: '700', marginBottom: 12 },
  billCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: '#f5f5f7', borderRadius: 16, padding: 16, marginBottom: 10 },
  billDetails: { flex: 1 },
  billTitle: { color: '#24242A', fontSize: 15, fontWeight: '700' },
  billMeta: { color: '#777780', fontSize: 12, marginTop: 5 },
  billItems: { color: '#777780', fontSize: 11, marginTop: 4 },
  billAmount: { color: '#24242A', fontSize: 15, fontWeight: '700' },
  emptyState: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f5f7', borderRadius: 16, padding: 24, marginTop: 2 },
  emptyTitle: { color: '#24242A', fontSize: 15, fontWeight: '700', marginTop: 10 },
  emptyBody: { color: '#777780', fontSize: 12, marginTop: 5, textAlign: 'center' },
  unavailablePage: { flex: 1, paddingHorizontal: 20, paddingTop: 10 },
  unavailableMessage: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 60 },
  unavailableTitle: { color: '#24242A', fontSize: 20, fontWeight: '700' },
  unavailableBody: { color: '#777780', fontSize: 14, marginTop: 8, textAlign: 'center', maxWidth: 280 },
});

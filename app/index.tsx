import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import GroupCard from '../src/components/GroupCard';
import { useKhaataStore } from '../src/store/useKhaataStore';
import type { Bill } from '../src/types/receipt';
import { calculateGroupNetBalances } from '../src/utils/debtSimplifier';

function formatRupees(paise: number): string {
  const amount = Math.abs(paise);
  const rupees = Math.floor(amount / 100).toLocaleString('en-IN');
  return `₹${rupees}.${String(amount % 100).padStart(2, '0')}`;
}

function mostRecentBill(bills: Bill[]): Bill | undefined {
  return bills.reduce<Bill | undefined>(
    (latest, bill) => !latest || bill.createdAt > latest.createdAt ? bill : latest,
    undefined,
  );
}

export default function HomeScreen() {
  const { members, groups, bills, isHydrated } = useKhaataStore();
  const insets = useSafeAreaInsets();
  const currentMember = members[0];
  const groupSummaries = groups.map((group) => {
    const groupBills = bills.filter((bill) => bill.groupId === group.id);
    const balances = calculateGroupNetBalances(groupBills, group.memberIds);
    return {
      id: group.id,
      group,
      groupBills,
      netBalancePaise: currentMember ? balances[currentMember.id] ?? 0 : 0,
      members: group.memberIds.flatMap((id) => {
        const member = members.find((entry) => entry.id === id);
        return member ? [member] : [];
      }),
    };
  });
  const overallBalancePaise = groupSummaries.reduce((sum, summary) => sum + summary.netBalancePaise, 0);
  const balanceColor = overallBalancePaise > 0 ? '#16804A' : overallBalancePaise < 0 ? '#C2413B' : '#52525B';
  const summaryLabel = overallBalancePaise > 0
    ? 'You are owed'
    : overallBalancePaise < 0 ? 'You owe' : 'You are all settled';

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <FlatList
        data={groupSummaries}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <GroupCard
            group={item.group}
            members={item.members}
            lastBillTitle={mostRecentBill(item.groupBills)?.title}
            netBalancePaise={item.netBalancePaise}
            onPress={() => router.push({ pathname: '/group/[id]', params: { id: item.id } })}
          />
        )}
        contentContainerStyle={[styles.content, { flexGrow: 1, paddingBottom: 112 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={(
          <View>
            <View style={styles.header}>
              <View style={styles.brandMark}>
                <Ionicons name="receipt-outline" size={20} color="#176B45" />
              </View>
              <View>
                <Text style={styles.brand}>KhaataSnap</Text>
                <Text style={styles.headerHint}>Shared expenses, made simple</Text>
              </View>
            </View>

            <Text style={styles.pageTitle}>Your groups</Text>
            <Text style={styles.pageSubtitle}>
              {currentMember ? `Welcome back, ${currentMember.name}` : 'Your shared expenses in one place'}
            </Text>

            <View style={styles.summaryCard}>
              <View style={styles.summaryTop}>
                <View style={styles.summaryIcon}>
                  <Ionicons name="wallet-outline" size={19} color="#176B45" />
                </View>
                <Text style={styles.summaryEyebrow}>NET BALANCE</Text>
              </View>
              <Text style={[styles.summaryAmount, { color: balanceColor }]}>
                {isHydrated ? `${overallBalancePaise < 0 ? '−' : ''}${formatRupees(overallBalancePaise)}` : '—'}
              </Text>
              <Text style={[styles.summaryLabel, { color: balanceColor }]}>
                {isHydrated ? summaryLabel : 'Loading balance'}
              </Text>
              <Text style={styles.summaryCaption}>Across all your groups</Text>
            </View>

            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Groups</Text>
              <Text style={styles.groupCount}>{groups.length}</Text>
            </View>
          </View>
        )}
        ListEmptyComponent={!isHydrated ? (
          <View style={styles.loading}>
            <ActivityIndicator color="#176B45" />
            <Text style={styles.emptyText}>Loading your groups…</Text>
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="people-outline" size={24} color="#85858E" />
            <Text style={styles.emptyTitle}>No groups yet</Text>
            <Text style={styles.emptyText}>Your shared groups will appear here.</Text>
          </View>
        )}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scan receipt"
        onPress={() => router.push('/scan')}
        style={[styles.scanButton, { bottom: Math.max(insets.bottom, 12) + 14 }]}
      >
        <Ionicons name="scan-outline" size={20} color="#fff" />
        <Text style={styles.scanLabel}>Scan receipt</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  content: { paddingHorizontal: 22, paddingTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 28 },
  brandMark: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#E8F4ED', alignItems: 'center', justifyContent: 'center' },
  brand: { color: '#17171B', fontSize: 15, fontWeight: '700' },
  headerHint: { color: '#777780', fontSize: 12, marginTop: 2 },
  pageTitle: { color: '#17171B', fontSize: 29, fontWeight: '700', letterSpacing: -0.6 },
  pageSubtitle: { color: '#777780', fontSize: 14, marginTop: 5, marginBottom: 20 },
  summaryCard: { backgroundColor: '#f5f5f7', borderRadius: 16, padding: 20, marginBottom: 28 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  summaryIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#E5F1E9', alignItems: 'center', justifyContent: 'center' },
  summaryEyebrow: { color: '#686871', fontSize: 11, fontWeight: '700', letterSpacing: 0.9 },
  summaryAmount: { fontSize: 34, fontWeight: '700', letterSpacing: -0.8, marginTop: 17 },
  summaryLabel: { fontSize: 15, fontWeight: '600', marginTop: 3 },
  summaryCaption: { color: '#777780', fontSize: 12, marginTop: 8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 13 },
  sectionTitle: { color: '#17171B', fontSize: 19, fontWeight: '700' },
  groupCount: { color: '#686871', fontSize: 12, backgroundColor: '#f5f5f7', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  loading: { minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 9 },
  emptyCard: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f5f7', borderRadius: 16, padding: 26 },
  emptyTitle: { color: '#24242A', fontSize: 15, fontWeight: '700', marginTop: 10 },
  emptyText: { color: '#777780', fontSize: 13, marginTop: 5 },
  scanButton: {
    position: 'absolute',
    right: 20,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#176B45',
    borderRadius: 27,
    paddingHorizontal: 19,
    elevation: 5,
    shadowColor: '#123A29',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  scanLabel: { color: '#fff', fontSize: 14, fontWeight: '700' },
});

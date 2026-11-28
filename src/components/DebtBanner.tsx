import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Member, SettlementTransfer } from '../types/receipt';

interface DebtBannerProps {
  transfers: SettlementTransfer[];
  members: Member[];
  onSettleUp: (transfer: SettlementTransfer) => void;
}

function formatRupees(paise: number): string {
  const amount = Math.abs(paise);
  const rupees = Math.floor(amount / 100).toLocaleString('en-IN');
  return `₹${rupees}.${String(amount % 100).padStart(2, '0')}`;
}

export default function DebtBanner({ transfers, members, onSettleUp }: DebtBannerProps) {
  const nameFor = (memberId: string) => members.find((member) => member.id === memberId)?.name ?? 'Unknown member';

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.iconWrap}>
          <Ionicons name="swap-horizontal-outline" size={18} color="#176B45" />
        </View>
        <View>
          <Text style={styles.title}>Simplified debts</Text>
          <Text style={styles.subtitle}>Minimum transfers to settle up</Text>
        </View>
      </View>

      {transfers.length === 0 ? (
        <View style={styles.settledRow}>
          <Ionicons name="checkmark-circle-outline" size={19} color="#16804A" />
          <Text style={styles.settledText}>Everyone is settled up</Text>
        </View>
      ) : (
        transfers.map((transfer, index) => (
          <View key={`${transfer.fromMemberId}-${transfer.toMemberId}-${index}`} style={styles.transferRow}>
            <View style={styles.transferDetails}>
              <Text style={styles.transferNames}>
                {nameFor(transfer.fromMemberId)} pays {nameFor(transfer.toMemberId)}
              </Text>
              <Text style={styles.amount}>{formatRupees(transfer.amountPaise)}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => onSettleUp(transfer)}
              style={styles.settleButton}
            >
              <Text style={styles.settleLabel}>Settle Up</Text>
            </Pressable>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#f5f5f7', borderRadius: 16, padding: 17, marginBottom: 24 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 15 },
  iconWrap: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#E5F1E9', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#202027', fontSize: 15, fontWeight: '700' },
  subtitle: { color: '#777780', fontSize: 12, marginTop: 2 },
  settledRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  settledText: { color: '#16804A', fontSize: 13, fontWeight: '600' },
  transferRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E2E2E7', paddingTop: 12, marginTop: 12 },
  transferDetails: { flex: 1 },
  transferNames: { color: '#303038', fontSize: 13, fontWeight: '600' },
  amount: { color: '#16804A', fontSize: 14, fontWeight: '700', marginTop: 4 },
  settleButton: { backgroundColor: '#176B45', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 9 },
  settleLabel: { color: '#fff', fontSize: 12, fontWeight: '700' },
});

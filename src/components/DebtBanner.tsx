import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Member, SettlementTransfer } from '../types/receipt';
import { scheduleSettlementReminder } from '../utils/notifications';

interface DebtBannerProps {
  groupId: string;
  transfers: SettlementTransfer[];
  members: Member[];
  onSettleUp: (transfer: SettlementTransfer) => void;
}

function formatRupees(paise: number): string {
  const amount = Math.abs(paise);
  const rupees = Math.floor(amount / 100).toLocaleString('en-IN');
  return `₹${rupees}.${String(amount % 100).padStart(2, '0')}`;
}

export default function DebtBanner({ groupId, transfers, members, onSettleUp }: DebtBannerProps) {
  const [reminderMessage, setReminderMessage] = useState('');
  const [isSchedulingReminder, setIsSchedulingReminder] = useState(false);
  const nameFor = (memberId: string) => members.find((member) => member.id === memberId)?.name ?? 'Unknown member';

  const remindToSettle = async (transfer: SettlementTransfer) => {
    setIsSchedulingReminder(true);
    const result = await scheduleSettlementReminder(
      groupId,
      `${nameFor(transfer.fromMemberId)} owes ${nameFor(transfer.toMemberId)} ${formatRupees(transfer.amountPaise)}.`,
    );
    setReminderMessage(result === 'scheduled'
      ? 'Reminder set for 3 seconds from now.'
      : result === 'permission-denied'
        ? 'Notifications are off. Enable them in device settings to get reminders.'
        : 'Could not schedule a reminder on this device.');
    setIsSchedulingReminder(false);
  };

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
        <>
          {transfers.map((transfer, index) => (
            <View key={`${transfer.fromMemberId}-${transfer.toMemberId}-${index}`} style={styles.transferEntry}>
              <View style={styles.transferRow}>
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
              <Pressable
                accessibilityRole="button"
                disabled={isSchedulingReminder}
                onPress={() => void remindToSettle(transfer)}
                style={styles.reminderButton}
              >
                <Ionicons name="notifications-outline" size={15} color="#176B45" />
                <Text style={styles.reminderLabel}>{isSchedulingReminder ? 'Scheduling…' : 'Remind to Settle'}</Text>
              </Pressable>
            </View>
          ))}
          {reminderMessage ? <Text accessibilityLiveRegion="polite" style={styles.reminderMessage}>{reminderMessage}</Text> : null}
        </>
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
  transferRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  transferEntry: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E2E2E7', marginTop: 12, paddingTop: 12 },
  transferDetails: { flex: 1 },
  transferNames: { color: '#303038', fontSize: 13, fontWeight: '600' },
  amount: { color: '#16804A', fontSize: 14, fontWeight: '700', marginTop: 4 },
  settleButton: { backgroundColor: '#176B45', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 9 },
  settleLabel: { color: '#fff', fontSize: 12, fontWeight: '700' },
  reminderButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 8, paddingRight: 8 },
  reminderLabel: { color: '#176B45', fontSize: 11, fontWeight: '700' },
  reminderMessage: { color: '#606069', fontSize: 11, lineHeight: 16, marginTop: 7 },
});

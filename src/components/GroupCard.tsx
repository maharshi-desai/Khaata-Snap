import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Group, Member } from '../types/receipt';

interface GroupCardProps {
  group: Group;
  members: Member[];
  lastBillTitle?: string;
  netBalancePaise: number;
  onPress: () => void;
}

function formatRupees(paise: number): string {
  const amount = Math.abs(paise);
  const rupees = Math.floor(amount / 100).toLocaleString('en-IN');
  const remainder = String(amount % 100).padStart(2, '0');
  return `₹${rupees}.${remainder}`;
}

export default function GroupCard({
  group,
  members,
  lastBillTitle,
  netBalancePaise,
  onPress,
}: GroupCardProps) {
  const balanceColor = netBalancePaise > 0 ? '#16804A' : netBalancePaise < 0 ? '#C2413B' : '#71717A';
  const balanceLabel = netBalancePaise > 0 ? 'You are owed' : netBalancePaise < 0 ? 'You owe' : 'Settled';
  const visibleMembers = members.slice(0, 4);

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.card}>
      <View style={styles.titleRow}>
        <Text numberOfLines={1} style={styles.groupName}>{group.name}</Text>
        <Ionicons name="chevron-forward" size={18} color="#9898A0" />
      </View>
      <Text numberOfLines={1} style={styles.lastBill}>{lastBillTitle ?? 'No bills yet'}</Text>
      <View style={styles.footer}>
        <View style={styles.members}>
          <View style={styles.avatars}>
            {visibleMembers.map((member, index) => (
              <View
                key={member.id}
                style={[styles.avatar, { backgroundColor: member.avatarColor, marginLeft: index ? -8 : 0, zIndex: visibleMembers.length - index }]}
              >
                <Text style={styles.avatarInitial}>{member.name.slice(0, 1).toUpperCase()}</Text>
              </View>
            ))}
            {members.length > visibleMembers.length && (
              <View style={[styles.avatar, styles.extraAvatar]}>
                <Text style={styles.extraInitial}>+{members.length - visibleMembers.length}</Text>
              </View>
            )}
          </View>
          <Text style={styles.memberCount}>{group.memberIds.length} members</Text>
        </View>
        <View style={styles.balance}>
          <Text style={[styles.balanceLabel, { color: balanceColor }]}>{balanceLabel}</Text>
          <Text style={[styles.balanceAmount, { color: balanceColor }]}>
            {netBalancePaise < 0 ? '−' : ''}{formatRupees(netBalancePaise)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#f5f5f7',
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupName: { flex: 1, color: '#19191D', fontSize: 17, fontWeight: '700' },
  lastBill: { color: '#777780', fontSize: 13, marginTop: 6 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 18 },
  members: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingRight: 8 },
  avatars: { flexDirection: 'row', alignItems: 'center', marginRight: 9 },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#f5f5f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { color: '#fff', fontSize: 10, fontWeight: '700' },
  extraAvatar: { backgroundColor: '#E4E4E7', marginLeft: -8 },
  extraInitial: { color: '#52525B', fontSize: 9, fontWeight: '700' },
  memberCount: { color: '#64646D', fontSize: 12 },
  balance: { alignItems: 'flex-end' },
  balanceLabel: { fontSize: 11, fontWeight: '600' },
  balanceAmount: { fontSize: 15, fontWeight: '700', marginTop: 2 },
});

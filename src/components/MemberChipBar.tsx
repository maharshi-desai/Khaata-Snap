import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Member } from '../types/receipt';

interface MemberChipBarProps {
  members: Member[];
  selectedMemberIds: string[];
  onToggle: (memberId: string) => void;
  accessibilityLabel?: string;
}

/** Compact selectable member chips used for item claims and payer selection. */
export function MemberChipBar({ members, selectedMemberIds, onToggle, accessibilityLabel }: MemberChipBarProps) {
  return (
    <View accessibilityLabel={accessibilityLabel} style={styles.container}>
      {members.map((member) => {
        const selected = selectedMemberIds.includes(member.id);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected }}
            key={member.id}
            onPress={() => onToggle(member.id)}
            style={[styles.chip, selected && styles.selectedChip, selected && { borderColor: member.avatarColor }]}
          >
            <View style={[styles.dot, { backgroundColor: member.avatarColor }]} />
            <Text numberOfLines={1} style={[styles.label, selected && styles.selectedLabel]}>{member.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { alignItems: 'center', backgroundColor: '#fff', borderColor: '#E7E7EB', borderRadius: 18, borderWidth: 1, flexDirection: 'row', gap: 6, maxWidth: '100%', minHeight: 34, paddingHorizontal: 10 },
  selectedChip: { backgroundColor: '#EEF7F1', borderWidth: 1.5 },
  dot: { borderRadius: 5, height: 9, width: 9 },
  label: { color: '#666670', flexShrink: 1, fontSize: 11, fontWeight: '600' },
  selectedLabel: { color: '#185B3D' },
});

import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Bill } from '../src/types/receipt';

const money = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export default function SplitPlaceholderScreen() {
  const { billJson, groupId } = useLocalSearchParams<{ billJson?: string; groupId?: string }>();
  const bill = useMemo<Bill | null>(() => {
    if (typeof billJson !== 'string') return null;
    try {
      const parsed = JSON.parse(billJson) as Bill;
      return parsed && Array.isArray(parsed.items) && parsed.charges ? parsed : null;
    } catch {
      return null;
    }
  }, [billJson]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.eyebrow}>NEXT STEP</Text>
        <Text style={styles.title}>Split receipt</Text>
        {bill ? (
          <View style={styles.card}>
            <Text style={styles.billTitle}>{bill.title}</Text>
            <Text style={styles.total}>{money(bill.grandTotalPaise)}</Text>
            <Text style={styles.detail}>{bill.items.length} items · Group {groupId ?? bill.groupId}</Text>
          </View>
        ) : (
          <Text style={styles.detail}>The verified receipt details could not be loaded. Return to review and try again.</Text>
        )}
        <Text style={styles.note}>Member assignment and split controls will be available here.</Text>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.button}>
          <Text style={styles.buttonText}>Back to Review</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: '#F7F7F9', flex: 1 },
  content: { flex: 1, justifyContent: 'center', padding: 22 },
  eyebrow: { color: '#176B45', fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#202027', fontSize: 28, fontWeight: '700', marginTop: 8 },
  card: { backgroundColor: '#fff', borderRadius: 16, marginTop: 22, padding: 18 },
  billTitle: { color: '#303038', fontSize: 15, fontWeight: '600' },
  total: { color: '#176B45', fontSize: 26, fontWeight: '700', marginTop: 9 },
  detail: { color: '#777780', fontSize: 13, lineHeight: 19, marginTop: 10 },
  note: { color: '#777780', fontSize: 13, lineHeight: 19, marginTop: 20 },
  button: { alignItems: 'center', backgroundColor: '#176B45', borderRadius: 14, justifyContent: 'center', marginTop: 24, minHeight: 50 },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});

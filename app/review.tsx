import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReceiptRowEditor } from '../src/components/ReceiptRowEditor';
import type { Bill, ReceiptItem } from '../src/types/receipt';
import { getReconciliationDeltaPaise } from '../src/utils/splitMath';

const SAMPLE_GROUP_ID = 'group-hostel-304';
const SAMPLE_BILL: Bill = {
  id: 'receipt-review-sample',
  groupId: SAMPLE_GROUP_ID,
  title: 'Swiggy · Dinner order',
  paidByMemberId: 'member-maharshi',
  items: [
    { id: 'sample-biryani', name: 'Paneer Biryani', quantity: 1, unitPricePaise: 24000, totalPricePaise: 24000, assignedMemberIds: [] },
    { id: 'sample-dosa', name: 'Masala Dosa', quantity: 1, unitPricePaise: 12000, totalPricePaise: 12000, assignedMemberIds: [] },
    { id: 'sample-lassi', name: 'Mango Lassi', quantity: 2, unitPricePaise: 6000, totalPricePaise: 12000, assignedMemberIds: [] },
  ],
  charges: { taxPaise: 2400, deliveryOrPackagingPaise: 2500, discountPaise: 5000 },
  grandTotalPaise: 47900,
  createdAt: new Date().toISOString(),
};

type ChargeKey = keyof Bill['charges'];
const formatRupees = (paise: number) => (paise / 100).toFixed(2);
const parseRupees = (value: string) => {
  if (!value.trim()) return 0;
  if (!/^\d*(\.\d{0,2})?$/.test(value)) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
};

function ChargeInput({ label, valuePaise, onChange }: { label: string; valuePaise: number; onChange: (paise: number) => void }) {
  const [value, setValue] = useState(formatRupees(valuePaise));
  return (
    <View style={styles.chargeField}>
      <Text style={styles.chargeLabel}>{label}</Text>
      <View style={styles.chargeInputWrap}>
        <Text style={styles.rupeePrefix}>₹</Text>
        <TextInput
          accessibilityLabel={label}
          keyboardType="decimal-pad"
          onChangeText={(next) => {
            setValue(next);
            const paise = parseRupees(next);
            if (paise !== null) onChange(paise);
          }}
          style={styles.chargeInput}
          value={value}
        />
      </View>
    </View>
  );
}

function createInitialDraft(value: string | undefined, groupId?: string, persistedUri?: string): Bill {
  if (value) {
    try {
      const parsed = JSON.parse(value) as Partial<Bill>;
      const valid = typeof parsed.id === 'string' && typeof parsed.title === 'string'
        && typeof parsed.paidByMemberId === 'string' && Array.isArray(parsed.items)
        && parsed.charges && Number.isSafeInteger(parsed.grandTotalPaise);
      if (valid) {
        return {
          ...SAMPLE_BILL,
          ...parsed,
          groupId: groupId ?? parsed.groupId ?? SAMPLE_GROUP_ID,
          receiptImageUri: persistedUri ?? parsed.receiptImageUri,
        } as Bill;
      }
    } catch {
      // Invalid route JSON uses the local review sample.
    }
  }
  return { ...SAMPLE_BILL, groupId: groupId ?? SAMPLE_GROUP_ID, receiptImageUri: persistedUri };
}

export default function ReviewScreen() {
  const params = useLocalSearchParams<{ groupId?: string; persistedUri?: string; billDraft?: string }>();
  const routeGroupId = typeof params.groupId === 'string' ? params.groupId : undefined;
  const persistedUri = typeof params.persistedUri === 'string' ? params.persistedUri : undefined;
  const billDraft = typeof params.billDraft === 'string' ? params.billDraft : undefined;
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<Bill>(() => createInitialDraft(billDraft, routeGroupId, persistedUri));
  const [editingId, setEditingId] = useState<string | null>(null);
  const bill = useMemo(() => ({ ...draft, groupId: routeGroupId ?? draft.groupId, receiptImageUri: persistedUri ?? draft.receiptImageUri }), [draft, routeGroupId, persistedUri]);
  const deltaPaise = getReconciliationDeltaPaise(bill);
  const isBalanced = deltaPaise === 0;

  const updateItem = (itemId: string, updates: Partial<Pick<ReceiptItem, 'name' | 'quantity' | 'unitPricePaise'>>) => {
    setDraft((current) => ({
      ...current,
      items: current.items.map((item) => {
        if (item.id !== itemId) return item;
        const next = { ...item, ...updates };
        return { ...next, totalPricePaise: Math.round(next.quantity * next.unitPricePaise) };
      }),
    }));
  };

  const updateCharge = (key: ChargeKey, paise: number) => {
    setDraft((current) => ({ ...current, charges: { ...current.charges, [key]: paise } }));
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/scan', params: routeGroupId ? { groupId: routeGroupId } : {} });
  };

  const confirmAndSplit = () => {
    if (!isBalanced) return;
    router.push({ pathname: '/split', params: { billDraft: JSON.stringify(bill), groupId: bill.groupId } });
  };

  const listHeader = (
    <View>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" onPress={handleBack} style={styles.backButton}>
          <Text style={styles.backArrow}>‹</Text>
          <Text style={styles.backText}>Back to Scan</Text>
        </Pressable>
        <Text style={styles.stepLabel}>REVIEW RECEIPT</Text>
      </View>
      <Text style={styles.title}>Check your items</Text>
      <Text style={styles.subtitle}>Tap a row to edit its name, quantity, or price.</Text>
      <View style={[styles.statusBadge, isBalanced ? styles.balancedBadge : styles.unbalancedBadge]}>
        <Text style={[styles.statusText, isBalanced ? styles.balancedText : styles.unbalancedText]}>
          {isBalanced ? 'Balanced ✓' : `Off by ₹${formatRupees(Math.abs(deltaPaise))} — tap any row to fix`}
        </Text>
      </View>
      {persistedUri ? (
        <View style={styles.receiptPreview}>
          <Text style={styles.sectionTitle}>Receipt image</Text>
          <Image source={{ uri: persistedUri }} resizeMode="cover" style={styles.receiptImage} />
        </View>
      ) : (
        <View style={styles.sampleNotice}><Text style={styles.sampleNoticeText}>Sample receipt draft · edit the amounts to match your receipt.</Text></View>
      )}
      <Text style={styles.sectionTitle}>Items</Text>
    </View>
  );

  const listFooter = (
    <View style={styles.chargesCard}>
      <Text style={styles.sectionTitle}>Tax, fees & discount</Text>
      <View style={styles.chargeGrid}>
        <ChargeInput label="Tax (CGST + SGST)" valuePaise={draft.charges.taxPaise} onChange={(value) => updateCharge('taxPaise', value)} />
        <ChargeInput label="Delivery / packaging" valuePaise={draft.charges.deliveryOrPackagingPaise} onChange={(value) => updateCharge('deliveryOrPackagingPaise', value)} />
        <ChargeInput label="Discount" valuePaise={draft.charges.discountPaise} onChange={(value) => updateCharge('discountPaise', value)} />
      </View>
      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Receipt total</Text>
        <Text style={styles.totalValue}>₹{formatRupees(draft.grandTotalPaise)}</Text>
      </View>
      <Text style={styles.totalHint}>Item and charge edits reconcile against this total.</Text>
    </View>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={insets.top} style={styles.keyboardLayout}>
        <FlatList
          contentContainerStyle={styles.listContent}
          data={draft.items}
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(item) => item.id}
          ListFooterComponent={listFooter}
          ListHeaderComponent={listHeader}
          renderItem={({ item }) => (
            <ReceiptRowEditor
              isEditing={editingId === item.id}
              item={item}
              onChange={(updates) => updateItem(item.id, updates)}
              onToggleEditing={() => setEditingId((current) => current === item.id ? null : item.id)}
            />
          )}
          showsVerticalScrollIndicator={false}
        />
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          {!isBalanced && <Text style={styles.disabledHint}>Resolve the difference before continuing.</Text>}
          <Pressable accessibilityRole="button" disabled={!isBalanced} onPress={confirmAndSplit} style={[styles.confirmButton, !isBalanced && styles.confirmDisabled]}>
            <Text style={styles.confirmText}>Confirm & Split Items</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: '#F7F7F9', flex: 1 },
  keyboardLayout: { flex: 1 },
  listContent: { padding: 18, paddingBottom: 12 },
  topBar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 22 },
  backButton: { alignItems: 'center', flexDirection: 'row', gap: 6, minHeight: 40 },
  backArrow: { color: '#176B45', fontSize: 28, lineHeight: 30 },
  backText: { color: '#176B45', fontSize: 13, fontWeight: '600' },
  stepLabel: { color: '#8B8B94', fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#202027', fontSize: 26, fontWeight: '700' },
  subtitle: { color: '#777780', fontSize: 13, lineHeight: 19, marginTop: 6 },
  statusBadge: { alignSelf: 'flex-start', borderRadius: 11, marginBottom: 17, marginTop: 15, paddingHorizontal: 11, paddingVertical: 8 },
  balancedBadge: { backgroundColor: '#E7F5ED' },
  unbalancedBadge: { backgroundColor: '#FFF2D9' },
  statusText: { fontSize: 12, fontWeight: '700' },
  balancedText: { color: '#176B45' },
  unbalancedText: { color: '#9A5A00' },
  receiptPreview: { backgroundColor: '#fff', borderRadius: 14, marginBottom: 18, padding: 12 },
  receiptImage: { backgroundColor: '#F5F5F7', borderRadius: 9, height: 150, marginTop: 9, width: '100%' },
  sampleNotice: { backgroundColor: '#EEF4F1', borderRadius: 12, marginBottom: 18, padding: 12 },
  sampleNoticeText: { color: '#38634F', fontSize: 12, lineHeight: 18 },
  sectionTitle: { color: '#303038', fontSize: 14, fontWeight: '700', marginBottom: 10 },
  chargesCard: { backgroundColor: '#fff', borderRadius: 14, marginTop: 6, padding: 14 },
  chargeGrid: { gap: 11 },
  chargeField: { gap: 5 },
  chargeLabel: { color: '#777780', fontSize: 11, fontWeight: '600' },
  chargeInputWrap: { alignItems: 'center', backgroundColor: '#F5F5F7', borderRadius: 9, flexDirection: 'row', minHeight: 42, paddingLeft: 11 },
  rupeePrefix: { color: '#777780', fontSize: 14 },
  chargeInput: { color: '#202027', flex: 1, fontSize: 14, minHeight: 42, paddingHorizontal: 7 },
  totalRow: { alignItems: 'center', borderTopColor: '#ECECF0', borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, paddingTop: 13 },
  totalLabel: { color: '#303038', fontSize: 14, fontWeight: '600' },
  totalValue: { color: '#202027', fontSize: 17, fontWeight: '700' },
  totalHint: { color: '#8B8B94', fontSize: 11, marginTop: 5 },
  bottomBar: { backgroundColor: '#fff', borderTopColor: '#ECECF0', borderTopWidth: 1, paddingHorizontal: 18, paddingTop: 10 },
  disabledHint: { color: '#9A5A00', fontSize: 11, marginBottom: 6, textAlign: 'center' },
  confirmButton: { alignItems: 'center', backgroundColor: '#176B45', borderRadius: 14, justifyContent: 'center', minHeight: 52 },
  confirmDisabled: { backgroundColor: '#A9B9B1' },
  confirmText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});

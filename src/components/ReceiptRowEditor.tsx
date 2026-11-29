import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ReceiptItem } from '../types/receipt';

interface ReceiptRowEditorProps {
  item: ReceiptItem;
  isEditing: boolean;
  onToggleEditing: () => void;
  onChange: (updates: Partial<Pick<ReceiptItem, 'name' | 'quantity' | 'unitPricePaise'>>) => void;
}

const formatRupees = (paise: number) => (paise / 100).toFixed(2);

export function ReceiptRowEditor({ item, isEditing, onToggleEditing, onChange }: ReceiptRowEditorProps) {
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [unitPrice, setUnitPrice] = useState(formatRupees(item.unitPricePaise));

  useEffect(() => {
    setName(item.name);
    setQuantity(String(item.quantity));
    setUnitPrice(formatRupees(item.unitPricePaise));
  }, [item.id]);

  const updateQuantity = (value: string) => {
    setQuantity(value);
    const parsed = Number(value);
    if (value.trim() && Number.isFinite(parsed) && parsed > 0) onChange({ quantity: parsed });
  };

  const updatePrice = (value: string) => {
    setUnitPrice(value);
    const parsed = Number(value);
    if (value.trim() && Number.isFinite(parsed) && parsed >= 0) {
      onChange({ unitPricePaise: Math.round(parsed * 100) });
    }
  };

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" onPress={onToggleEditing} style={styles.summary}>
        <View style={styles.itemCopy}>
          <Text style={styles.name}>{item.name || 'Receipt item'}</Text>
          <Text style={styles.detail}>Qty {item.quantity} · ₹{formatRupees(item.unitPricePaise)} each</Text>
        </View>
        <View style={styles.priceColumn}>
          <Text style={styles.total}>₹{formatRupees(item.totalPricePaise)}</Text>
          <Text style={styles.editHint}>{isEditing ? 'Done' : 'Edit'}</Text>
        </View>
      </Pressable>
      {isEditing && (
        <View style={styles.editor}>
          <View style={styles.field}>
            <Text style={styles.label}>Item name</Text>
            <TextInput
              accessibilityLabel="Item name"
              onChangeText={(value) => { setName(value); onChange({ name: value }); }}
              placeholder="Item name"
              returnKeyType="done"
              style={styles.input}
              value={name}
            />
          </View>
          <View style={styles.fieldPair}>
            <View style={[styles.field, styles.halfField]}>
              <Text style={styles.label}>Quantity</Text>
              <TextInput
                accessibilityLabel="Quantity"
                keyboardType="decimal-pad"
                onChangeText={updateQuantity}
                style={styles.input}
                value={quantity}
              />
            </View>
            <View style={[styles.field, styles.halfField]}>
              <Text style={styles.label}>Price each (₹)</Text>
              <TextInput
                accessibilityLabel="Unit price in rupees"
                keyboardType="decimal-pad"
                onChangeText={updatePrice}
                style={styles.input}
                value={unitPrice}
              />
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderColor: '#ECECF0', borderRadius: 14, borderWidth: 1, marginBottom: 10, padding: 14 },
  summary: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 42 },
  itemCopy: { flex: 1, paddingRight: 8 },
  name: { color: '#202027', fontSize: 15, fontWeight: '700' },
  detail: { color: '#777780', fontSize: 12, marginTop: 5 },
  priceColumn: { alignItems: 'flex-end' },
  total: { color: '#202027', fontSize: 15, fontWeight: '700' },
  editHint: { color: '#176B45', fontSize: 12, fontWeight: '600', marginTop: 4 },
  editor: { borderTopColor: '#ECECF0', borderTopWidth: 1, marginTop: 12, paddingTop: 12 },
  field: { flex: 1 },
  fieldPair: { flexDirection: 'row', gap: 10, marginTop: 10 },
  halfField: { flex: 1 },
  label: { color: '#777780', fontSize: 11, fontWeight: '600', marginBottom: 5 },
  input: { backgroundColor: '#F5F5F7', borderRadius: 9, color: '#202027', fontSize: 14, minHeight: 42, paddingHorizontal: 11 },
});

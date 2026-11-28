import { router, useLocalSearchParams } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ReviewPlaceholderScreen() {
  const { receiptUri } = useLocalSearchParams<{ receiptUri?: string }>();
  const savedReceiptUri = typeof receiptUri === 'string' ? receiptUri : '';

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.title}>Receipt Review</Text>
        <Text style={styles.description}>
          Your receipt is saved locally. Receipt editing and parsing will be available in a later step.
        </Text>
        {savedReceiptUri ? (
          <Image source={{ uri: savedReceiptUri }} resizeMode="contain" style={styles.image} />
        ) : (
          <Text style={styles.missingReceipt}>No saved receipt image was provided.</Text>
        )}
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.button}>
          <Text style={styles.buttonLabel}>Back to Scan</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  content: { flex: 1, padding: 22, justifyContent: 'center' },
  title: { color: '#202027', fontSize: 24, fontWeight: '700' },
  description: { color: '#777780', fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: 20 },
  image: { width: '100%', height: 380, borderRadius: 16, backgroundColor: '#f5f5f7' },
  missingReceipt: { color: '#777780', fontSize: 13, backgroundColor: '#f5f5f7', borderRadius: 16, padding: 20 },
  button: { backgroundColor: '#176B45', borderRadius: 16, minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  buttonLabel: { color: '#fff', fontSize: 14, fontWeight: '700' },
});

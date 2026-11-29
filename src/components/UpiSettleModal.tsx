import * as Clipboard from 'expo-clipboard';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKhaataStore } from '../store/useKhaataStore';
import type { Member, SettlementTransfer } from '../types/receipt';
import { createUpiPaymentUri, formatPaiseAsRupees } from '../utils/upiLink';

const NO_UPI_APP_NOTICE = 'No UPI app detected on this device — scan QR or copy UPI ID below';

interface UpiSettleModalProps {
  visible: boolean;
  groupId: string;
  transfer: SettlementTransfer | null;
  members: Member[];
  onClose: () => void;
}

export default function UpiSettleModal({ visible, groupId, transfer, members, onClose }: UpiSettleModalProps) {
  const { recordSettlement } = useKhaataStore();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const payer = members.find((member) => member.id === transfer?.fromMemberId);
  const payee = members.find((member) => member.id === transfer?.toMemberId);
  const amountPaise = transfer?.amountPaise ?? 0;
  const upiUrl = useMemo(() => {
    if (!payee?.upiId || !payee.name || !amountPaise) return '';
    try {
      return createUpiPaymentUri(payee.upiId, payee.name, amountPaise);
    } catch {
      return '';
    }
  }, [amountPaise, payee?.name, payee?.upiId]);

  useEffect(() => {
    setNotice('');
    setError('');
  }, [transfer]);

  const openPaymentApp = async () => {
    if (!upiUrl) {
      setNotice(NO_UPI_APP_NOTICE);
      return;
    }
    try {
      await Linking.openURL(upiUrl);
      setNotice('UPI app opened. Complete the payment, then mark it as settled.');
    } catch {
      setNotice(NO_UPI_APP_NOTICE);
    }
  };

  const copyPaymentDetails = async () => {
    if (!payee?.upiId) {
      setError('This member has no UPI ID saved.');
      return;
    }
    try {
      await Clipboard.setStringAsync(`${payee.upiId}\n${formatPaiseAsRupees(amountPaise)} INR`);
      setNotice('UPI ID and amount copied.');
      setError('');
    } catch {
      setError('Could not copy payment details.');
    }
  };

  const markSettled = async () => {
    if (!transfer || busy) return;
    setBusy(true);
    setError('');
    try {
      await recordSettlement(groupId, transfer);
      onClose();
    } catch {
      setError('Could not record this settlement. Please try again.');
      setBusy(false);
    }
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.overlay}>
        <Pressable accessibilityLabel="Close settlement details" accessibilityRole="button" onPress={onClose} style={styles.backdrop} />
        <SafeAreaView edges={['bottom']} style={styles.safeArea}>
          <View style={styles.sheet}>
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={styles.eyebrow}>SETTLE UP</Text>
                <Text style={styles.title}>Pay {payee?.name ?? 'member'}</Text>
              </View>
              <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>

            <View style={styles.amountCard}>
              <Text style={styles.amountLabel}>{payer?.name ?? 'Member'} pays</Text>
              <Text style={styles.amount}>₹{formatPaiseAsRupees(amountPaise)}</Text>
              <Text style={styles.payeeLine}>to {payee?.name ?? 'group member'}</Text>
            </View>

            {payee?.upiId ? (
              <View style={styles.qrCard}>
                <Text style={styles.qrTitle}>Scan with any UPI app</Text>
                {upiUrl ? <QRCode value={upiUrl} size={190} backgroundColor="#fff" color="#17171B" /> : null}
                <Text selectable style={styles.upiId}>{payee.upiId}</Text>
              </View>
            ) : (
              <View style={styles.missingUpiCard}>
                <Text style={styles.missingUpiText}>No UPI ID is saved for {payee?.name ?? 'this member'}.</Text>
              </View>
            )}

            {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
            {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}

            <Pressable accessibilityRole="button" disabled={!upiUrl} onPress={() => void openPaymentApp()} style={[styles.primaryButton, !upiUrl && styles.disabledButton]}>
              <Text style={styles.primaryButtonText}>Pay via UPI App</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={!payee?.upiId} onPress={() => void copyPaymentDetails()} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Copy UPI ID & Amount</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void markSettled()} style={[styles.settledButton, busy && styles.disabledButton]}>
              <Text style={styles.settledButtonText}>{busy ? 'Saving…' : 'Mark as Settled'}</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { backgroundColor: 'rgba(20, 20, 25, 0.46)', flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill },
  safeArea: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  sheet: { paddingHorizontal: 22, paddingTop: 17, paddingBottom: 12 },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  headerCopy: { flex: 1 },
  eyebrow: { color: '#176B45', fontSize: 10, fontWeight: '700', letterSpacing: 1.1 },
  title: { color: '#202027', fontSize: 21, fontWeight: '700', marginTop: 4 },
  closeButton: { alignItems: 'center', backgroundColor: '#F2F2F4', borderRadius: 18, height: 36, justifyContent: 'center', width: 36 },
  closeText: { color: '#4C4C54', fontSize: 25, lineHeight: 28 },
  amountCard: { alignItems: 'center', backgroundColor: '#F4F8F5', borderRadius: 16, marginTop: 16, padding: 14 },
  amountLabel: { color: '#6F7771', fontSize: 12, fontWeight: '600' },
  amount: { color: '#176B45', fontSize: 30, fontWeight: '700', marginTop: 2 },
  payeeLine: { color: '#777780', fontSize: 12, marginTop: 2 },
  qrCard: { alignItems: 'center', backgroundColor: '#fff', borderColor: '#ECECF0', borderRadius: 16, borderWidth: 1, marginTop: 12, padding: 12 },
  qrTitle: { color: '#38383F', fontSize: 12, fontWeight: '700', marginBottom: 8 },
  upiId: { color: '#666670', fontSize: 12, fontWeight: '600', marginTop: 8 },
  missingUpiCard: { backgroundColor: '#FFF2D9', borderRadius: 12, marginTop: 12, padding: 12 },
  missingUpiText: { color: '#89550C', fontSize: 12, textAlign: 'center' },
  notice: { backgroundColor: '#FFF2D9', borderRadius: 10, color: '#89550C', fontSize: 12, lineHeight: 17, marginTop: 10, padding: 10, textAlign: 'center' },
  error: { color: '#A93227', fontSize: 12, marginTop: 8, textAlign: 'center' },
  primaryButton: { alignItems: 'center', backgroundColor: '#176B45', borderRadius: 13, justifyContent: 'center', marginTop: 12, minHeight: 48 },
  primaryButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  secondaryButton: { alignItems: 'center', backgroundColor: '#EAF3ED', borderRadius: 13, justifyContent: 'center', marginTop: 8, minHeight: 45 },
  secondaryButtonText: { color: '#176B45', fontSize: 13, fontWeight: '700' },
  settledButton: { alignItems: 'center', justifyContent: 'center', marginTop: 5, minHeight: 42 },
  settledButtonText: { color: '#55555E', fontSize: 13, fontWeight: '700' },
  disabledButton: { opacity: 0.5 },
});

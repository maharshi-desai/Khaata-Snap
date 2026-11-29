import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { compressReceiptImage, persistReceiptImage } from '../src/utils/imagePrep';
import { createOfflineReceiptSample, parseReceiptImage, type OcrProgressStage, type ParsedReceipt } from '../src/services/ocrApi';

type PermissionSource = 'camera' | 'gallery';
type ParsingStage = 'idle' | 'compressing' | OcrProgressStage | 'verified' | 'failed';

interface PermissionIssue {
  source: PermissionSource;
  canAskAgain: boolean;
}

interface PreparedReceipt {
  pickerCacheUri: string;
  compressedCacheUri: string;
  sourceLabel: string;
}

function toBillDraft(parsed: ParsedReceipt, groupId?: string, receiptImageUri?: string) {
  return {
    id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    groupId: groupId ?? 'group-hostel-304',
    title: parsed.title,
    paidByMemberId: 'member-maharshi',
    items: parsed.items,
    charges: parsed.charges,
    grandTotalPaise: parsed.grandTotalPaise,
    ...(receiptImageUri ? { receiptImageUri } : {}),
    createdAt: new Date().toISOString(),
  };
}

const PARSE_STEPS: Array<{ key: Exclude<ParsingStage, 'idle' | 'failed'>; label: string }> = [
  { key: 'compressing', label: 'Compressing image' },
  { key: 'uploading', label: 'Uploading to OCR' },
  { key: 'extracting', label: 'Extracting line items' },
  { key: 'verified', label: 'Verified ✓' },
];

async function getPermission(source: PermissionSource) {
  return source === 'camera'
    ? ImagePicker.getCameraPermissionsAsync()
    : ImagePicker.getMediaLibraryPermissionsAsync();
}

async function requestPermission(source: PermissionSource) {
  const current = await getPermission(source);
  if (current.granted) return current;
  return source === 'camera'
    ? ImagePicker.requestCameraPermissionsAsync()
    : ImagePicker.requestMediaLibraryPermissionsAsync();
}

export default function ScanScreen() {
  const { groupId: routeGroupId } = useLocalSearchParams<{ groupId?: string }>();
  const groupId = typeof routeGroupId === 'string' ? routeGroupId : undefined;
  const [receipt, setReceipt] = useState<PreparedReceipt | null>(null);
  const [permissionIssue, setPermissionIssue] = useState<PermissionIssue | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [parsingStage, setParsingStage] = useState<ParsingStage>('idle');
  const [completedStages, setCompletedStages] = useState<Array<Exclude<ParsingStage, 'idle' | 'failed'>>>([]);

  const advanceParsingStage = (stage: ParsingStage) => {
    const previousStage: Partial<Record<ParsingStage, Exclude<ParsingStage, 'idle' | 'failed'>>> = {
      uploading: 'compressing',
      extracting: 'uploading',
      verified: 'extracting',
    };
    const completed = previousStage[stage];
    if (completed) setCompletedStages((current) => current.includes(completed) ? current : [...current, completed]);
    setParsingStage(stage);
  };

  useEffect(() => {
    if (!permissionIssue) return undefined;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void getPermission(permissionIssue.source).then((permission) => {
          if (permission.granted) setPermissionIssue(null);
          else setPermissionIssue({ source: permissionIssue.source, canAskAgain: permission.canAskAgain });
        }).catch(() => setErrorMessage('Could not refresh permission status. Try again or use the sample receipt.'));
      }
    });
    return () => subscription.remove();
  }, [permissionIssue]);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const pickReceipt = async (source: PermissionSource) => {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const permission = await requestPermission(source);
      if (!permission.granted) {
        setPermissionIssue({ source, canAskAgain: permission.canAskAgain });
        return;
      }
      setPermissionIssue(null);
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      const pickedAsset = result.canceled ? undefined : result.assets?.[0];
      if (!pickedAsset) return;

      const compressedCacheUri = await compressReceiptImage(pickedAsset.uri);
      setReceipt({
        pickerCacheUri: pickedAsset.uri,
        compressedCacheUri,
        sourceLabel: source === 'camera' ? 'Camera photo' : 'Gallery photo',
      });
      setParsingStage('idle');
      setCompletedStages([]);
    } catch {
      setErrorMessage('The receipt image could not be opened. Please try again or load the sample receipt.');
    } finally {
      setIsBusy(false);
    }
  };

  const loadSampleReceipt = async () => {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const sampleUri = Image.resolveAssetSource(require('../assets/sample-receipt.png'))?.uri;
      if (!sampleUri) throw new Error('Sample image is unavailable');
      const compressedCacheUri = await compressReceiptImage(sampleUri);
      setReceipt({ pickerCacheUri: sampleUri, compressedCacheUri, sourceLabel: 'Sample receipt' });
      setParsingStage('idle');
      setCompletedStages([]);
      setPermissionIssue(null);
    } catch {
      setErrorMessage('The sample receipt could not be loaded. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const openSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      setErrorMessage('Settings could not be opened. You can still load the sample receipt.');
    }
  };

  const parseAndContinue = async () => {
    if (!receipt) return;
    setIsBusy(true);
    setErrorMessage(null);
    setCompletedStages([]);
    advanceParsingStage('compressing');
    try {
      const compressedCacheUri = await compressReceiptImage(receipt.pickerCacheUri);
      setReceipt((current) => current ? { ...current, compressedCacheUri } : current);
      const parsedReceipt = await parseReceiptImage(compressedCacheUri, (stage) => advanceParsingStage(stage));
      advanceParsingStage('verified');
      const persistedReceiptUri = await persistReceiptImage(compressedCacheUri);
      const billDraft = toBillDraft(parsedReceipt, groupId, persistedReceiptUri);
      router.push({
        pathname: '/review',
        params: { persistedUri: persistedReceiptUri, billDraft: JSON.stringify(billDraft), ...(groupId ? { groupId } : {}) },
      });
    } catch (error) {
      advanceParsingStage('failed');
      setErrorMessage(error instanceof Error ? error.message : 'Receipt parsing failed. Please retry or continue with a sample.');
    } finally {
      setIsBusy(false);
    }
  };

  const continueWithOfflineSample = async () => {
    if (!receipt) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      let persistedReceiptUri: string | undefined;
      try {
        persistedReceiptUri = await persistReceiptImage(receipt.compressedCacheUri);
      } catch {
        // The sample bill can still be reviewed when local image persistence is unavailable.
      }
      const billDraft = toBillDraft(createOfflineReceiptSample(), groupId, persistedReceiptUri);
      router.push({
        pathname: '/review',
        params: {
          billDraft: JSON.stringify(billDraft),
          ...(persistedReceiptUri ? { persistedUri: persistedReceiptUri } : {}),
          ...(groupId ? { groupId } : {}),
        },
      });
    } catch {
      setErrorMessage('Could not open the offline sample. Please try loading the sample receipt again.');
    } finally {
      setIsBusy(false);
    }
  };

  const continueWithCapturedPhoto = async () => {
    if (!receipt) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const persistedReceiptUri = await persistReceiptImage(receipt.compressedCacheUri);
      const billDraft = toBillDraft(createOfflineReceiptSample(), groupId, persistedReceiptUri);
      router.push({
        pathname: '/review',
        params: {
          persistedUri: persistedReceiptUri,
          billDraft: JSON.stringify(billDraft),
          ...(groupId ? { groupId } : {}),
        },
      });
    } catch {
      setErrorMessage('The captured photo could not be saved locally. Retry OCR or continue with the offline sample.');
    } finally {
      setIsBusy(false);
    }
  };

  const permissionName = permissionIssue?.source === 'camera' ? 'camera' : 'photo library';
  const permissionMessage = permissionIssue?.canAskAgain
    ? `Access to your ${permissionName} was denied. Allow it in Settings, or load a sample receipt instead.`
    : `Access to your ${permissionName} is turned off. Open Settings to enable it, or load a sample receipt instead.`;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.navigationRow}>
          <Pressable accessibilityRole="button" onPress={handleBack} style={styles.backButton}>
            <Ionicons name="arrow-back" size={20} color="#26262C" />
            <Text style={styles.backLabel}>Back</Text>
          </Pressable>
          <Text style={styles.stepLabel}>NEW RECEIPT</Text>
        </View>

        <Text style={styles.pageTitle}>Add a receipt</Text>
        <Text style={styles.pageSubtitle}>Take a photo or choose a clear image of your receipt.</Text>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            disabled={isBusy}
            onPress={() => void pickReceipt('camera')}
            style={[styles.primaryAction, isBusy && styles.disabledAction]}
          >
            <Ionicons name="camera-outline" size={20} color="#fff" />
            <Text style={styles.primaryActionText}>Take Receipt Photo</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={isBusy}
            onPress={() => void pickReceipt('gallery')}
            style={[styles.secondaryAction, isBusy && styles.disabledAction]}
          >
            <Ionicons name="images-outline" size={20} color="#176B45" />
            <Text style={styles.secondaryActionText}>Choose from Gallery</Text>
          </Pressable>
        </View>

        {permissionIssue && (
          <View style={styles.permissionCard}>
            <View style={styles.permissionHeading}>
              <Ionicons name="lock-closed-outline" size={19} color="#B45309" />
              <Text style={styles.permissionTitle}>Permission needed</Text>
            </View>
            <Text style={styles.permissionBody}>{permissionMessage}</Text>
            <View style={styles.permissionActions}>
              <Pressable accessibilityRole="button" onPress={() => void openSettings()} style={styles.settingsButton}>
                <Text style={styles.settingsButtonText}>Open Settings</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => void loadSampleReceipt()} style={styles.sampleButton}>
                <Text style={styles.sampleButtonText}>Load Sample Receipt</Text>
              </Pressable>
            </View>
          </View>
        )}

        {errorMessage && (
          <View style={styles.errorCard}>
            <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
            <View style={styles.errorCopy}>
              <Text style={styles.errorText}>{errorMessage}</Text>
              {parsingStage === 'failed' && receipt && (
                <View style={styles.errorActions}>
                  <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => void parseAndContinue()} style={styles.retryButton}>
                    <Text style={styles.retryButtonText}>Retry OCR</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => void continueWithCapturedPhoto()} style={styles.offlineButton}>
                    <Text style={styles.offlineButtonText}>Continue with Captured Photo</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => void continueWithOfflineSample()} style={styles.offlineButton}>
                    <Text style={styles.offlineButtonText}>Continue with Offline Sample Receipt</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        )}

        <View style={styles.previewCard}>
          <View style={styles.previewHeading}>
            <Text style={styles.previewTitle}>Receipt Preview</Text>
            {receipt && <Text style={styles.previewSource}>{receipt.sourceLabel}</Text>}
          </View>
          {receipt ? (
            <Image source={{ uri: receipt.compressedCacheUri }} style={styles.previewImage} resizeMode="contain" />
          ) : (
            <View style={styles.emptyPreview}>
              <Ionicons name="receipt-outline" size={30} color="#90909A" />
              <Text style={styles.emptyPreviewText}>Your selected receipt will appear here.</Text>
            </View>
          )}
          {receipt && (
            <Text style={styles.temporaryNote}>
              Compressed from a temporary picker cache URI. It is copied to app storage when you continue.
            </Text>
          )}
        </View>

        {parsingStage !== 'idle' && (
          <View style={styles.parsingCard}>
            {PARSE_STEPS.map((step) => {
              const complete = completedStages.includes(step.key);
              const active = step.key === parsingStage;
              const failedRow = parsingStage === 'failed' && step.key === 'verified';
              const label = failedRow ? 'Failed' : step.label;
              return (
                <View key={step.key} style={styles.parsingStep}>
                  <Text style={[styles.parsingStepText, complete && styles.parsingComplete, active && styles.parsingActive, failedRow && styles.parsingFailed]}>
                    {complete ? '✓ ' : active ? '• ' : '○ '}{label}
                  </Text>
                  {active && isBusy && <ActivityIndicator color="#176B45" size="small" />}
                </View>
              );
            })}
          </View>
        )}

        {isBusy && parsingStage === 'idle' && (
          <View style={styles.progressRow}>
            <ActivityIndicator color="#176B45" />
            <Text style={styles.progressText}>Preparing receipt…</Text>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          disabled={!receipt || isBusy}
          onPress={() => void parseAndContinue()}
          style={[styles.continueButton, (!receipt || isBusy) && styles.disabledAction]}
        >
          <Text style={styles.continueButtonText}>Continue to Parse</Text>
          <Ionicons name="arrow-forward" size={18} color="#fff" />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  content: { paddingHorizontal: 22, paddingTop: 10, paddingBottom: 32 },
  navigationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  backButton: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 8, paddingRight: 10 },
  backLabel: { color: '#303038', fontSize: 14, fontWeight: '600' },
  stepLabel: { color: '#777780', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  pageTitle: { color: '#17171B', fontSize: 27, fontWeight: '700', letterSpacing: -0.4 },
  pageSubtitle: { color: '#777780', fontSize: 14, lineHeight: 20, marginTop: 5, marginBottom: 21 },
  actions: { gap: 10, marginBottom: 16 },
  primaryAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, minHeight: 52, borderRadius: 16, backgroundColor: '#176B45' },
  primaryActionText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  secondaryAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, minHeight: 50, borderRadius: 16, backgroundColor: '#E8F4ED' },
  secondaryActionText: { color: '#176B45', fontSize: 14, fontWeight: '700' },
  disabledAction: { opacity: 0.55 },
  permissionCard: { backgroundColor: '#FFF7E8', borderColor: '#F4D7A8', borderWidth: 1, borderRadius: 16, padding: 15, marginBottom: 16 },
  permissionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  permissionTitle: { color: '#82420A', fontSize: 14, fontWeight: '700' },
  permissionBody: { color: '#68451F', fontSize: 12, lineHeight: 18, marginTop: 8 },
  permissionActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 9, marginTop: 12 },
  settingsButton: { borderRadius: 17, backgroundColor: '#8C4A0A', paddingHorizontal: 13, paddingVertical: 9 },
  settingsButtonText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  sampleButton: { paddingHorizontal: 5, paddingVertical: 9 },
  sampleButtonText: { color: '#176B45', fontSize: 12, fontWeight: '700' },
  errorCard: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#FEF3F2', borderRadius: 12, padding: 12, marginBottom: 14 },
  errorCopy: { flex: 1 },
  errorText: { color: '#8F1D16', fontSize: 12, lineHeight: 17 },
  errorActions: { alignItems: 'flex-start', gap: 8, marginTop: 10 },
  retryButton: { backgroundColor: '#176B45', borderRadius: 15, paddingHorizontal: 12, paddingVertical: 8 },
  retryButtonText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  offlineButton: { paddingVertical: 3 },
  offlineButtonText: { color: '#176B45', fontSize: 12, fontWeight: '700' },
  parsingCard: { backgroundColor: '#F5F5F7', borderRadius: 12, gap: 8, marginBottom: 14, padding: 12 },
  parsingStep: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  parsingStepText: { color: '#85858E', fontSize: 12 },
  parsingComplete: { color: '#176B45', fontWeight: '600' },
  parsingActive: { color: '#303038', fontWeight: '700' },
  parsingFailed: { color: '#A93227', fontWeight: '700' },
  previewCard: { backgroundColor: '#f5f5f7', borderRadius: 16, padding: 16, marginBottom: 17 },
  previewHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 },
  previewTitle: { color: '#202027', fontSize: 15, fontWeight: '700' },
  previewSource: { color: '#777780', fontSize: 11 },
  previewImage: { width: '100%', height: 270, borderRadius: 10, backgroundColor: '#fff' },
  emptyPreview: { height: 200, alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 10, backgroundColor: '#fff' },
  emptyPreviewText: { color: '#777780', fontSize: 12 },
  temporaryNote: { color: '#777780', fontSize: 11, lineHeight: 16, marginTop: 10 },
  progressRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9, marginVertical: 4 },
  progressText: { color: '#65656D', fontSize: 12 },
  continueButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, minHeight: 52, borderRadius: 16, backgroundColor: '#176B45' },
  continueButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});

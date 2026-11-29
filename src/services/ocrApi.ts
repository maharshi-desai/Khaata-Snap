import * as FileSystem from 'expo-file-system/legacy';
import type { ReceiptCharges, ReceiptItem } from '../types/receipt';

export interface ParsedReceipt {
  title: string;
  items: ReceiptItem[];
  charges: ReceiptCharges;
  grandTotalPaise: number;
  source?: 'gemini' | 'openai' | 'fallback';
}

export type OcrProgressStage = 'uploading' | 'extracting';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:3000';

function isParsedReceipt(value: unknown): value is ParsedReceipt {
  if (typeof value !== 'object' || value === null) return false;
  const receipt = value as Partial<ParsedReceipt>;
  return typeof receipt.title === 'string'
    && Array.isArray(receipt.items)
    && receipt.items.every((item) => typeof item.id === 'string' && typeof item.name === 'string'
      && Number.isFinite(item.quantity) && Number.isSafeInteger(item.unitPricePaise)
      && Number.isSafeInteger(item.totalPricePaise) && Array.isArray(item.assignedMemberIds))
    && !!receipt.charges
    && [receipt.charges.taxPaise, receipt.charges.deliveryOrPackagingPaise, receipt.charges.discountPaise]
      .every((amount) => Number.isSafeInteger(amount))
    && Number.isSafeInteger(receipt.grandTotalPaise);
}

/** Parses an image through the local API, aborting the full request after 10 seconds. */
export async function parseReceiptImage(
  imageUri: string,
  onStage?: (stage: OcrProgressStage) => void,
): Promise<ParsedReceipt> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const imageBase64 = await FileSystem.readAsStringAsync(imageUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (controller.signal.aborted) throw new Error('OCR request timed out after 10 seconds.');
    onStage?.('uploading');
    const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/api/parse-receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, mimeType: 'image/jpeg' }),
      signal: controller.signal,
    });
    onStage?.('extracting');
    if (!response.ok) {
      const result = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(result.error || `OCR server returned ${response.status}.`);
    }
    const result: unknown = await response.json();
    if (!isParsedReceipt(result)) throw new Error('OCR server returned incomplete receipt data.');
    return result;
  } catch (error) {
    if (controller.signal.aborted) throw new Error('OCR request timed out after 10 seconds.');
    if (error instanceof Error) {
      const detail = error.message.toLowerCase();
      if (/unknownserviceexception|cleartext|failed to connect|network request failed|network error|fetch failed/.test(detail)) {
        throw new Error('Could not reach the receipt server. Check your connection and try again, or continue with your captured photo.');
      }
      throw error;
    }
    throw new Error('Could not connect to the receipt parsing server.');
  } finally {
    clearTimeout(timeout);
  }
}

/** Local fallback shown when OCR is unavailable, with all currency stored in paise. */
export function createOfflineReceiptSample(): ParsedReceipt {
  return {
    title: 'Swiggy · Dinner order',
    items: [
      { id: 'offline-biryani', name: 'Paneer Biryani', quantity: 1, unitPricePaise: 24000, totalPricePaise: 24000, assignedMemberIds: [] },
      { id: 'offline-dosa', name: 'Masala Dosa', quantity: 1, unitPricePaise: 12000, totalPricePaise: 12000, assignedMemberIds: [] },
      { id: 'offline-lassi', name: 'Mango Lassi', quantity: 2, unitPricePaise: 6000, totalPricePaise: 12000, assignedMemberIds: [] },
    ],
    charges: { taxPaise: 2400, deliveryOrPackagingPaise: 2500, discountPaise: 5000 },
    grandTotalPaise: 47900,
    source: 'fallback',
  };
}

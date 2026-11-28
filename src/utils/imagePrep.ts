import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

async function ensureLocalSourceUri(uri: string): Promise<string> {
  if (!uri.startsWith('http://') && !uri.startsWith('https://')) return uri;
  const cacheDirectory = FileSystem.cacheDirectory;
  if (!cacheDirectory) throw new Error('The receipt image cache is unavailable on this device.');
  const extension = uri.split('?')[0].toLowerCase().endsWith('.png') ? 'png' : 'jpg';
  const destination = `${cacheDirectory}receipt-source-${Date.now()}.${extension}`;
  return (await FileSystem.downloadAsync(uri, destination)).uri;
}

/** Compresses a picker cache URI into a temporary 1200px-wide JPEG preview. */
export async function compressReceiptImage(pickerCacheUri: string): Promise<string> {
  const localSourceUri = await ensureLocalSourceUri(pickerCacheUri);
  const context = ImageManipulator.manipulate(localSourceUri);
  const rendered = await context.resize({ width: 1200, height: null }).renderAsync();
  const compressed = await rendered.saveAsync({
    compress: 0.8,
    format: SaveFormat.JPEG,
  });
  return compressed.uri;
}

/** Copies a compressed cache image into persistent app documents storage. */
export async function persistReceiptImage(compressedCacheUri: string): Promise<string> {
  const documentDirectory = FileSystem.documentDirectory;
  if (!documentDirectory) throw new Error('Persistent receipt storage is unavailable on this device.');

  const receiptsDirectory = `${documentDirectory}receipts/`;
  const directoryInfo = await FileSystem.getInfoAsync(receiptsDirectory);
  if (!directoryInfo.exists) {
    await FileSystem.makeDirectoryAsync(receiptsDirectory, { intermediates: true });
  }

  const fileName = `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const persistedUri = `${receiptsDirectory}${fileName}`;
  await FileSystem.copyAsync({ from: compressedCacheUri, to: persistedUri });
  return persistedUri;
}

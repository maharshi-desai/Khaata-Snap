import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useKhaataStore } from '../src/store/useKhaataStore';

export default function RootLayout() {
  const { flushPersistence } = useKhaataStore();

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' || nextState === 'background') {
        void flushPersistence().catch((error: unknown) => {
          console.warn('Unable to flush KhaataSnap state on AppState change.', error);
        });
      }
    });
    return () => subscription.remove();
  }, [flushPersistence]);

  return (
    <SafeAreaProvider>
      <Stack />
    </SafeAreaProvider>
  );
}

import * as Notifications from 'expo-notifications';
import { router, Stack, usePathname, useRootNavigationState } from 'expo-router';
import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useKhaataStore } from '../src/store/useKhaataStore';
import { getGroupIdFromNotification } from '../src/utils/notifications';

let activePathname = '';
let trackedAppState: AppStateStatus | null = AppState.currentState as AppStateStatus | null;

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const groupId = notification.request.content.data?.groupId;
    const currentPath = activePathname.replace(/\/$/, '');
    const isViewingNotifiedGroup = typeof groupId === 'string'
      && currentPath === `/group/${groupId}`
      && trackedAppState === 'active';
    return {
      shouldShowBanner: !isViewingNotifiedGroup,
      shouldShowList: !isViewingNotifiedGroup,
      shouldPlaySound: !isViewingNotifiedGroup,
      shouldSetBadge: false,
    };
  },
});

export default function RootLayout() {
  const { flushPersistence } = useKhaataStore();
  const pathname = usePathname();
  const rootNavigationState = useRootNavigationState();

  useEffect(() => {
    activePathname = pathname;
  }, [pathname]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      trackedAppState = nextState;
      if (nextState === 'active' || nextState === 'background') {
        void flushPersistence().catch((error: unknown) => {
          console.warn('Unable to flush KhaataSnap state on AppState change.', error);
        });
      }
    });
    return () => subscription.remove();
  }, [flushPersistence]);

  useEffect(() => {
    if (!rootNavigationState?.key) return undefined;
    let mounted = true;
    const handledResponseIds = new Set<string>();
    const navigateFromResponse = (response: Notifications.NotificationResponse) => {
      if (!mounted) return;
      const responseId = response.notification.request.identifier;
      if (handledResponseIds.has(responseId)) return;
      handledResponseIds.add(responseId);
      const groupId = getGroupIdFromNotification(response);
      if (groupId) router.push({ pathname: '/group/[id]', params: { id: groupId } });
      void Notifications.clearLastNotificationResponseAsync().catch((error: unknown) => {
        console.warn('Unable to clear the last notification response.', error);
      });
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(navigateFromResponse);
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (mounted && response) navigateFromResponse(response);
    }).catch((error: unknown) => {
      console.warn('Unable to read the last notification response.', error);
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [rootNavigationState?.key]);

  return (
    <SafeAreaProvider>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="group/[id]" options={{ title: 'Group Ledger' }} />
        <Stack.Screen name="scan" options={{ title: 'Scan Receipt' }} />
        <Stack.Screen name="review" options={{ title: 'Review Items' }} />
        <Stack.Screen name="split" options={{ title: 'Split Bill' }} />
      </Stack>
    </SafeAreaProvider>
  );
}

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export type ReminderScheduleResult = 'scheduled' | 'permission-denied' | 'unavailable';

/** Requests permission when needed and schedules a short local settlement reminder. */
export async function scheduleSettlementReminder(
  groupId: string,
  body = 'Open your group to review the pending settlement.',
): Promise<ReminderScheduleResult> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('settlements', {
        name: 'Settlement reminders',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const currentPermission = await Notifications.getPermissionsAsync();
    const permission = currentPermission.granted
      ? currentPermission
      : await Notifications.requestPermissionsAsync();
    if (!permission.granted) return 'permission-denied';

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Time to settle up',
        body,
        data: { groupId, url: `/group/${groupId}` },
        ...(Platform.OS === 'android' ? { channelId: 'settlements' } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3 },
    });
    return 'scheduled';
  } catch {
    return 'unavailable';
  }
}

/** Reads a group route from the notification payload without trusting arbitrary URLs. */
export function getGroupIdFromNotification(response: Notifications.NotificationResponse): string | null {
  const data = response.notification.request.content.data ?? {};
  if (typeof data.groupId === 'string' && data.groupId.length > 0) return data.groupId;
  if (typeof data.url !== 'string') return null;
  const match = data.url.match(/^\/group\/([^/?#]+)\/?$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

// Clock-out reminders, scheduled on the phone so that they arrive without a connection.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL = 'clock-out';
const supported = Platform.OS !== 'web';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

let queue: Promise<unknown> = Promise.resolve();

/** Replaces all reminders with these times (none = just cancel). Resolves to false if notifications are not allowed. */
export function setReminders(times: string[]): Promise<boolean> {
  if (!supported) return Promise.resolve(true);
  // One at a time, so overlapping calls cannot leave old reminders behind.
  const result = queue.then(() => replace(times));
  queue = result.catch(() => {});
  return result;
}

async function replace(times: string[]) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.dismissAllNotificationsAsync();
  if (times.length === 0) return true;
  // Android only shows its permission dialog once a channel exists.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Clock-out reminders', importance: Notifications.AndroidImportance.HIGH });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return false;
  for (const [i, time] of times.entries()) {
    const last = i === times.length - 1;
    await Notifications.scheduleNotificationAsync({
      identifier: `clock-out-${i}`,
      content: {
        title: last ? 'Last chance to clock out' : 'Did you forget to clock out?',
        body: last ? 'Clock out within the next hour, or today counts as absent until it is corrected.' : 'You are still clocked in. Open the app to clock out.',
        sound: true,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(time), channelId: CHANNEL },
    });
  }
  return true;
}

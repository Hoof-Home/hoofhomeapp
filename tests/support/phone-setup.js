// The parts of a phone that aren't here to test with, and what they do instead: storage that forgets, notifications that
// are only counted, and a camera and photo library with one picture each.
process.env.RNTL_SKIP_AUTO_CLEANUP = 'true'; // phone.js looks at the page after a test, and then clears it away itself

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove() {} })),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setBadgeCountAsync: jest.fn(async () => true),
  setNotificationChannelAsync: jest.fn(async () => {}),
  setNotificationHandler: jest.fn(),
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

jest.mock('expo-image-picker', () => {
  const picture = (name) => ({
    canceled: false,
    assets: [{ uri: `file:///${name}.jpg`, mimeType: 'image/jpeg', base64: '/9j/4AAQ' }],
  });
  return {
    launchCameraAsync: jest.fn(async () => picture('camera')),
    launchImageLibraryAsync: jest.fn(async () => picture('library')),
    requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  };
});

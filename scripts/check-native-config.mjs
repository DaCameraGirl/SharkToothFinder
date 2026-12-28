// Verifies the permissions that the config plugins actually generate for iOS and
// Android. A plugin option can silently remove a permission another feature needs.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const json = execSync('npx expo config --type introspect --json', {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  stdio: ['ignore', 'pipe', 'ignore'],
});
const config = JSON.parse(json);
const { ios, android } = config._internal.modResults;
const plist = ios.infoPlist;
const permissions = android.manifest.manifest['uses-permission'].map((p) => p.$);
const granted = permissions
  .filter((p) => p['tools:node'] !== 'remove')
  .map((p) => p['android:name'].replace('android.permission.', ''));

const problems = [];
const check = (ok, message) => ok || problems.push(message);

for (const name of ['CAMERA', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'VIBRATE']) {
  check(granted.includes(name), `Android is missing ${name}`);
}
for (const name of [
  'RECORD_AUDIO',
  'ACCESS_BACKGROUND_LOCATION',
  'READ_EXTERNAL_STORAGE',
  'WRITE_EXTERNAL_STORAGE',
  'SYSTEM_ALERT_WINDOW',
  'USE_BIOMETRIC',
  'USE_FINGERPRINT',
  'FOREGROUND_SERVICE',
  'FOREGROUND_SERVICE_MEDIA_PLAYBACK',
]) {
  check(!granted.includes(name), `Android requests ${name}, which the app does not use`);
}
for (const key of [
  'NSCameraUsageDescription',
  'NSPhotoLibraryUsageDescription',
  'NSLocationWhenInUseUsageDescription',
]) {
  check(plist[key], `iOS is missing ${key}`);
}
for (const key of [
  'NSMicrophoneUsageDescription',
  'NSFaceIDUsageDescription',
  'NSLocationAlwaysUsageDescription',
  'NSLocationAlwaysAndWhenInUseUsageDescription',
]) {
  check(!plist[key], `iOS declares ${key}, which the app does not use`);
}
check(!plist.UIBackgroundModes?.length, `iOS declares background modes: ${plist.UIBackgroundModes}`);

// Android backs up everything by default. Rules from a plugin can silently leave the finds out of the phone's own backup.
const application = android.manifest.manifest.application[0].$;
for (const key of ['android:fullBackupContent', 'android:dataExtractionRules']) {
  check(!application[key], `Android has backup rules (${application[key]}) that may leave out the finds`);
}
check(application['android:allowBackup'] !== 'false', 'Android backup is off, so the finds are not in the backup of the phone');

// A native module that is not registered closes the app at launch.
for (const platform of ['android', 'ios']) {
  const linked = JSON.parse(
    execSync(`npx expo-modules-autolinking react-native-config --platform ${platform} --json`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  );
  check(linked.dependencies['onnxruntime-react-native'], `The detector is not registered on ${platform}`);
}

// Expo ships this module precompiled, which would ignore the patch that keeps photos and
// live frames from waiting at background priority on iPhones.
const { expo } = JSON.parse(readFileSync('package.json', 'utf8'));
check(
  expo?.autolinking?.ios?.buildFromSource?.includes('expo-image-manipulator') &&
    readFileSync('node_modules/expo-image-manipulator/ios/ImageManipulatorContext.swift', 'utf8').includes('.userInitiated'),
  'iPhone photo loading would run at background priority'
);
check(!config.experiments?.baseUrl, 'Phone builds have a web address prefix, which breaks the iOS build');

if (problems.length) {
  console.error(`Native config problems:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Native config OK. Android permissions: ${granted.join(', ')}`);

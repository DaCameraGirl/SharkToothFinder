import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@sharktoothfinder/settings_v1';

export type Sensitivity = 'fewer' | 'normal' | 'more';

export interface ScannerSettings {
  vibrate: boolean;
  sound: boolean;
  /** Off until the user turns it on. */
  saveLocation: boolean;
  sensitivity: Sensitivity;
  introSeen: boolean;
}

export const DEFAULT_SETTINGS: ScannerSettings = {
  vibrate: true,
  sound: false,
  saveLocation: false,
  sensitivity: 'normal',
  introSeen: false,
};

/** Unknown or damaged values fall back to the defaults one by one. */
export function parseSettings(raw: string | null): ScannerSettings {
  let saved: Record<string, unknown> = {};
  try {
    saved = Object(JSON.parse(raw ?? '{}')) as Record<string, unknown>;
  } catch {
    // Defaults are used.
  }
  const flag = (key: 'vibrate' | 'sound' | 'saveLocation' | 'introSeen') =>
    typeof saved[key] === 'boolean' ? saved[key] : DEFAULT_SETTINGS[key];
  return {
    vibrate: flag('vibrate'),
    sound: flag('sound'),
    saveLocation: flag('saveLocation'),
    introSeen: flag('introSeen'),
    sensitivity: ['fewer', 'normal', 'more'].includes(saved.sensitivity as string)
      ? (saved.sensitivity as Sensitivity)
      : DEFAULT_SETTINGS.sensitivity,
  };
}

export async function loadSettings(): Promise<ScannerSettings> {
  return parseSettings(await AsyncStorage.getItem(KEY).catch(() => null));
}

export async function saveSettings(settings: ScannerSettings): Promise<void> {
  // A setting that cannot be stored still applies until the app closes.
  await AsyncStorage.setItem(KEY, JSON.stringify(settings)).catch(() => undefined);
}

import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

let lastAlertMs = 0;

/**
 * Triggers optional haptic vibration and gentle audible chime when a persistent
 * shark tooth candidate locks in. Debounced to prevent rapid-fire alerts.
 */
export async function triggerCandidateAlert(options: {
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  confidence: number;
}): Promise<void> {
  const now = Date.now();
  if (now - lastAlertMs < 1800) return;
  lastAlertMs = now;

  if (options.hapticsEnabled && Platform.OS !== 'web') {
    try {
      await Haptics.notificationAsync(
        options.confidence >= 0.75
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning
      );
    } catch {
      // Ignore on unsupported devices
    }
  } else if (options.hapticsEnabled && Platform.OS === 'web' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(options.confidence >= 0.75 ? [35, 30, 55] : [30]);
    } catch {
      // Ignore if blocked by browser policy
    }
  }

  if (options.soundEnabled && Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(options.confidence >= 0.75 ? 880 : 660, ctx.currentTime);
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.17);
      }
    } catch {
      // AudioContext requires user gesture on some browsers
    }
  }
}

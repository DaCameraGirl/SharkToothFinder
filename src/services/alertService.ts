import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { AlertGate } from '@/services/alertGate';
import { DetectionCandidate } from '@/types/domain';

const gate = new AlertGate();
let player: AudioPlayer | null = null;

async function playChime(): Promise<void> {
  if (!player) {
    // Respects the silent switch and lets the user's own music keep playing.
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
    player = createAudioPlayer(require('../../assets/sounds/chime.wav'));
    player.volume = 0.6;
  }
  await player.seekTo(0);
  player.play();
}

async function vibrate(strong: boolean): Promise<void> {
  if (Platform.OS === 'web') {
    navigator.vibrate?.(strong ? [35, 30, 55] : [30]);
    return;
  }
  await Haptics.notificationAsync(
    strong
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Warning
  );
}

/** Alerts once for each newly confirmed track, using the channels the user enabled. */
export async function alertForCandidates(
  candidates: DetectionCandidate[],
  options: { hapticsEnabled: boolean; soundEnabled: boolean }
): Promise<void> {
  const candidate = gate.next(candidates, Date.now());
  if (!candidate) return;
  // An unsupported or blocked channel must never interrupt scanning.
  await Promise.allSettled([
    options.hapticsEnabled ? vibrate(candidate.confidence >= 0.75) : undefined,
    options.soundEnabled ? playChime() : undefined,
  ]);
}

/** Call when a new scan starts, because track numbers begin again. */
export function resetAlerts(): void {
  gate.reset();
}

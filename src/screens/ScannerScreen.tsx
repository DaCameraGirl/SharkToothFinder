import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Image,
  LayoutChangeEvent,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { LoupeModal } from '@/components/LoupeModal';
import { ScannerOverlay } from '@/components/ScannerOverlay';
import { deduplicateAcrossAdjacentPhotos } from '@/cv/crossImageMatcher';
import { NeuralToothDetector } from '@/cv/neuralDetector';
import { LIVE_FRAME_SIDE } from '@/cv/neuralGeometry';
import { ENHANCEMENT_PRESETS, enhanceFrame } from '@/cv/visualEnhancement';
import { alertForCandidates, resetAlerts } from '@/services/alertService';
import { captureLiveFrame, releaseStill } from '@/services/liveFrameSource';
import { deletePhoto, persistPhoto } from '@/services/photoStore';
import { findPosition } from '@/services/position';
import { MembershipError } from '@/services/entitlement';
import { cropImage, readImageFrame } from '@/services/pixelReader';
import { ScannerSettings, Sensitivity } from '@/services/scannerSettings';
import { loadToothModel } from '@/services/toothModel';
import { MODEL_CARD } from '@/data/modelCard';
import { COASTAL_THEME } from '@/theme/coastal';
import {
  BoundingBox,
  CollectionEntry,
  DetectionCandidate,
  DetectionResult,
  EnhancementSettings,
  GpsCoordinate,
  ImageFrame,
  TiledScanResult,
} from '@/types/domain';

/** Longest side analyzed live: twice what the detector reads at once, so it can look closer at the middle. */
const LIVE_MAX_DIM = LIVE_FRAME_SIDE;
/** Rest between live frames, which bounds heat and battery use. */
const LIVE_REST_MS = Platform.OS === 'web' ? 200 : 350;
/** Phones analyze photos at this longest side; browsers use full resolution. */
const PHOTO_MAX_DIM = Platform.OS === 'web' ? undefined : 1600;
/** Consecutive camera failures tolerated before scanning pauses. */
const MAX_LIVE_FAILURES = 5;

const DETECTOR_STATUS = {
  loading: 'Getting ready',
  ready: 'Ready, works offline',
  failed: 'Detector could not start',
} as const;

const SENSITIVITY: Array<{ key: Sensitivity; label: string }> = [
  { key: 'fewer', label: 'Fewer' },
  { key: 'normal', label: 'Normal' },
  { key: 'more', label: 'More' },
] as const;

interface ImportedPhotoScan {
  id: string;
  uri: string;
  label: string;
  result: TiledScanResult;
  uniqueCount: number;
  duplicateCount: number;
}

interface ScannerScreenProps {
  onAddCollectionEntry: (entry: CollectionEntry) => Promise<void>;
  prefs: ScannerSettings;
  onChangePrefs: (change: Partial<ScannerSettings>) => void;
}

const PRESET_LABELS: Array<{ key: EnhancementSettings['preset'] | null; label: string }> = [
  { key: null, label: 'Auto' },
  { key: 'bright_sun', label: 'Bright Sun' },
  { key: 'wet_surf', label: 'Wet Surf' },
  { key: 'shell_bed', label: 'Shell Bed' },
  { key: 'overcast', label: 'Overcast' },
];

/** Starting point for manual glare and exposure changes made from Auto. */
const NO_ENHANCEMENT: EnhancementSettings = {
  adaptiveContrast: 0,
  glareReduction: 0,
  edgeBoost: 0,
  colorSeparation: 0,
  exposureBias: 0,
  preset: 'overcast',
};

function prepareFrame(frame: ImageFrame, settings: EnhancementSettings | null): ImageFrame {
  return settings ? { ...enhanceFrame(frame, settings).enhanced, timestampMs: frame.timestampMs } : frame;
}

function padRegion(box: BoundingBox, padding = 0.35): BoundingBox {
  const x = Math.max(0, box.x - box.width * padding);
  const y = Math.max(0, box.y - box.height * padding);
  return {
    x,
    y,
    width: Math.min(1 - x, box.width * (1 + padding * 2)),
    height: Math.min(1 - y, box.height * (1 + padding * 2)),
  };
}

function describeCount(count: number): string {
  if (count === 0) return 'No likely teeth found. Small or partly buried teeth can be missed.';
  return count === 1
    ? '1 possible tooth. Tap the box to check it.'
    : `${count} possible teeth. Tap a box to check it.`;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

async function readLocation(): Promise<GpsCoordinate | null> {
  const position = await findPosition();
  if (typeof position === 'string') return null;
  return {
    latitude: position.latitude,
    longitude: position.longitude,
    accuracyMeters: position.accuracy ?? null,
    capturedAtIso: new Date().toISOString(),
  };
}

export const ScannerScreen: React.FC<ScannerScreenProps> = ({
  onAddCollectionEntry,
  prefs,
  onChangePrefs,
}) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [detector] = useState(() => new NeuralToothDetector(loadToothModel));
  const cameraRef = useRef<CameraView | null>(null);
  /** Still behind the boxes currently shown over the live preview. */
  const liveStillRef = useRef<string | null>(null);
  /** The camera takes one picture at a time, so captures wait on this. */
  const cameraBusyRef = useRef<Promise<unknown>>(Promise.resolve());
  /** Increased to abandon a photo scan that is no longer wanted. */
  const scanTokenRef = useRef(0);

  const [detectorState, setDetectorState] = useState<keyof typeof DETECTOR_STATUS>('loading');
  const [isScanning, setIsScanning] = useState(false);
  const [appActive, setAppActive] = useState(true);
  const [settings, setSettings] = useState<EnhancementSettings | null>(null);
  const minConfidence: number = MODEL_CARD.sensitivity[prefs.sensitivity];
  const { vibrate: hapticsEnabled, sound: soundEnabled, saveLocation: gpsEnabled } = prefs;
  const [showControls, setShowControls] = useState(false);
  const [cameraZoom, setCameraZoom] = useState(0);
  const [previewMirrored, setPreviewMirrored] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [staticPhotoUri, setStaticPhotoUri] = useState<string | null>(null);
  const [importedBatch, setImportedBatch] = useState<ImportedPhotoScan[]>([]);
  const [activeBatchIndex, setActiveBatchIndex] = useState(0);
  const [detectionResult, setDetectionResult] = useState<DetectionResult | null>(null);
  const [selectedCandidate, setSelectedCandidate] =
    useState<DetectionCandidate | null>(null);
  const [saving, setSaving] = useState(false);
  /** Set at once, because a second tap can arrive before the button is redrawn. */
  const savingRef = useRef(false);
  const [magnifiedCropUri, setMagnifiedCropUri] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [statusMessage, setStatusMessage] = useState(
    'Tap Start Scan, or open a photo you already took.'
  );

  // Loading takes a moment, so it starts before the first scan.
  useEffect(() => {
    let mounted = true;
    loadToothModel()
      .then(() => mounted && setDetectorState('ready'))
      .catch(() => mounted && setDetectorState('failed'));
    return () => {
      mounted = false;
    };
  }, []);

  const onViewportLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setViewport({ width, height });
  };

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) =>
      setAppActive(state === 'active')
    );
    return () => {
      sub.remove();
      scanTokenRef.current++;
      if (liveStillRef.current) releaseStill(liveStillRef.current);
      liveStillRef.current = null;
    };
  }, []);

  // Live loop: each frame is requested only after the previous one is finished.
  useEffect(() => {
    if (!isScanning || staticPhotoUri || !appActive || !permission?.granted) return;
    let stopped = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const step = async () => {
      try {
        const capture = captureLiveFrame(cameraRef.current, LIVE_MAX_DIM);
        cameraBusyRef.current = capture.catch(() => undefined);
        const live = await capture;
        if (stopped) {
          if (live) releaseStill(live.stillUri);
          return;
        }
        if (live) {
          const res = await detector.detectLive(prepareFrame(live.frame, settings), { minConfidence });
          if (stopped) {
            releaseStill(live.stillUri);
            return;
          }
          if (liveStillRef.current) releaseStill(liveStillRef.current);
          liveStillRef.current = live.stillUri;
          setPreviewMirrored(live.mirrored);
          setDetectionResult(res);
          void alertForCandidates(res.candidates, { hapticsEnabled, soundEnabled });
        }
        failures = 0;
      } catch (error) {
        failures++;
        if (!stopped && failures >= MAX_LIVE_FAILURES) {
          setIsScanning(false);
          setStatusMessage(`Scanning stopped. ${errorText(error, 'The camera did not respond.')}`);
          return;
        }
      }
      if (!stopped) timer = setTimeout(() => void step(), LIVE_REST_MS);
    };
    void step();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [
    isScanning,
    staticPhotoUri,
    appActive,
    permission?.granted,
    settings,
    minConfidence,
    hapticsEnabled,
    soundEnabled,
    detector,
  ]);

  const clearResults = () => {
    scanTokenRef.current++;
    setImportedBatch([]);
    setActiveBatchIndex(0);
    setDetectionResult(null);
    detector.resetTracker();
    resetAlerts();
  };

  const showLiveCamera = () => {
    clearResults();
    setStaticPhotoUri(null);
  };

  const analyzePhotos = async (photos: Array<{ uri: string; label: string }>) => {
    setIsScanning(false);
    clearResults();
    const token = scanTokenRef.current;
    const isCancelled = () => scanTokenRef.current !== token;
    setStaticPhotoUri(photos[0]!.uri);

    const scanned: ImportedPhotoScan[] = [];
    const failed: string[] = [];
    let problem = '';
    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i]!;
      const prefix = photos.length > 1 ? `Photo ${i + 1} of ${photos.length}: ` : '';
      setStatusMessage(`${prefix}opening...`);
      try {
        const frame = await readImageFrame(photo.uri, PHOTO_MAX_DIM);
        const result = await detector.scanPhoto(prepareFrame(frame, settings), {
          minConfidence,
          isCancelled,
          onProgress: (p) =>
            setStatusMessage(`${prefix}analyzing ${Math.round(p * 100)}%`),
        });
        if (!result) return;
        scanned.push({
          id: `batch_${i}_${Date.now()}`,
          uri: photo.uri,
          label: photo.label,
          result,
          uniqueCount: result.candidates.length,
          duplicateCount: 0,
        });
      } catch (error) {
        if (isCancelled()) return;
        failed.push(photo.label);
        problem = errorText(error, problem);
      }
    }

    const failedNote = failed.length > 0 ? ` Could not open: ${failed.join(', ')}.` : '';
    if (scanned.length === 0) {
      setStatusMessage(`No photo could be analyzed. ${problem}`);
      return;
    }

    const first = scanned[0]!;
    if (scanned.length > 1) {
      const dedup = deduplicateAcrossAdjacentPhotos(
        scanned.map((item) => ({
          photoId: item.id,
          frameWidth: item.result.frameWidth,
          frameHeight: item.result.frameHeight,
          candidates: item.result.candidates,
        }))
      );
      for (const item of scanned) {
        const unique = dedup.uniqueCandidates.filter((u) => u.photoId === item.id);
        const dups = dedup.suppressedDuplicates.filter((d) => d.photoId === item.id);
        item.uniqueCount = unique.length;
        item.duplicateCount = dups.length;
        item.result = {
          ...item.result,
          candidates: [...unique, ...dups].map((c) => c.candidate),
        };
      }
      setStatusMessage(
        `${scanned.length} photos: ${describeCount(dedup.uniqueCandidates.length)}${
          dedup.suppressedDuplicates.length ? ` ${dedup.suppressedDuplicates.length} seen in two photos.` : ''
        }${failedNote}`
      );
    } else {
      setStatusMessage(
        `${describeCount(first.result.candidates.length)}${failedNote}`
      );
    }
    setImportedBatch(scanned);
    setStaticPhotoUri(first.uri);
    setDetectionResult(first.result);
  };

  const handlePickPhoto = async () => {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        quality: 1,
      });
      if (picked.canceled || picked.assets.length === 0) return;
      await analyzePhotos(
        picked.assets.map((asset, i) => ({
          uri: asset.uri,
          label: asset.fileName ?? `Photo ${i + 1}`,
        }))
      );
    } catch (error) {
      setStatusMessage(errorText(error, 'Your photos could not be opened.'));
    }
  };

  const handleCapture = async () => {
    setIsScanning(false);
    setStatusMessage('Hold still...');
    try {
      await cameraBusyRef.current;
      const uri =
        Platform.OS === 'web'
          ? (await captureLiveFrame(null, LIVE_MAX_DIM))?.stillUri
          : (await cameraRef.current?.takePictureAsync({ quality: 0.95, exif: false }))?.uri;
      if (!uri) {
        setStatusMessage('The camera is not ready yet. Try again in a moment.');
        return;
      }
      await analyzePhotos([{ uri, label: 'Captured photo' }]);
    } catch (error) {
      setStatusMessage(errorText(error, 'The photo could not be taken.'));
    }
  };

  const reanalyzeStaticPhoto = async (
    nextSettings: EnhancementSettings | null,
    nextMinConfidence = minConfidence
  ) => {
    if (!staticPhotoUri) return;
    const token = ++scanTokenRef.current;
    const batchIndex = activeBatchIndex;
    try {
      const frame = await readImageFrame(staticPhotoUri, PHOTO_MAX_DIM);
      const result = await detector.scanPhoto(prepareFrame(frame, nextSettings), {
        minConfidence: nextMinConfidence,
        isCancelled: () => scanTokenRef.current !== token,
        onProgress: (p) => setStatusMessage(`Analyzing ${Math.round(p * 100)}%`),
      });
      if (!result) return;
      setImportedBatch((prev) =>
        prev.map((item, idx) =>
          idx === batchIndex
            ? { ...item, result, uniqueCount: result.candidates.length, duplicateCount: 0 }
            : item
        )
      );
      setDetectionResult(result);
      setStatusMessage(describeCount(result.candidates.length));
    } catch (error) {
      setStatusMessage(errorText(error, 'This photo could not be analyzed.'));
    }
  };

  const applySettings = (next: EnhancementSettings | null) => {
    setSettings(next);
    void reanalyzeStaticPhoto(next);
  };

  const tuned = settings ?? NO_ENHANCEMENT;
  const adjust = (key: 'glareReduction' | 'exposureBias', delta: number, min: number) =>
    applySettings({
      ...tuned,
      [key]: Math.max(min, Math.min(1, Number((tuned[key] + delta).toFixed(2)))),
    });

  const handleSelectCandidate = (cand: DetectionCandidate) => {
    setSelectedCandidate(cand);
    setMagnifiedCropUri(null);
    let source = staticPhotoUri;
    if (!source && liveStillRef.current) {
      // Freeze on the exact image the box was measured from
      source = liveStillRef.current;
      liveStillRef.current = null;
      setIsScanning(false);
      setStaticPhotoUri(source);
      setStatusMessage('Scan paused on this find.');
    }
    if (source) {
      cropImage(source, padRegion(cand.normalizedBbox), 512)
        .then(setMagnifiedCropUri)
        .catch(() => setMagnifiedCropUri(null));
    }
  };

  const handleToggleScan = async () => {
    if (isScanning) {
      setIsScanning(false);
      setStatusMessage('Scan paused.');
      return;
    }
    if (!permission?.granted) {
      const response = await requestPermission();
      if (!response.granted) {
        setStatusMessage('Camera access is off. You can still analyze photos.');
        return;
      }
    }
    showLiveCamera();
    setIsScanning(true);
    setStatusMessage('Scanning the surface. Move slowly, 15 to 30 cm above the sand.');
  };

  const handleSaveToCollection = async (cand: DetectionCandidate) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    // Another find may have been opened while this one was being saved.
    const closeSaved = () => setSelectedCandidate((open) => (open === cand ? null : open));
    const id = `find_${Date.now()}`;
    let savedPhoto: string | null = null;
    try {
      const location = gpsEnabled ? await readLocation() : null;
      const photoUri = staticPhotoUri ? await persistPhoto(staticPhotoUri, id) : null;
      savedPhoto = photoUri;
      const topSpecies = cand.speciesCandidates[0];
      const now = new Date().toISOString();
      const entry: CollectionEntry = {
        id,
        createdAtIso: now,
        updatedAtIso: now,
        title: `Find from ${new Date().toLocaleDateString()}`,
        speciesId: null, // The user confirms a species; the app only suggests comparisons.
        speciesName: topSpecies ? `Unconfirmed, compare with ${topSpecies.commonName}` : 'Not identified',
        confidence: cand.confidence,
        uncertainty: cand.uncertainty,
        exposureState: cand.exposureState,
        morphometrics: cand.hasMeasurements === false ? null : cand.morphometrics,
        notes: '',
        photoUri,
        location,
        beachZone: null,
        estimatedLengthMm: null,
        verifiedByUser: false,
      };
      await onAddCollectionEntry(entry);
      closeSaved();
      setStatusMessage(
        `Saved "${entry.title}" to your finds.${
          gpsEnabled && !location ? ' Location was not available.' : ''
        }`
      );
    } catch (error) {
      closeSaved();
      if (error instanceof MembershipError && savedPhoto) deletePhoto(savedPhoto);
      setStatusMessage(
        error instanceof MembershipError ? error.message : 'This find could not be saved. Check free storage and try again.'
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const candidates = detectionResult?.candidates ?? [];
  const cameraVisible = Boolean(permission?.granted) && !staticPhotoUri;
  const mustOpenSettings = Boolean(
    permission && !permission.granted && !permission.canAskAgain && Platform.OS !== 'web'
  );

  return (
    <View style={styles.container}>
      {/* Top Status Strip */}
      <View style={styles.topBar}>
        <View style={styles.statusPill}>
          <View style={[styles.statusDot, detectorState === 'ready' && styles.statusDotActive]} />
          <Text style={styles.statusPillText}>
            {DETECTOR_STATUS[detectorState]}
          </Text>
        </View>
        {staticPhotoUri ? (
          <Pressable
            style={styles.clearPhotoBtn}
            accessibilityRole="button"
            onPress={() => {
              showLiveCamera();
              setStatusMessage('Returned to live camera viewfinder.');
            }}
          >
            <Text style={styles.clearPhotoText}>Live Cam</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Camera / Photo Viewfinder */}
      <View style={styles.viewfinder} onLayout={onViewportLayout}>
        {staticPhotoUri ? (
          <Image
            source={{ uri: staticPhotoUri }}
            style={StyleSheet.absoluteFill}
            resizeMode="contain"
          />
        ) : permission?.granted ? (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing="back"
            active={appActive}
            animateShutter={false}
            zoom={cameraZoom}
            enableTorch={torchOn}
            onMountError={() => {
              setIsScanning(false);
              setStatusMessage('The camera could not start. Close other camera apps and try again.');
            }}
          />
        ) : (
          <View style={styles.permissionBox}>
            <Text style={styles.permissionTitle}>Turn on the camera</Text>
            <Text style={styles.permissionBody}>
              {mustOpenSettings
                ? 'Camera access is turned off for this app. You can turn it on in Settings, or load a beach photograph instead.'
                : 'The scanner needs your camera. Pictures are examined on this device and are not sent anywhere. You can also open a photo you already took.'}
            </Text>
            <Pressable
              style={styles.grantBtn}
              accessibilityRole="button"
              onPress={() =>
                void (mustOpenSettings ? Linking.openSettings() : requestPermission())
              }
            >
              <Text style={styles.grantBtnText}>
                {mustOpenSettings ? 'Open Settings' : 'Enable Camera'}
              </Text>
            </Pressable>
          </View>
        )}

        {cameraVisible || staticPhotoUri ? (
          <ScannerOverlay
            candidates={candidates}
            selectedCandidateId={selectedCandidate?.id ?? null}
            onSelectCandidate={handleSelectCandidate}
            containerWidth={viewport.width}
            containerHeight={viewport.height}
            imageSize={{
              width: detectionResult?.frameWidth ?? 0,
              height: detectionResult?.frameHeight ?? 0,
            }}
            fit={staticPhotoUri ? 'contain' : 'cover'}
            mirrored={!staticPhotoUri && previewMirrored}
            showAim={!staticPhotoUri}
          />
        ) : null}

        {cameraVisible ? (
          <View style={styles.cameraControls}>
            <CameraButton
              label="+"
              hint="Zoom in"
              onPress={() => setCameraZoom((z) => Math.min(1, Number((z + 0.05).toFixed(2))))}
            />
            <CameraButton
              label="-"
              hint="Zoom out"
              onPress={() => setCameraZoom((z) => Math.max(0, Number((z - 0.05).toFixed(2))))}
            />
            {Platform.OS !== 'web' ? (
              <CameraButton
                label={torchOn ? 'Light on' : 'Light'}
                hint={torchOn ? 'Turn light off' : 'Turn light on'}
                active={torchOn}
                onPress={() => setTorchOn((on) => !on)}
              />
            ) : null}
            <CameraButton label="Snap" hint="Take a photo and analyze it" onPress={() => void handleCapture()} />
          </View>
        ) : null}

        {/* Surface-only honest reminder */}
        <View style={styles.surfaceNotice} pointerEvents="none">
          <Text
            style={styles.surfaceNoticeText}
            numberOfLines={2}
            accessibilityLiveRegion="polite"
          >
            {statusMessage}
          </Text>
        </View>
      </View>

      {/* Expandable Coastal Enhancement & Alert Drawer */}
      {showControls ? (
        <ScrollView style={styles.controlsDrawer} contentContainerStyle={styles.drawerContent}>
          <Stepper
            label={`Reduce glare (${Math.round(tuned.glareReduction * 100)}%)`}
            name="glare reduction"
            onDecrease={() => adjust('glareReduction', -0.15, 0)}
            onIncrease={() => adjust('glareReduction', 0.15, 0)}
          />
          <Stepper
            label={`Brightness (${tuned.exposureBias >= 0 ? '+' : ''}${tuned.exposureBias.toFixed(2)})`}
            name="exposure"
            onDecrease={() => adjust('exposureBias', -0.2, -1)}
            onIncrease={() => adjust('exposureBias', 0.2, -1)}
          />
          <View style={styles.sliderRow}>
            <Text style={styles.controlLabel}>Boxes shown</Text>
            <View style={styles.stepperGroup}>
              {SENSITIVITY.map((option) => {
                const active = option.key === prefs.sensitivity;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.sensitivityBtn, active && styles.presetChipActive]}
                    onPress={() => {
                      onChangePrefs({ sensitivity: option.key });
                      void reanalyzeStaticPhoto(settings, MODEL_CARD.sensitivity[option.key]);
                    }}
                  >
                    <Text style={[styles.presetText, active && styles.presetTextActive]}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Toggle label="Vibrate on a likely tooth" value={hapticsEnabled} onChange={(vibrate) => onChangePrefs({ vibrate })} />
          <Toggle label="Play a chime on a likely tooth" value={soundEnabled} onChange={(sound) => onChangePrefs({ sound })} />
          <Toggle label="Save location with finds" value={gpsEnabled} onChange={(saveLocation) => onChangePrefs({ saveLocation })} />
        </ScrollView>
      ) : null}

      {/* Imported Adjacent Photo Filmstrip */}
      {importedBatch.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.batchStrip}
          contentContainerStyle={styles.batchStripContent}
        >
          {importedBatch.map((item, idx) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => {
                scanTokenRef.current++;
                setActiveBatchIndex(idx);
                setStaticPhotoUri(item.uri);
                setDetectionResult(item.result);
                setStatusMessage(
                  `${item.label}: ${describeCount(item.result.candidates.length)}`
                );
              }}
              style={[styles.batchChip, idx === activeBatchIndex && styles.batchChipActive]}
            >
              <Text
                style={[
                  styles.batchChipText,
                  idx === activeBatchIndex && styles.batchChipTextActive,
                ]}
              >
                {item.label} ({item.uniqueCount})
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {/* One-Handed Coastal Dock */}
      <View style={styles.dock}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.presetRow}
        >
          {PRESET_LABELS.map((p) => (
            <Pressable
              key={p.label}
              accessibilityRole="button"
              accessibilityState={{ selected: (settings?.preset ?? null) === p.key }}
              onPress={() => applySettings(p.key && ENHANCEMENT_PRESETS[p.key])}
              style={[styles.presetChip, (settings?.preset ?? null) === p.key && styles.presetChipActive]}
            >
              <Text
                style={[
                  styles.presetText,
                  (settings?.preset ?? null) === p.key && styles.presetTextActive,
                ]}
              >
                {p.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.actionRow}>
          <Pressable
            style={styles.secondaryBtn}
            accessibilityRole="button"
            onPress={() => void handlePickPhoto()}
          >
            <Text style={styles.secondaryBtnText}>Photo</Text>
          </Pressable>

          <Pressable
            style={[styles.primaryScanBtn, isScanning && styles.primaryScanBtnActive]}
            accessibilityRole="button"
            onPress={() => void handleToggleScan()}
          >
            <Text style={styles.primaryScanText}>
              {isScanning ? 'Pause Scan' : 'Start Scan'}
            </Text>
          </Pressable>

          <Pressable
            style={styles.secondaryBtn}
            accessibilityRole="button"
            onPress={() => setShowControls((prev) => !prev)}
          >
            <Text style={styles.secondaryBtnText}>{showControls ? 'Hide' : 'Tune'}</Text>
          </Pressable>
        </View>
      </View>

      <LoupeModal
        candidate={selectedCandidate}
        sourceImageUri={staticPhotoUri}
        magnifiedCropUri={magnifiedCropUri}
        zoomLevel={zoomLevel}
        onChangeZoom={setZoomLevel}
        onClose={() => {
          setSelectedCandidate(null);
          setMagnifiedCropUri(null);
        }}
        saving={saving}
        onSaveToCollection={handleSaveToCollection}
      />
    </View>
  );
};

const CameraButton: React.FC<{
  label: string;
  hint: string;
  active?: boolean;
  onPress: () => void;
}> = ({ label, hint, active, onPress }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={hint}
    onPress={onPress}
    style={[styles.cameraBtn, active && styles.cameraBtnActive]}
  >
    <Text style={styles.cameraBtnText}>{label}</Text>
  </Pressable>
);

const Stepper: React.FC<{
  label: string;
  name: string;
  onDecrease: () => void;
  onIncrease: () => void;
}> = ({ label, name, onDecrease, onIncrease }) => (
  <View style={styles.sliderRow}>
    <Text style={styles.controlLabel}>{label}</Text>
    <View style={styles.stepperGroup}>
      <Pressable
        style={styles.stepperBtn}
        accessibilityRole="button"
        accessibilityLabel={`Decrease ${name}`}
        onPress={onDecrease}
      >
        <Text style={styles.stepperText}>-</Text>
      </Pressable>
      <Pressable
        style={styles.stepperBtn}
        accessibilityRole="button"
        accessibilityLabel={`Increase ${name}`}
        onPress={onIncrease}
      >
        <Text style={styles.stepperText}>+</Text>
      </Pressable>
    </View>
  </View>
);

const Toggle: React.FC<{
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, value, onChange }) => (
  <View style={styles.toggleRow}>
    <Text style={styles.controlLabel}>{label}</Text>
    <Switch accessibilityLabel={label} value={value} onValueChange={onChange} />
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COASTAL_THEME.colors.abyss,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COASTAL_THEME.colors.slate,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COASTAL_THEME.colors.textSecondary,
  },
  statusDotActive: {
    backgroundColor: COASTAL_THEME.colors.seafoam,
  },
  statusPillText: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  clearPhotoBtn: {
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: COASTAL_THEME.colors.amberDim,
    borderColor: COASTAL_THEME.colors.amber,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  clearPhotoText: {
    color: COASTAL_THEME.colors.amber,
    fontSize: 12,
    fontWeight: '700',
  },
  viewfinder: {
    flex: 1,
    marginHorizontal: 10,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: COASTAL_THEME.colors.slate,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  permissionBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  permissionTitle: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
  },
  permissionBody: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 19,
  },
  grantBtn: {
    backgroundColor: COASTAL_THEME.colors.seafoam,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  grantBtnText: {
    color: COASTAL_THEME.colors.abyss,
    fontWeight: '800',
    fontSize: 14,
  },
  surfaceNotice: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: COASTAL_THEME.colors.overlayDark,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  surfaceNoticeText: {
    color: COASTAL_THEME.colors.sand,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  cameraControls: {
    position: 'absolute',
    right: 10,
    top: 10,
    gap: 8,
  },
  cameraBtn: {
    minWidth: 52,
    height: 48,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: COASTAL_THEME.colors.overlayDark,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraBtnActive: {
    borderColor: COASTAL_THEME.colors.amber,
    backgroundColor: COASTAL_THEME.colors.amberDim,
  },
  cameraBtnText: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  sensitivityBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
    backgroundColor: COASTAL_THEME.colors.tidepool,
  },
  controlsDrawer: {
    maxHeight: 230,
    marginHorizontal: 10,
    marginTop: 8,
    backgroundColor: COASTAL_THEME.colors.slate,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  drawerContent: {
    padding: 12,
    gap: 10,
  },
  sliderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  controlLabel: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  stepperGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  stepperBtn: {
    backgroundColor: COASTAL_THEME.colors.tidepool,
    width: 48,
    height: 44,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperText: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  dock: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 8,
  },
  batchStrip: {
    maxHeight: 48,
    flexGrow: 0,
    marginHorizontal: 12,
    marginTop: 6,
  },
  batchStripContent: {
    gap: 8,
    alignItems: 'center',
  },
  batchChip: {
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: COASTAL_THEME.colors.slate,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  batchChipActive: {
    backgroundColor: COASTAL_THEME.colors.amberDim,
    borderColor: COASTAL_THEME.colors.amber,
  },
  batchChipText: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  batchChipTextActive: {
    color: COASTAL_THEME.colors.amber,
  },
  presetRow: {
    gap: 8,
  },
  presetChip: {
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: COASTAL_THEME.colors.slate,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  presetChipActive: {
    backgroundColor: COASTAL_THEME.colors.seafoamDim,
    borderColor: COASTAL_THEME.colors.seafoam,
  },
  presetText: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  presetTextActive: {
    color: COASTAL_THEME.colors.seafoam,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    backgroundColor: COASTAL_THEME.colors.tidepool,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  secondaryBtnText: {
    color: COASTAL_THEME.colors.textPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
  primaryScanBtn: {
    flex: 2,
    height: 52,
    borderRadius: 16,
    backgroundColor: COASTAL_THEME.colors.seafoam,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryScanBtnActive: {
    backgroundColor: COASTAL_THEME.colors.amber,
  },
  primaryScanText: {
    color: COASTAL_THEME.colors.abyss,
    fontWeight: '900',
    fontSize: 16,
  },
});

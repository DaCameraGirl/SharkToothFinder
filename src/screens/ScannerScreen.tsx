import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  LayoutChangeEvent,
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
import * as Location from 'expo-location';
import { LoupeModal } from '@/components/LoupeModal';
import { ScannerOverlay } from '@/components/ScannerOverlay';
import { HybridSharkToothDetector } from '@/cv/hybridDetector';
import { scanFullResolutionTiled } from '@/cv/tiledScanner';
import { ENHANCEMENT_PRESETS } from '@/cv/visualEnhancement';
import { triggerCandidateAlert } from '@/services/alertService';
import {
  extractMagnifiedPatchUri,
  sampleImageUriToFrame,
  sampleWebVideoElementToFrame,
} from '@/services/frameSampler';
import { COASTAL_THEME } from '@/theme/coastal';
import {
  CollectionEntry,
  DetectionCandidate,
  DetectionResult,
  EnhancementSettings,
  GpsCoordinate,
} from '@/types/domain';

interface ScannerScreenProps {
  onAddCollectionEntry: (entry: CollectionEntry) => Promise<void>;
}

const PRESET_LABELS: Array<{ key: EnhancementSettings['preset']; label: string }> = [
  { key: 'bright_sun', label: 'Bright Sun' },
  { key: 'wet_surf', label: 'Wet Surf' },
  { key: 'shell_bed', label: 'Shell Bed' },
  { key: 'overcast', label: 'Overcast' },
];

export const ScannerScreen: React.FC<ScannerScreenProps> = ({
  onAddCollectionEntry,
}) => {
  const [permission, requestPermission] = useCameraPermissions();
  const detectorRef = useRef<HybridSharkToothDetector | null>(null);
  if (!detectorRef.current) {
    detectorRef.current = new HybridSharkToothDetector();
  }

  const [isScanning, setIsScanning] = useState(false);
  const [settings, setSettings] = useState<EnhancementSettings>(
    ENHANCEMENT_PRESETS.shell_bed
  );
  const [showControls, setShowControls] = useState(false);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const [staticPhotoUri, setStaticPhotoUri] = useState<string | null>(null);
  const [detectionResult, setDetectionResult] = useState<DetectionResult | null>(null);
  const [selectedCandidate, setSelectedCandidate] =
    useState<DetectionCandidate | null>(null);
  const [magnifiedCropUri, setMagnifiedCropUri] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState(2.5);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [statusMessage, setStatusMessage] = useState(
    'Surface-only optical scan. Tap Scan or load a beach photo.'
  );

  const onViewportLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setViewport({ width, height });
  };

  const handleDetectionOutput = useCallback(
    async (res: DetectionResult) => {
      setDetectionResult(res);
      const alertCand = res.candidates.find((c) => c.alertTriggered);
      if (alertCand) {
        await triggerCandidateAlert({
          hapticsEnabled,
          soundEnabled,
          confidence: alertCand.confidence,
        });
      }
    },
    [hapticsEnabled, soundEnabled]
  );

  // Live scanning loop for Web video feed (and periodic frame sampling)
  useEffect(() => {
    if (!isScanning || staticPhotoUri) return;

    const interval = setInterval(() => {
      if (Platform.OS === 'web') {
        const frame = sampleWebVideoElementToFrame(200);
        if (frame && detectorRef.current) {
          const res = detectorRef.current.detect(frame, settings);
          void handleDetectionOutput(res);
        }
      }
    }, 240);

    return () => clearInterval(interval);
  }, [isScanning, staticPhotoUri, settings, handleDetectionOutput]);

  const handlePickPhoto = async () => {
    const pickerRes = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    if (pickerRes.canceled || !pickerRes.assets[0]) return;

    const uri = pickerRes.assets[0].uri;
    setIsScanning(false);
    setStaticPhotoUri(uri);
    detectorRef.current?.resetTracker();

    if (Platform.OS === 'web') {
      const frame = await sampleImageUriToFrame(uri, 1280);
      if (frame) {
        const res = scanFullResolutionTiled(frame, settings, {
          tileSize: 320,
          overlap: 0.25,
        });
        await handleDetectionOutput(res);
        setStatusMessage(
          `Tiled scan (${res.tilesScanned} tiles) in ${res.processingTimeMs} ms · ${res.candidates.length} candidate(s), ${res.rejectedCount} lookalike(s) filtered.`
        );
        return;
      }
    }
    setStatusMessage(
      'Photo loaded. Tap candidates or adjust coastal enhancement controls.'
    );
  };

  const reanalyzeStaticPhoto = async (nextSettings: EnhancementSettings) => {
    if (!staticPhotoUri || Platform.OS !== 'web') return;
    const frame = await sampleImageUriToFrame(staticPhotoUri, 1280);
    if (frame) {
      const res = scanFullResolutionTiled(frame, nextSettings, {
        tileSize: 320,
        overlap: 0.25,
      });
      await handleDetectionOutput(res);
    }
  };

  const handleSelectPreset = (preset: EnhancementSettings['preset']) => {
    const next = ENHANCEMENT_PRESETS[preset];
    setSettings(next);
    void reanalyzeStaticPhoto(next);
  };

  const handleSaveToCollection = async (cand: DetectionCandidate) => {
    let location: GpsCoordinate | null = null;
    if (gpsEnabled) {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          location = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy ?? null,
            capturedAtIso: new Date().toISOString(),
          };
        }
      } catch {
        location = null;
      }
    }

    const topSpecies = cand.speciesCandidates[0];
    const now = new Date().toISOString();
    const entry: CollectionEntry = {
      id: `find_${Date.now()}`,
      createdAtIso: now,
      updatedAtIso: now,
      title: topSpecies ? topSpecies.commonName : `Candidate ${cand.trackId}`,
      speciesId: topSpecies?.speciesId ?? null,
      speciesName: topSpecies?.commonName ?? 'Unclassified Shark Tooth',
      confidence: cand.confidence,
      uncertainty: cand.uncertainty,
      exposureState: cand.exposureState,
      morphometrics: cand.morphometrics,
      notes: `Track ${cand.trackId} · Triangularity ${Math.round(
        cand.morphometrics.triangularity * 100
      )}% · Apex ${cand.morphometrics.apexAngleDeg}°`,
      photoUri: staticPhotoUri,
      location,
      beachZone: 'shell_hash',
      estimatedLengthMm: null,
      verifiedByUser: false,
    };

    await onAddCollectionEntry(entry);
    setSelectedCandidate(null);
    setStatusMessage(`Saved "${entry.title}" to your personal collection.`);
  };

  const candidates = detectionResult?.candidates ?? [];
  const modelStatus =
    detectionResult?.modelStatus ?? detectorRef.current.getModelStatus();

  return (
    <View style={styles.container}>
      {/* Top Status Strip */}
      <View style={styles.topBar}>
        <View style={styles.statusPill}>
          <View
            style={[
              styles.statusDot,
              isScanning && styles.statusDotActive,
            ]}
          />
          <Text style={styles.statusPillText}>
            {modelStatus.mode === 'trained_hybrid'
              ? 'Hybrid CV + Trained Model'
              : 'Morphometric Baseline · Offline'}
          </Text>
        </View>
        {staticPhotoUri ? (
          <Pressable
            style={styles.clearPhotoBtn}
            onPress={() => {
              setStaticPhotoUri(null);
              setDetectionResult(null);
              detectorRef.current?.resetTracker();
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
            style={StyleSheet.absoluteFill}
            facing="back"
          />
        ) : (
          <View style={styles.permissionBox}>
            <Text style={styles.permissionTitle}>Camera Access Ready</Text>
            <Text style={styles.permissionBody}>
              Grant camera permission for live beach scanning, or load a beach
              photograph for offline morphometric analysis.
            </Text>
            <Pressable style={styles.grantBtn} onPress={requestPermission}>
              <Text style={styles.grantBtnText}>Enable Camera</Text>
            </Pressable>
          </View>
        )}

        <ScannerOverlay
          candidates={candidates}
          selectedCandidateId={selectedCandidate?.id ?? null}
          onSelectCandidate={(cand) => {
            setSelectedCandidate(cand);
            setMagnifiedCropUri(null);
            if (staticPhotoUri) {
              void extractMagnifiedPatchUri(staticPhotoUri, cand.normalizedBbox).then(
                setMagnifiedCropUri
              );
            }
          }}
          containerWidth={viewport.width}
          containerHeight={viewport.height}
        />

        {/* Surface-only honest reminder */}
        <View style={styles.surfaceNotice}>
          <Text style={styles.surfaceNoticeText} numberOfLines={1}>
            {statusMessage}
          </Text>
        </View>
      </View>

      {/* Expandable Coastal Enhancement & Alert Drawer */}
      {showControls ? (
        <ScrollView style={styles.controlsDrawer} contentContainerStyle={styles.drawerContent}>
          <View style={styles.sliderRow}>
            <Text style={styles.controlLabel}>
              Glare Reduction ({Math.round(settings.glareReduction * 100)}%)
            </Text>
            <View style={styles.stepperGroup}>
              <Pressable
                style={styles.stepperBtn}
                onPress={() => {
                  const next = {
                    ...settings,
                    glareReduction: Math.max(0, Number((settings.glareReduction - 0.15).toFixed(2))),
                  };
                  setSettings(next);
                  void reanalyzeStaticPhoto(next);
                }}
              >
                <Text style={styles.stepperText}>-</Text>
              </Pressable>
              <Pressable
                style={styles.stepperBtn}
                onPress={() => {
                  const next = {
                    ...settings,
                    glareReduction: Math.min(1, Number((settings.glareReduction + 0.15).toFixed(2))),
                  };
                  setSettings(next);
                  void reanalyzeStaticPhoto(next);
                }}
              >
                <Text style={styles.stepperText}>+</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.sliderRow}>
            <Text style={styles.controlLabel}>
              Exposure Bias ({settings.exposureBias >= 0 ? '+' : ''}
              {settings.exposureBias.toFixed(2)} EV)
            </Text>
            <View style={styles.stepperGroup}>
              <Pressable
                style={styles.stepperBtn}
                onPress={() => {
                  const next = {
                    ...settings,
                    exposureBias: Math.max(-1, Number((settings.exposureBias - 0.2).toFixed(2))),
                  };
                  setSettings(next);
                  void reanalyzeStaticPhoto(next);
                }}
              >
                <Text style={styles.stepperText}>-</Text>
              </Pressable>
              <Pressable
                style={styles.stepperBtn}
                onPress={() => {
                  const next = {
                    ...settings,
                    exposureBias: Math.min(1, Number((settings.exposureBias + 0.2).toFixed(2))),
                  };
                  setSettings(next);
                  void reanalyzeStaticPhoto(next);
                }}
              >
                <Text style={styles.stepperText}>+</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.toggleRow}>
            <Text style={styles.controlLabel}>Vibration Alerts</Text>
            <Switch value={hapticsEnabled} onValueChange={setHapticsEnabled} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={styles.controlLabel}>Audible Chime Alerts</Text>
            <Switch value={soundEnabled} onValueChange={setSoundEnabled} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={styles.controlLabel}>Optional GPS Tagging</Text>
            <Switch value={gpsEnabled} onValueChange={setGpsEnabled} />
          </View>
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
              key={p.key}
              onPress={() => handleSelectPreset(p.key)}
              style={[
                styles.presetChip,
                settings.preset === p.key && styles.presetChipActive,
              ]}
            >
              <Text
                style={[
                  styles.presetText,
                  settings.preset === p.key && styles.presetTextActive,
                ]}
              >
                {p.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.actionRow}>
          <Pressable style={styles.secondaryBtn} onPress={handlePickPhoto}>
            <Text style={styles.secondaryBtnText}>Photo</Text>
          </Pressable>

          <Pressable
            style={[styles.primaryScanBtn, isScanning && styles.primaryScanBtnActive]}
            onPress={() => {
              if (staticPhotoUri) {
                setStaticPhotoUri(null);
              }
              setIsScanning((prev) => !prev);
            }}
          >
            <Text style={styles.primaryScanText}>
              {isScanning ? 'Pause Scan' : 'Start Scan'}
            </Text>
          </Pressable>

          <Pressable
            style={styles.secondaryBtn}
            onPress={() => setShowControls((prev) => !prev)}
          >
            <Text style={styles.secondaryBtnText}>
              {showControls ? 'Hide' : 'Tune'}
            </Text>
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
        onSaveToCollection={handleSaveToCollection}
      />
    </View>
  );
};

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
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  controlsDrawer: {
    maxHeight: 185,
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
    width: 36,
    height: 32,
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
  presetRow: {
    gap: 8,
  },
  presetChip: {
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

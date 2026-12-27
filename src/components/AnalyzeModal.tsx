import React, { useEffect, useMemo, useState } from 'react';
import { GestureResponderEvent, Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { MarkLines } from '@/components/MarkLines';
import { Page, pageText } from '@/components/Page';
import { Button, Chip, Field } from '@/components/ui';
import { guessInArea } from '@/services/firstGuess';
import { LandmarkKey, Landmarks, LANDMARKS, MissingPart } from '@/services/geometry';
import { SCALE_OBJECTS } from '@/services/measure';
import { resolvePhotoUri } from '@/services/photoStore';
import { readImageFrame } from '@/services/pixelReader';
import { computeRecord, measurementCautions, measurementLines, MISSING_LABELS } from '@/services/specimen';
import { COASTAL_THEME } from '@/theme/coastal';
import { ImageFrame, MeasurementRecord, Point2D, SpecimenPhoto } from '@/types/domain';

interface Props {
  photos: SpecimenPhoto[];
  /** The last measurement, to correct instead of starting over. */
  previous: MeasurementRecord | null;
  onDone: (record: MeasurementRecord) => void;
  onClose: () => void;
}

const OWN = 'own';
const ORDER = LANDMARKS.map((l) => l.key);
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const LENS = 96;
const LENS_ZOOM = 3;

/** Measures a tooth from points that can be placed, dragged and nudged on a photo. */
export const AnalyzeModal: React.FC<Props> = ({ photos, previous, onDone, onClose }) => {
  const known = previous && photos.some((p) => p.id === (previous.photoId ?? '')) ? previous : null;
  const [photoId, setPhotoId] = useState(known?.photoId ?? photos[0]!.id);
  const coin = SCALE_OBJECTS.find((o) => o.label === known?.scaleLabel);
  const [scaleKey, setScaleKey] = useState<string>(known ? (coin?.key ?? OWN) : SCALE_OBJECTS[0].key);
  const [ownMm, setOwnMm] = useState(known && !coin ? String(known.scaleMm) : '');
  const [points, setPoints] = useState<Landmarks>((known?.points as Landmarks | undefined) ?? {});
  const [active, setActive] = useState<LandmarkKey>('scaleA');
  const [missing, setMissing] = useState<string[]>(known?.missing ?? []);
  const [corrected, setCorrected] = useState(known?.correctedLengthMm ? String(known.correctedLengthMm) : '');
  /** Corners of the area for the first guess, or null when points are being placed. */
  const [area, setArea] = useState<Point2D[] | null>(null);
  const [message, setMessage] = useState('');
  const [frame, setFrame] = useState<ImageFrame | null>(null);
  const window = useWindowDimensions();

  const uri = resolvePhotoUri(photos.find((p) => p.id === photoId)!.uri)!;
  useEffect(() => {
    let live = true;
    setFrame(null);
    readImageFrame(uri, 640).then(
      (f) => live && setFrame(f),
      () => live && setMessage('This photo could not be opened.')
    );
    return () => {
      live = false;
    };
  }, [uri]);

  const aspect = frame ? frame.width / frame.height : 1;
  const width = Math.min(window.width - 32, 640, window.height * 0.42 * aspect);
  const height = width / aspect;

  const scale = SCALE_OBJECTS.find((o) => o.key === scaleKey);
  const scaleMm = scale?.mm ?? Number(ownMm.replace(',', '.'));
  const correctedMm = corrected.trim() ? Number(corrected.replace(',', '.')) : null;
  const correctedOk = correctedMm === null || (correctedMm > 0 && correctedMm <= 300);
  const record = useMemo<MeasurementRecord>(
    () => ({
      id: `m${Date.now()}`,
      atIso: new Date().toISOString(),
      photoId: photoId || null,
      aspect,
      scaleLabel: scale?.label ?? 'Own object',
      scaleMm,
      points: points as Record<string, Point2D>,
      missing,
      correctedLengthMm: correctedOk ? correctedMm : null,
    }),
    [photoId, aspect, scale, scaleMm, points, missing, correctedMm, correctedOk]
  );
  const usable = scaleMm > 0 && scaleMm <= 300;
  const result = usable && frame ? computeRecord(record) : null;
  const required = LANDMARKS.filter((l) => !l.optional && !points[l.key]);

  const at = (e: GestureResponderEvent): Point2D => ({ x: clamp(e.nativeEvent.locationX / width), y: clamp(e.nativeEvent.locationY / height) });
  const grab = (e: GestureResponderEvent) => {
    const p = at(e);
    if (area) return;
    // A touch near an existing point takes hold of it. Anywhere else places the active one.
    const near = ORDER.flatMap((key) => {
      const q = points[key];
      return q ? [{ key, d: Math.hypot((q.x - p.x) * width, (q.y - p.y) * height) }] : [];
    }).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 22) return setActive(near.key);
    setPoints((now) => ({ ...now, [active]: p }));
  };
  const drag = (e: GestureResponderEvent) => {
    if (area) return;
    const p = at(e);
    setPoints((now) => (now[active] ? { ...now, [active]: p } : now));
  };
  const drop = (e: GestureResponderEvent) => {
    if (!area) {
      const next = LANDMARKS.find((l) => !points[l.key] && l.key !== active && !l.optional);
      if (next) setActive(next.key);
      return;
    }
    const corners = [...area, at(e)];
    if (corners.length < 2) return setArea(corners);
    setArea(null);
    const guess = frame && guessInArea(frame, corners[0]!, corners[1]!);
    if (!guess) return setMessage('The tooth does not stand out enough here. Place the points yourself.');
    setPoints((now) => ({ ...now, ...guess }));
    setMessage('This is a first guess. Check every point, and drag the ones that are off.');
  };
  const nudge = (dx: number, dy: number) =>
    setPoints((now) => {
      const p = now[active];
      return p ? { ...now, [active]: { x: clamp(p.x + dx / width), y: clamp(p.y + dy / height) } } : now;
    });

  const label = LANDMARKS.find((l) => l.key === active)!.label;
  const held = points[active];
  const say = area
    ? area.length
      ? 'Now tap the opposite corner.'
      : 'Tap one corner of an area around the tooth, without the coin.'
    : held
      ? `${label}. Drag it, or use the arrows.`
      : `Tap: ${label}.`;

  return (
    <Page
      title="Analyze"
      closeLabel="Cancel"
      onClose={onClose}
      top={
        <View style={styles.top}>
          {frame ? (
            <View
              style={{ width, height }}
              accessibilityLabel="Photo to analyze"
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={grab}
              onResponderMove={drag}
              onResponderRelease={drop}
            >
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <Image source={{ uri }} style={{ width, height }} />
                <View style={StyleSheet.absoluteFill}>
                  <MarkLines points={points} width={width} height={height} active={active} />
                </View>
                {held && !area ? (
                  // Shows what the finger covers, on the side where the finger is not.
                  <View style={[styles.lens, held.x < 0.5 ? { right: 6 } : { left: 6 }]}>
                    <Image
                      source={{ uri }}
                      style={{
                        position: 'absolute',
                        width: width * LENS_ZOOM,
                        height: height * LENS_ZOOM,
                        left: LENS / 2 - held.x * width * LENS_ZOOM,
                        top: LENS / 2 - held.y * height * LENS_ZOOM,
                      }}
                    />
                    <View style={[styles.cross, { width: 1, height: LENS, left: LENS / 2 }]} />
                    <View style={[styles.cross, { height: 1, width: LENS, top: LENS / 2 }]} />
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}
          <Text style={styles.say} accessibilityLiveRegion="polite">
            {say}
          </Text>
        </View>
      }
    >
      <View style={pageText.row}>
        <Button label="←" onPress={() => nudge(-0.5, 0)} disabled={!held} />
        <Button label="→" onPress={() => nudge(0.5, 0)} disabled={!held} />
        <Button label="↑" onPress={() => nudge(0, -0.5)} disabled={!held} />
        <Button label="↓" onPress={() => nudge(0, 0.5)} disabled={!held} />
        <Button label={area ? 'Stop guessing' : 'Guess the tooth points'} onPress={() => setArea(area ? null : [])} />
      </View>
      {message ? <Text style={pageText.body}>{message}</Text> : null}

      {photos.length > 1 ? (
        <View style={pageText.row}>
          {photos.map((p, i) => (
            <Chip
              key={p.id}
              label={`Photo ${i + 1}`}
              selected={p.id === photoId}
              onPress={() => {
                if (p.id === photoId) return;
                setPhotoId(p.id);
                setPoints({}); // Points belong to the photo they were placed on.
                setActive('scaleA');
              }}
            />
          ))}
        </View>
      ) : null}

      <Text style={pageText.heading}>Object of known size</Text>
      <View style={pageText.row}>
        {SCALE_OBJECTS.map((o) => (
          <Chip key={o.key} label={o.label} selected={o.key === scaleKey} onPress={() => setScaleKey(o.key)} />
        ))}
        <Chip label="Something else" selected={scaleKey === OWN} onPress={() => setScaleKey(OWN)} />
      </View>
      {scaleKey === OWN ? <Field label="Its size in mm" value={ownMm} onChangeText={setOwnMm} keyboardType="decimal-pad" maxLength={6} hint="Lies flat beside the tooth, for example a ruler length between two marks." /> : null}

      <Text style={pageText.heading}>Points</Text>
      <View style={pageText.row}>
        {LANDMARKS.map((l) => (
          <Chip key={l.key} label={`${points[l.key] ? '✓ ' : ''}${l.label}${l.optional ? ' (optional)' : ''}`} selected={active === l.key} onPress={() => setActive(l.key)} />
        ))}
      </View>
      <Button label="Remove all points" disabled={Object.keys(points).length === 0} onPress={() => (setPoints({}), setActive('scaleA'))} />

      <Text style={pageText.heading}>Is a part missing?</Text>
      <View style={pageText.row}>
        {(Object.keys(MISSING_LABELS) as MissingPart[]).map((k) => (
          <Chip key={k} label={MISSING_LABELS[k]} selected={missing.includes(k)} onPress={() => setMissing(missing.includes(k) ? missing.filter((x) => x !== k) : [...missing, k])} />
        ))}
      </View>

      <Text style={pageText.heading}>Result</Text>
      {result ? (
        <View style={pageText.panel}>
          {measurementLines(record).map((l) => (
            <View key={l.label} style={styles.line}>
              <Text style={styles.lineLabel}>{l.label}</Text>
              <Text style={styles.lineValue}>{l.text}</Text>
            </View>
          ))}
          {measurementCautions(record).map((c) => (
            <Text key={c} style={pageText.small}>
              {c}
            </Text>
          ))}
        </View>
      ) : (
        <Text style={pageText.body}>
          {required.length ? `Still to mark: ${required.map((l) => l.label.toLowerCase()).join('; ')}.` : 'The object is too small in this photo to measure from, or its size is missing. Take a closer photo.'}
        </Text>
      )}
      <Field
        label="Length checked by hand, in mm"
        value={corrected}
        onChangeText={setCorrected}
        keyboardType="decimal-pad"
        maxLength={6}
        hint="If you have calipers, enter what they say. It is kept beside the estimate and used as the length."
      />
      {correctedOk ? null : <Text style={pageText.problem}>Enter a length between 0 and 300 mm.</Text>}
      <Text style={pageText.small}>
        The camera must point straight down, with the object as high as the tooth. A tooth that is curved, tilted or partly in the sand measures
        too short. The likely error covers point placement and a small tilt, not these.
      </Text>
      <Button label="Keep this measurement" kind="primary" disabled={!result || !correctedOk} onPress={() => onDone(record)} />
    </Page>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  top: { alignItems: 'center', paddingTop: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: C.border },
  say: { color: C.seafoam, fontSize: 16, lineHeight: 21, minHeight: 32, fontWeight: '700', paddingHorizontal: 16 },
  lens: { position: 'absolute', top: 6, width: LENS, height: LENS, borderRadius: LENS / 2, overflow: 'hidden', borderWidth: 2, borderColor: C.textPrimary, backgroundColor: '#000' },
  cross: { position: 'absolute', backgroundColor: C.coral },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  lineLabel: { flex: 1, color: C.sand, fontSize: 15, lineHeight: 21 },
  lineValue: { flex: 1, color: C.textPrimary, fontSize: 15, lineHeight: 21, fontWeight: '700', textAlign: 'right' },
});

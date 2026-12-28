import React, { useState } from 'react';
import { GestureResponderEvent, Image, LayoutChangeEvent, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line } from 'react-native-svg';
import { Button, Chip } from '@/components/ui';
import { measureWithScale, Point, SCALE_OBJECTS } from '@/services/measure';
import { COASTAL_THEME } from '@/theme/coastal';

interface Props {
  photoUri: string;
  onUse: (mm: number) => void;
  onClose: () => void;
}

const STEPS = [
  'Tap one edge of the coin.',
  'Tap the opposite edge of the coin, straight across.',
  'Tap one end of the tooth.',
  'Tap the other end of the tooth.',
];
/** How far off a fingertip can be, in screen points. */
const TOUCH_ERROR = 3;

/** Measures a tooth from a coin lying beside it in the same photo. */
export const MeasureModal: React.FC<Props> = ({ photoUri, onUse, onClose }) => {
  const [scale, setScale] = useState<(typeof SCALE_OBJECTS)[number]>(SCALE_OBJECTS[0]);
  const [points, setPoints] = useState<Point[]>([]);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    // Phones also report a layout when the photo only moves, for example because the text above it wraps.
    if (Math.abs(width - size.width) < 1 && Math.abs(height - size.height) < 1) return;
    setSize({ width, height });
    setPoints([]); // Points are only valid for the size they were placed at.
  };
  const onTap = (e: GestureResponderEvent) => {
    // Browsers report clicks as offsetX and offsetY.
    const native = e.nativeEvent as typeof e.nativeEvent & { offsetX?: number; offsetY?: number };
    const x = native.locationX ?? native.offsetX;
    const y = native.locationY ?? native.offsetY;
    if (points.length < 4 && Number.isFinite(x) && Number.isFinite(y)) setPoints([...points, { x: x!, y: y! }]);
  };

  const complete = points.length === 4;
  const result = complete
    ? measureWithScale([points[0]!, points[1]!], scale.mm, [points[2]!, points[3]!], TOUCH_ERROR)
    : null;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Measure with a coin</Text>
        <Text style={styles.body}>
          The coin must lie flat beside the tooth, with the camera pointing straight down.
        </Text>
        <View style={styles.row}>
          {SCALE_OBJECTS.map((o) => (
            <Chip key={o.key} label={o.label} selected={o.key === scale.key} onPress={() => setScale(o)} />
          ))}
        </View>
        <Text style={styles.step} accessibilityLiveRegion="polite">
          {complete
            ? result
              ? `About ${result.mm} mm, give or take ${result.plusMinusMm} mm.`
              : 'The coin is too small in this photo to measure from. Take a closer photo.'
            : STEPS[points.length]}
        </Text>
        <Pressable onPress={onTap} onLayout={onLayout} style={styles.photo} accessibilityLabel="Photo to measure">
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
            <Svg width={size.width} height={size.height}>
              {[0, 2].map((i) =>
                points[i] && points[i + 1] ? (
                  <Line
                    key={i}
                    x1={points[i]!.x}
                    y1={points[i]!.y}
                    x2={points[i + 1]!.x}
                    y2={points[i + 1]!.y}
                    stroke={i === 0 ? COASTAL_THEME.colors.amber : COASTAL_THEME.colors.seafoam}
                    strokeWidth={2}
                  />
                ) : null
              )}
              {points.map((p, i) => (
                <Circle
                  key={i}
                  cx={p.x}
                  cy={p.y}
                  r={6}
                  fill="none"
                  stroke={i < 2 ? COASTAL_THEME.colors.amber : COASTAL_THEME.colors.seafoam}
                  strokeWidth={2}
                />
              ))}
            </Svg>
          </View>
        </Pressable>
        <View style={styles.row}>
          <Button label="Undo point" disabled={points.length === 0} onPress={() => setPoints(points.slice(0, -1))} />
          <Button label="Use this length" kind="primary" disabled={!result} onPress={() => result && onUse(result.mm)} />
          <Button label="Cancel" onPress={onClose} />
        </View>
      </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COASTAL_THEME.colors.abyss },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  title: { color: COASTAL_THEME.colors.textPrimary, fontSize: 22, fontWeight: '800' },
  body: { color: COASTAL_THEME.colors.sand, fontSize: 15, lineHeight: 21 },
  // Two lines are always reserved, so the photo stays still between taps.
  step: { color: COASTAL_THEME.colors.seafoam, fontSize: 16, lineHeight: 21, minHeight: 42, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { height: 400, backgroundColor: '#000', borderRadius: 12, overflow: 'hidden' },
});

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import * as Location from 'expo-location';
import { COASTAL_THEME } from '@/theme/coastal';
import { CollectionEntry, GpsCoordinate } from '@/types/domain';

interface DiscoveryMapScreenProps {
  entries: CollectionEntry[];
}

export const DiscoveryMapScreen: React.FC<DiscoveryMapScreenProps> = ({
  entries,
}) => {
  const [currentGps, setCurrentGps] = useState<GpsCoordinate | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Optional GPS is off until requested.');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const geoEntries = useMemo(
    () => entries.filter((e) => e.location !== null),
    [entries]
  );

  const plotPoints = useMemo(() => {
    const allCoords = [
      ...geoEntries.map((e) => ({
        id: e.id,
        label: e.speciesName,
        lat: e.location!.latitude,
        lon: e.location!.longitude,
        isCurrent: false,
      })),
      ...(currentGps
        ? [
            {
              id: 'current_pos',
              label: 'You',
              lat: currentGps.latitude,
              lon: currentGps.longitude,
              isCurrent: true,
            },
          ]
        : []),
    ];

    if (allCoords.length === 0) return [];

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLon = Infinity;
    let maxLon = -Infinity;
    for (const p of allCoords) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lon < minLon) minLon = p.lon;
      if (p.lon > maxLon) maxLon = p.lon;
    }

    const latSpan = Math.max(0.002, maxLat - minLat);
    const lonSpan = Math.max(0.002, maxLon - minLon);

    return allCoords.map((p) => {
      const nx = 0.15 + ((p.lon - minLon) / lonSpan) * 0.7;
      const ny = 0.85 - ((p.lat - minLat) / latSpan) * 0.7;
      return {
        ...p,
        x: nx * 320,
        y: ny * 260,
      };
    });
  }, [geoEntries, currentGps]);

  const handleLocateMe = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsStatus('Location permission denied. Map remains offline-only.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCurrentGps({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracyMeters: pos.coords.accuracy ?? null,
        capturedAtIso: new Date().toISOString(),
      });
      setGpsStatus(
        `GPS Fix: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(
          5
        )} (±${Math.round(pos.coords.accuracy ?? 0)} m)`
      );
    } catch {
      setGpsStatus('Unable to acquire GPS fix on this device.');
    }
  };

  const selectedEntry = geoEntries.find((e) => e.id === selectedId) ?? null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Offline Discovery Map</Text>
      <Text style={styles.subtitle}>
        Zero-API coastal coordinate grid for GPS-tagged shark tooth finds.
      </Text>

      <View style={styles.mapCard}>
        <Svg width="100%" height={260} viewBox="0 0 320 260">
          <Rect x={0} y={0} width={320} height={260} rx={14} fill="#08202C" />
          {[65, 130, 195].map((y) => (
            <Line
              key={`h_${y}`}
              x1={0}
              y1={y}
              x2={320}
              y2={y}
              stroke="rgba(148,163,184,0.14)"
              strokeWidth={1}
            />
          ))}
          {[80, 160, 240].map((x) => (
            <Line
              key={`v_${x}`}
              x1={x}
              y1={0}
              x2={x}
              y2={260}
              stroke="rgba(148,163,184,0.14)"
              strokeWidth={1}
            />
          ))}

          {plotPoints.map((pt) => (
            <React.Fragment key={pt.id}>
              <Circle
                cx={pt.x}
                cy={pt.y}
                r={pt.isCurrent ? 7 : 8}
                fill={
                  pt.isCurrent
                    ? COASTAL_THEME.colors.seafoam
                    : COASTAL_THEME.colors.amber
                }
                stroke="#F8FAFC"
                strokeWidth={1.5}
                onPress={() => {
                  if (!pt.isCurrent) setSelectedId(pt.id);
                }}
              />
              <SvgText
                x={pt.x + 10}
                y={pt.y + 4}
                fill="#F8FAFC"
                fontSize={10}
                fontWeight="700"
              >
                {pt.label.slice(0, 16)}
              </SvgText>
            </React.Fragment>
          ))}
        </Svg>
      </View>

      <View style={styles.gpsBar}>
        <Text style={styles.gpsStatus}>{gpsStatus}</Text>
        <Pressable style={styles.gpsBtn} onPress={handleLocateMe}>
          <Text style={styles.gpsBtnText}>Update GPS</Text>
        </Pressable>
      </View>

      {selectedEntry ? (
        <View style={styles.detailCard}>
          <Text style={styles.detailTitle}>{selectedEntry.speciesName}</Text>
          <Text style={styles.detailMeta}>
            {selectedEntry.location!.latitude.toFixed(5)},{' '}
            {selectedEntry.location!.longitude.toFixed(5)} ·{' '}
            {selectedEntry.beachZone}
          </Text>
          <Text style={styles.detailNotes}>{selectedEntry.notes}</Text>
        </View>
      ) : (
        <View style={styles.detailCard}>
          <Text style={styles.detailTitle}>
            {geoEntries.length} GPS-Tagged Find(s)
          </Text>
          <Text style={styles.detailMeta}>
            Enable "Optional GPS Tagging" in Scanner Tune drawer before saving
            a find to plot coordinates here offline.
          </Text>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COASTAL_THEME.colors.abyss,
  },
  content: {
    padding: 14,
    gap: 12,
  },
  title: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  subtitle: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 12,
  },
  mapCard: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  gpsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COASTAL_THEME.colors.slate,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
    gap: 10,
  },
  gpsStatus: {
    color: COASTAL_THEME.colors.sand,
    fontSize: 12,
    flex: 1,
  },
  gpsBtn: {
    backgroundColor: COASTAL_THEME.colors.seafoam,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  gpsBtnText: {
    color: COASTAL_THEME.colors.abyss,
    fontWeight: '800',
    fontSize: 12,
  },
  detailCard: {
    backgroundColor: COASTAL_THEME.colors.slate,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  detailTitle: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  detailMeta: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 12,
    marginTop: 4,
  },
  detailNotes: {
    color: COASTAL_THEME.colors.sand,
    fontSize: 12,
    marginTop: 6,
  },
});

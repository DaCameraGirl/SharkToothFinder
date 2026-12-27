import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { COASTAL_THEME } from '@/theme/coastal';

const C = COASTAL_THEME.colors;

export const Button: React.FC<{
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'plain' | 'danger';
  disabled?: boolean;
}> = ({ label, onPress, kind = 'plain', disabled }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ disabled: Boolean(disabled) }}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => [
      styles.button,
      kind === 'primary' && styles.primary,
      kind === 'danger' && styles.danger,
      (pressed || disabled) && styles.dim,
    ]}
  >
    <Text
      style={[
        styles.buttonText,
        kind === 'primary' && { color: C.abyss },
        kind === 'danger' && { color: C.coral },
      ]}
    >
      {label}
    </Text>
  </Pressable>
);

export const Chip: React.FC<{ label: string; selected: boolean; onPress: () => void }> = ({
  label,
  selected,
  onPress,
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ selected }}
    onPress={onPress}
    style={[styles.chip, selected && styles.chipOn]}
  >
    <Text style={[styles.chipText, selected && { color: C.seafoam }]}>{label}</Text>
  </Pressable>
);

export const Field: React.FC<TextInputProps & { label: string; hint?: string }> = ({ label, hint, style, ...input }) => (
  <View>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      accessibilityLabel={label}
      placeholderTextColor={C.textSecondary}
      style={[styles.input, input.multiline && styles.tall, style]}
      {...input}
    />
    {hint ? <Text style={styles.hint}>{hint}</Text> : null}
  </View>
);

const styles = StyleSheet.create({
  button: {
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.tidepool,
    borderWidth: 1,
    borderColor: C.border,
  },
  primary: { backgroundColor: C.seafoam, borderColor: C.seafoam },
  danger: { backgroundColor: 'transparent', borderColor: C.coral },
  dim: { opacity: 0.55 },
  buttonText: { color: C.textPrimary, fontSize: 15, fontWeight: '700' },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.slate,
  },
  chipOn: { borderColor: C.seafoam, backgroundColor: C.seafoamDim },
  chipText: { color: C.textPrimary, fontSize: 14, fontWeight: '600' },
  label: { color: C.sand, fontSize: 14, fontWeight: '700', marginBottom: 6 },
  input: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.slate,
    color: C.textPrimary,
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tall: { minHeight: 96, textAlignVertical: 'top' },
  hint: { color: C.textSecondary, fontSize: 13, marginTop: 4 },
});

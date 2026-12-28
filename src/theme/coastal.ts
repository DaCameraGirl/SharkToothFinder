export const COASTAL_THEME = {
  colors: {
    abyss: '#06161F',
    slate: '#0C2431',
    tidepool: '#133446',
    seafoam: '#2DD4BF',
    seafoamDim: 'rgba(45, 212, 191, 0.22)',
    amber: '#F59E0B',
    amberDim: 'rgba(245, 158, 11, 0.2)',
    coral: '#FB7185',
    sand: '#E7D8B9',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    border: 'rgba(148, 163, 184, 0.24)',
    /** Charts and map groups. Checked for contrast and color blindness on `slate`. */
    chart: '#0FA391',
    overlayDark: 'rgba(6, 22, 31, 0.84)',
  },
  /** At most three groups on a map. Everything else shares the last color. */
  mapGroups: ['#C98500', '#3987E5', '#D55181', '#94A3B8'],
  spacing: {
    xs: 6,
    sm: 10,
    md: 16,
    lg: 22,
  },
  /** Keeps lines readable on an iPad. Phones are narrower than this. */
  column: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  radius: {
    sm: 10,
    md: 16,
    lg: 22,
    pill: 999,
  },
} as const;

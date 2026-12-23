import type { Config } from 'tailwindcss';
import { generateCollaTheme } from './libs/ui/src/lib/tokens/theme';
import { THEME_NAMES } from './libs/ui/src/lib/tokens/theme-names';
import { SHADOW } from './libs/ui/src/lib/tokens/shadow';
import { DURATION, EASE } from './libs/ui/src/lib/tokens/motion';
import { Z_INDEX } from './libs/ui/src/lib/tokens/z-index';
import { GENDER_TONES } from './libs/ui/src/lib/tokens/display-modes';
import { FONT_FAMILY } from './libs/ui/src/lib/tokens/typography';

// Placeholder colla identity — shirt color + sash spec are genuinely per-colla configuration
// that doesn't exist as real data yet (no admin-configurable colla settings built). Standing in
// with a representative real-hue sash until that exists — purple, deliberately distinct from
// the fixed error color (red) so the two are visually distinguishable in an actual render,
// even though sash and accent are independent regardless of which hues they happen to share.
const barcelona = generateCollaTheme('#00D2FF', { kind: 'primary' });

export default {
  content: [
    './apps/dashboard/src/**/*.{html,ts}',
    './apps/pwa/src/**/*.{html,ts}',
    './libs/**/*.{html,ts}',
  ],
  theme: {
    extend: {
      // Gender hues of the statistics charts (violet women, grey others; men use the semantic info blue),
      // so genders never share a colour with assajos/actuacions or adults/xicalla.
      colors: {
        'gender-female': GENDER_TONES.female.pencil,
        'gender-other': GENDER_TONES.other.pencil,
      },
      fontFamily: {
        sans: [...FONT_FAMILY.sans],
        serif: [...FONT_FAMILY.serif],
        legible: [...FONT_FAMILY.legible],
        mono: [...FONT_FAMILY.mono],
      },
      boxShadow: {
        raised: SHADOW.raised,
        overlay: SHADOW.overlay,
        modal: SHADOW.modal,
      },
      transitionDuration: {
        fast: DURATION.fast,
        DEFAULT: DURATION.base,
        slow: DURATION.slow,
      },
      transitionTimingFunction: {
        ds: EASE,
      },
      zIndex: {
        raised: String(Z_INDEX.raised),
        dropdown: String(Z_INDEX.dropdown),
        chrome: String(Z_INDEX.chrome),
        modal: String(Z_INDEX.modal),
        system: String(Z_INDEX.system),
      },
      keyframes: {
        'arrival-bounce': {
          '0%': { scale: '1' },
          '40%': { scale: '1.35' },
          '100%': { scale: '1' },
        },
        // A standalone `translate`, not `transform` — composes with the chevron's own inline
        // `transform: translate(...) rotate(angle)` instead of being clobbered by it, and moves
        // in the element's local space *before* that rotation, so it reads as oscillating along
        // the pointing direction rather than always sliding sideways on screen.
        restless: {
          '0%, 100%': { translate: '0 0' },
          '50%': { translate: '4px 0' },
        },
      },
      animation: {
        'arrival-bounce': `arrival-bounce ${DURATION.slow} ${EASE}`,
        restless: `restless 900ms ${EASE} infinite`,
      },
    },
  },
  plugins: [require('@tailwindcss/typography'), require('daisyui')],
  daisyui: {
    // Light first: it becomes the bare :root theme, dark the prefers-color-scheme fallback — so
    // with no data-theme on <html> (the "system" preference) the OS setting picks.
    themes: [
      { [THEME_NAMES.light]: barcelona.light },
      { [THEME_NAMES.dark]: barcelona.dark },
    ],
    darkTheme: THEME_NAMES.dark,
    base: true,
    styled: true,
    utils: true,
    logs: false,
  },
} satisfies Config;

import { createTheme } from '@mui/material/styles';
import appConfig from '../../public/app.config.json';

/**
 * Build an MUI theme from the app.config.json color tokens.
 *
 * The config file is the single source of truth for the AnthroCollect brand.
 * At build time Vite resolves the JSON import so there is zero runtime cost.
 *
 * @param {'light'|'dark'} mode  – color scheme (default: 'light')
 * @returns {import('@mui/material/styles').Theme}
 */
export function buildTheme(mode = 'light') {
  const colors = appConfig.theme[mode] ?? appConfig.theme.light;

  return createTheme({
    palette: {
      mode,
      primary: {
        main: colors.primary,
        light: colors.primaryLight,
        dark: colors.primaryDark,
        contrastText: colors.onPrimary,
      },
      secondary: {
        main: colors.secondary,
        light: colors.secondaryLight,
        dark: colors.secondaryDark,
        contrastText: colors.onSecondary,
      },
      error: {
        main: colors.error,
        light: colors.errorLight,
        dark: colors.errorDark,
        contrastText: colors.onError,
      },
      warning: {
        main: colors.warning,
      },
      info: {
        main: colors.info,
      },
      success: {
        main: colors.success,
      },
      background: {
        default: colors.background,
        paper: colors.surface,
      },
      text: {
        primary: colors.onBackground,
        secondary: colors.onSurface,
      },
      divider: colors.divider,
    },
    typography: {
      fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
      button: { textTransform: 'none' },
    },
    shape: {
      borderRadius: 8,
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            textTransform: 'none',
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 8,
          },
        },
      },
    },
  });
}

// Default export: light-mode theme
const theme = buildTheme('light');
export default theme;

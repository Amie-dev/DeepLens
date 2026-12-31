import type { ExpoConfig } from 'expo/config';

type AppVariant = 'development' | 'preview' | 'production';

const APP_VARIANT = (process.env.APP_VARIANT ?? 'production') as AppVariant;

const IS_DEV = APP_VARIANT === 'development';
const IS_PREVIEW = APP_VARIANT === 'preview';

const PROJECT_ID = '674a5adc-46ea-462f-b01f-acec76a5294a';

const getAppName = (): string => {
  if (IS_DEV) return 'DeepLens (dev)';
  if (IS_PREVIEW) return 'DeepLens (preview)';
  return 'DeepLens';
};

const getUniqueIdentifier = (): string => {
  if (IS_DEV) return 'app.deeplens.mobile.dev';
  if (IS_PREVIEW) return 'app.deeplens.mobile.preview';
  return 'app.deeplens.mobile';
};

const getScheme = (): string => {
  if (IS_DEV) return 'deeplens-dev';
  if (IS_PREVIEW) return 'deeplens-preview';
  return 'deeplens';
};

const config: ExpoConfig = {
  name: getAppName(),
  slug: 'deeplens',
  scheme: getScheme(),
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',

  ...(PROJECT_ID
    ? {
        updates: {
          url: `https://u.expo.dev/${PROJECT_ID}`,
        },
      }
    : {}),

  runtimeVersion: {
    policy: 'appVersion',
  },

  ios: {
    supportsTablet: true,
    bundleIdentifier: getUniqueIdentifier(),
    icon: './assets/icon.png',
  },

  android: {
    package: getUniqueIdentifier(),
    softwareKeyboardLayoutMode: 'resize',
    adaptiveIcon: {
      backgroundColor: '#09090B',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },

  web: {
    favicon: './assets/favicon.png',
  },

  plugins: [
    'expo-router',
    'expo-font',
    'expo-sqlite',
    'expo-secure-store',
    'expo-sharing',
    'expo-web-browser',
  ],

  experiments: {
    typedRoutes: true,
  },

  extra: {
    appVariant: APP_VARIANT,
    router: {},
    ...(PROJECT_ID
      ? {
          eas: {
            projectId: PROJECT_ID,
          },
        }
      : {}),
  },
};

export default config;

import 'react-native-get-random-values';

// Polyfill navigator.userAgent for Hermes / React Native so packages like
// `langsmith` (imported by @langchain/core) don't crash on
// `navigator.userAgent.includes("jsdom")`.
if (typeof globalThis.navigator !== 'undefined' && typeof globalThis.navigator.userAgent !== 'string') {
  try {
    Object.defineProperty(globalThis.navigator, 'userAgent', {
      value: 'ReactNative',
      configurable: true,
      writable: true,
    });
  } catch {
    try {
      (globalThis.navigator as { userAgent?: string }).userAgent = 'ReactNative';
    } catch {
      // ignore if frozen
    }
  }
}

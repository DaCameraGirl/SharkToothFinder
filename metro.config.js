const { getDefaultConfig } = require('expo/metro-config');
const { buildMode, moduleFor } = require('./scripts/build-mode');

const config = getDefaultConfig(__dirname);
// The detector ships as a file inside the iOS and Android apps.
config.resolver.assetExts.push('onnx');

// A closed build, which is every build that does not ask for something else, gets an empty stand-in for the paid
// tools. So the scanner, the detector, the library and the rest are not in it, and nothing can switch them on.
const mode = buildMode(process.env.EXPO_PUBLIC_BILLING);
const next = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) =>
  (next ?? context.resolveRequest)(context, moduleFor(mode, name), platform);
// The mode is written into the code, so the builds must not share a cache.
config.cacheVersion = `${config.cacheVersion ?? ''}-${mode}`;

module.exports = config;

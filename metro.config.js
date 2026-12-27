const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// The detector ships as a file inside the iOS and Android apps.
config.resolver.assetExts.push('onnx');

module.exports = config;

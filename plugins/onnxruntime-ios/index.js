const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const LINE = "  pod 'onnxruntime-c', :podspec => '../plugins/onnxruntime-ios/onnxruntime-c.podspec'";

/** Points CocoaPods at our pinned and checksummed copy of ONNX Runtime. */
module.exports = (config) =>
  withDangerousMod(config, [
    'ios',
    (mod) => {
      const file = path.join(mod.modRequest.platformProjectRoot, 'Podfile');
      const text = fs.readFileSync(file, 'utf8');
      if (!text.includes(LINE)) {
        const next = text.replace(/^target .+ do$/m, (line) => `${line}\n${LINE}`);
        if (next === text) throw new Error('No target found in the Podfile.');
        fs.writeFileSync(file, next);
      }
      return mod;
    },
  ]);

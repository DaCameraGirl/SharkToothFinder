// Builds the web preview for its address on GitHub Pages.
import { execSync } from 'node:child_process';
import './copy-web-runtime.mjs';

execSync('npx expo export --platform web', {
  stdio: 'inherit',
  env: { ...process.env, WEB_BASE_URL: process.env.WEB_BASE_URL ?? '/SharkToothFinder' },
});

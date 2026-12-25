import { defineConfig } from 'vite';
import pwa from './pwa-plugin.js';

// Relative base: works under https://<user>.github.io/<repo>/ and locally.
export default defineConfig({ plugins: [pwa()], base: './' });

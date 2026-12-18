// One self-contained page: Svelte compiled, the CSS and script inlined, and the
// fonts inlined as data URLs, since the artifact may load nothing from the network.
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [svelte(), viteSingleFile({ removeViteModuleLoader: true })],
  build: { assetsInlineLimit: () => true, cssCodeSplit: false, modulePreload: false, reportCompressedSize: false }
});

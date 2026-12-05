import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  base: "/",
  // Keep all React imports on the single client-local React installation.
  // This matters for libraries that render React elements, including Excalidraw and Lucide.
  resolve: {
    alias: [
      { find: "react-native", replacement: fileURLToPath(new URL("./src/services/reactNativeWebShim.js", import.meta.url)) },
      { find: "expo-file-system/legacy", replacement: fileURLToPath(new URL("./src/services/expoFileSystemWebShim.js", import.meta.url)) },
      { find: /^(?:\.\/)?NativeSherpaOnnxSpec(?:\.js)?$/, replacement: fileURLToPath(new URL("./src/services/sherpaNativeBrowserStub.js", import.meta.url)) }
    ],
    dedupe: ["react", "react-dom"]
  },
  plugins: [
    react()
  ],
  server: {
    port: 5173,
    strictPort: true
  },
  build: {
    sourcemap: false
  }
});

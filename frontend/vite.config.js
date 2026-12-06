import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const sherpaBrowserStub = fileURLToPath(new URL("./src/services/sherpaNativeBrowserStub.js", import.meta.url));
const sherpaNativeBridgeStub = {
  name: "arcdraw-sherpa-browser-native-bridge-stub",
  enforce: "pre",
  resolveId(source) {
    if (/(?:^|\/)NativeSherpaOnnxSpec(?:\.js)?$/.test(source)) return sherpaBrowserStub;
    return null;
  }
};

export default defineConfig({
  base: "/",
  // Keep all React imports on the single client-local React installation.
  // This matters for libraries that render React elements, including Excalidraw and Lucide.
  resolve: {
    dedupe: ["react", "react-dom"]
  },
  plugins: [
    sherpaNativeBridgeStub,
    react()
  ],
  server: {
    port: 5173,
    strictPort: true,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless"
    }
  },
  preview: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless"
    }
  },
  build: {
    sourcemap: false
  }
});

// Browser-only Platform shim for the Sherpa WASM implementation.
export const Platform = Object.freeze({ OS: "web", select: (choices) => choices?.web ?? choices?.default });

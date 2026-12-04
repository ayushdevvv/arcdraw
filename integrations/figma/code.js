figma.showUI(__html__, { width: 360, height: 560, themeColors: true });

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

async function exportSelection() {
  const nodes = figma.currentPage.selection;
  if (!nodes.length) {
    figma.ui.postMessage({ type: "SELECTION", payload: { count: 0, fileKey: figma.fileKey || "", fileName: figma.root.name, pageName: figma.currentPage.name, nodes: [] } });
    return;
  }
  const selectedNodes = [];
  for (const node of nodes.slice(0, 20)) {
    let svg = "";
    if ("exportAsync" in node) {
      try {
        const bytes = await node.exportAsync({ format: "SVG" });
        // Keep each SVG below 300 KB so the import stays comfortably within
        // the backend's JSON request limit. Metadata is still imported if larger.
        if (bytes.length <= 300000) svg = bytesToBase64(bytes);
      } catch (error) {
        console.warn("ArcDraw could not export SVG for", node.name, error);
      }
    }
    selectedNodes.push({
      id: node.id,
      name: node.name || node.type,
      type: node.type,
      width: "width" in node ? Math.round(node.width) : undefined,
      height: "height" in node ? Math.round(node.height) : undefined,
      svg
    });
  }
  figma.ui.postMessage({ type: "SELECTION", payload: {
    count: nodes.length,
    fileKey: figma.fileKey || "",
    fileName: figma.root.name || "Figma file",
    pageName: figma.currentPage.name || "Page",
    url: figma.fileKey ? `https://www.figma.com/design/${figma.fileKey}` : "",
    nodes: selectedNodes
  } });
}

figma.ui.onmessage = async (message) => {
  if (message?.type === "GET_SELECTION") await exportSelection();
  if (message?.type === "SAVE_KEY") {
    await figma.clientStorage.setAsync("arcdraw_api_key", String(message.apiKey || ""));
    figma.ui.postMessage({ type: "KEY_SAVED" });
  }
  if (message?.type === "LOAD_KEY") {
    const apiKey = await figma.clientStorage.getAsync("arcdraw_api_key");
    figma.ui.postMessage({ type: "KEY_LOADED", apiKey: apiKey || "" });
  }
  if (message?.type === "CLOSE") figma.closePlugin();
};

figma.on("selectionchange", () => void exportSelection());
void exportSelection();

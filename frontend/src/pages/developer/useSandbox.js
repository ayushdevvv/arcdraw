import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/apiClient.js";
import { toast } from "../../components/toast/toastStore.js";

const STORE = "arcdraw:dev-sandbox-key";

function load() {
  try {
    const raw = window.sessionStorage.getItem(STORE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.key?.expiresAt && new Date(parsed.key.expiresAt) < new Date()) return null;
    return parsed;
  } catch { return null; }
}

// One sandbox key shared by Quickstart and Playground. Held for the browser tab only.
export function useSandbox() {
  const [keyData, setKeyData] = useState(load);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      if (keyData) window.sessionStorage.setItem(STORE, JSON.stringify(keyData));
      else window.sessionStorage.removeItem(STORE);
    } catch { /* storage unavailable: the key still works for this view */ }
  }, [keyData]);

  const generate = useCallback(async (name) => {
    if (busy) return null;
    setBusy(true);
    try {
      const result = await apiRequest("/developer/public/sandbox-keys", { method: "POST", body: JSON.stringify({ name: (name || "").trim() || "Browser quickstart" }) });
      setKeyData(result.data);
      toast.success("Sandbox key created. It expires in 24 hours.");
      return result.data;
    } catch (error) {
      toast.error(error.message || "Couldn't create a sandbox key.");
      return null;
    } finally { setBusy(false); }
  }, [busy]);

  const clear = useCallback(() => setKeyData(null), []);

  const request = useCallback(async (path, options = {}) => {
    if (!keyData?.token) throw new Error("Create a sandbox key first.");
    return apiRequest(`/developer/v1/sandbox${path}`, { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${keyData.token}` } });
  }, [keyData]);

  return { keyData, busy, generate, clear, request };
}

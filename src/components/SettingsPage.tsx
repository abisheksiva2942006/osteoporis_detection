import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Database,
  Layers,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { fetchSettings, saveSettings } from '../services/api';
import type { ModelHealthStatus, SettingsState } from '../types/osteoscan';

interface SettingsPageProps {
  authToken: string;
  modelHealth: ModelHealthStatus | null;
  onRefreshHealth: () => Promise<void>;
  demoModeEnabled: boolean;
  onToggleDemoMode: (enabled: boolean) => void;
}

export function SettingsPage({
  authToken,
  modelHealth,
  onRefreshHealth,
  demoModeEnabled,
  onToggleDemoMode,
}: SettingsPageProps) {
  const [settings, setSettings] = useState<SettingsState | null>(null);
  const [fastApiUrl, setFastApiUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchSettings(authToken)
      .then((data) => {
        setSettings(data);
        setFastApiUrl(data.fastApiUrl || '');
      })
      .catch(() => {
        // Handled cleanly
      });
  }, [authToken]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const result = await saveSettings(authToken, fastApiUrl);
      setStatusMsg('Inference endpoint saved for your account. Testing connection...');
      await onRefreshHealth();
      setSettings((prev) =>
        prev ? { ...prev, fastApiUrl: result.fastApiUrl, updatedAt: result.updatedAt } : null
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setStatusMsg(null);
    try {
      await onRefreshHealth();
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0C1B33]">System Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Connect your external Python FastAPI MobileNetV2 model, manage optional sample data visibility, and review security safeguards.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5"
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Server className="w-5 h-5 text-teal-600" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-[#0C1B33]">
                  Python FastAPI Inference Service
                </h2>
              </div>

              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Test Connection</span>
              </button>
            </div>

            <div
              className={`rounded-lg border p-4 flex items-start gap-3 ${
                modelHealth?.connected
                  ? 'border-teal-200 bg-teal-50 text-teal-950'
                  : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
            >
              {modelHealth?.connected ? (
                <Wifi className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <WifiOff className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div className="text-xs space-y-1">
                <div className="font-semibold text-sm">
                  {modelHealth?.connected
                    ? modelHealth.source === 'embedded'
                      ? 'LIVE MODEL MODE — Built-in osteoscan_model.keras Active'
                      : 'LIVE MODEL MODE — Connected'
                    : 'AI model not connected'}
                </div>
                {modelHealth?.reason && <div>{modelHealth.reason}</div>}
                <div>
                  Runtime: <span className="font-mono">{modelHealth?.endpointDisplay || 'Not configured'}</span>
                </div>
              </div>
            </div>

            {settings?.envConfigured && (
              <div className="rounded-lg border border-slate-200 bg-[#F2F7FD] px-4 py-3 text-xs text-slate-700">
                <strong>Environment Override Active:</strong> <code>FASTAPI_INFERENCE_URL</code> and server-side <code>FASTAPI_SHARED_SECRET</code> are configured via environment secrets and never exposed to browser JavaScript.
              </div>
            )}

            {statusMsg && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>{statusMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                {errorMsg}
              </div>
            )}

            <div>
              <label htmlFor="fastApiUrl" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Optional External FastAPI Service URL (HTTPS)
              </label>
              <input
                id="fastApiUrl"
                type="url"
                value={fastApiUrl}
                onChange={(e) => setFastApiUrl(e.target.value)}
                placeholder="Leave blank to use built-in osteoscan_model.keras"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Leave blank to run inference directly on the built-in <code>osteoscan_model.keras</code> deployment artifact. Only enter a URL if you deployed a separate Cloud Run FastAPI service.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0C1B33] hover:bg-[#15294A] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>Save Server Configuration</span>
              </button>
            </div>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-3">
            <h2 className="font-display text-base font-semibold text-[#0C1B33]">
              Persistent Model Deployment Architecture
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your trained MobileNetV2 model (<code>osteoscan_model.keras</code>) is bundled as a persistent deployment artifact and auto-loaded on server startup via TensorFlow.js WASM with real <code>tf.grad</code> Grad-CAM—no temporary Google Colab or ngrok tunnel required. You can also deploy <code>inference_service/</code> to Google Cloud Run if you prefer a dedicated Python FastAPI backend.
            </p>
            <pre className="rounded-lg bg-[#0B172A] text-slate-200 p-4 text-xs font-mono overflow-x-auto leading-relaxed">
{`# Optional standalone Cloud Run Python FastAPI service:
gcloud run deploy osteoscan-inference \\
  --source inference_service \\
  --memory 2Gi --cpu 2 --region asia-east1`}
            </pre>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0C1B33]">
                  Optional Demo Sample Previews
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Off by default so your workspace stays completely fresh. Enable only if you want to preview sample Grad-CAM and PDF layouts before connecting FastAPI.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={demoModeEnabled}
                onClick={() => onToggleDemoMode(!demoModeEnabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  demoModeEnabled ? 'bg-teal-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                    demoModeEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0C1B33]">
              <ShieldCheck className="w-4 h-4 text-teal-600" aria-hidden="true" />
              <span>Account Isolation &amp; Privacy</span>
            </div>
            <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <div className="flex items-start gap-2">
                <Database className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Storage Backend:</strong> {modelHealth?.persistenceMode || 'Authenticated Workspace Datastore'}
                </span>
              </div>
              <p>
                Every registered patient, uploaded X-ray, and classification record is scoped to your authenticated user ID and served only to your active Bearer session.
              </p>
            </div>
          </div>

          <div className="bg-[#F2F7FD] rounded-xl border border-slate-200 p-6 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0C1B33]">
              <Layers className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>Future Extensibility: Vertebral Fracture Module</span>
            </div>
            <div className="text-xs font-semibold text-amber-800">
              Status: {modelHealth?.fractureModule?.status || 'Not Currently Implemented'}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              The backend architecture reserves <code>POST /api/analyze/fracture</code> for a future independently trained vertebral fracture detection model.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

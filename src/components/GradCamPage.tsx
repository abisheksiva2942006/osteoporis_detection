import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Columns2,
  Eye,
  FileText,
  FlaskConical,
  Layers,
  RotateCcw,
  ScanLine,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { resolveProtectedImageUrl } from '../services/api';
import { ClassificationLabel, OriginLabel } from './ClassificationLabel';
import { SecureScanImage } from './SecureScanImage';
import type { AppPage, ScanRecord } from '../types/osteoscan';

interface GradCamPageProps {
  authToken: string;
  scan: ScanRecord | null;
  availableScans: ScanRecord[];
  onSelectScan: (scan: ScanRecord) => void;
  onNavigate: (page: AppPage) => void;
}

export function GradCamPage({
  authToken,
  scan,
  availableScans,
  onSelectScan,
  onNavigate,
}: GradCamPageProps) {
  const [opacity, setOpacity] = useState<number>(60);
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(105);
  const [zoom, setZoom] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'overlay' | 'split'>('overlay');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!scan || viewMode !== 'overlay') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    let blobUrlToRevoke: string | null = null;
    const isProtectedUpload = scan.imageUrl.startsWith('/api/uploads/');

    resolveProtectedImageUrl(scan.imageUrl, authToken)
      .then((resolvedSrc) => {
        if (cancelled) {
          if (isProtectedUpload && resolvedSrc.startsWith('blob:')) {
            URL.revokeObjectURL(resolvedSrc);
          }
          return;
        }
        if (isProtectedUpload && resolvedSrc.startsWith('blob:')) {
          blobUrlToRevoke = resolvedSrc;
        }

        const baseImg = new Image();
        baseImg.crossOrigin = 'anonymous';
        baseImg.onload = () => {
          if (cancelled) return;
          canvas.width = 560;
          canvas.height = 680;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = '#081224';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          const scale =
            Math.min(canvas.width / baseImg.width, canvas.height / baseImg.height) * zoom;
          const drawW = baseImg.width * scale;
          const drawH = baseImg.height * scale;
          const dx = (canvas.width - drawW) / 2;
          const dy = (canvas.height - drawH) / 2;

          ctx.save();
          ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
          ctx.drawImage(baseImg, dx, dy, drawW, drawH);
          ctx.restore();

          if (scan.gradcamHeatmapDataUrl) {
            const heatImg = new Image();
            heatImg.crossOrigin = 'anonymous';
            heatImg.onload = () => {
              if (cancelled) return;
              ctx.save();
              ctx.globalAlpha = opacity / 100;
              ctx.drawImage(heatImg, dx, dy, drawW, drawH);
              ctx.restore();
            };
            heatImg.src = scan.gradcamHeatmapDataUrl;
          }
        };
        baseImg.src = resolvedSrc;
      })
      .catch(() => {
        // Ignored cleanly
      });

    return () => {
      cancelled = true;
      if (blobUrlToRevoke) URL.revokeObjectURL(blobUrlToRevoke);
    };
  }, [scan, authToken, opacity, brightness, contrast, zoom, viewMode]);

  if (!scan) {
    return (
      <div className="max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-bold text-[#0C1B33]">Grad-CAM Visualization</h1>
          <button
            type="button"
            onClick={() => onNavigate('ai-results')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0C1B33] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to AI Results</span>
          </button>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-4">
          <WifiOff className="w-10 h-10 text-amber-600 mx-auto" aria-hidden="true" />
          <div className="font-display text-lg font-semibold text-[#0C1B33]">
            No scan available for Grad-CAM inspection
          </div>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Grad-CAM heatmaps are computed directly from MobileNetV2 convolutional gradient activations. Fake heatmaps are never generated for live uploads.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('ai-results')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0C1B33] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to AI Results</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('new-analysis')}
              className="px-4 py-2 rounded-lg bg-[#0C1B33] hover:bg-[#15294A] text-white text-xs font-semibold cursor-pointer"
            >
              Go to New X-Ray Analysis
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isDemo = scan.recordType === 'DEMO_SAMPLE';
  const hasHeatmap = Boolean(scan.gradcamHeatmapDataUrl);

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0C1B33]">
            Explainable AI — Grad-CAM Visualization
          </h1>
          <div className="mt-1 text-xs text-slate-500 flex flex-wrap items-center gap-2">
            <span className="font-mono">{scan.scanId}</span>
            <span aria-hidden="true">·</span>
            <span>{scan.patientName}</span>
            <span aria-hidden="true">·</span>
            <ClassificationLabel boneClass={scan.predictedClass} size="sm" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('ai-results')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0C1B33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to AI Results</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('new-analysis')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0C1B33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ScanLine className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <span>New X-Ray Analysis</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('pdf-reports')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0C1B33] hover:bg-[#15294A] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>PDF Report</span>
          </button>

          {availableScans.length > 1 && (
            <select
              aria-label="Select scan for Grad-CAM"
              value={scan.scanId}
              onChange={(e) => {
                const found = availableScans.find((s) => s.scanId === e.target.value);
                if (found) onSelectScan(found);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              {availableScans.map((s) => (
                <option key={s.scanId} value={s.scanId}>
                  [{s.recordType === 'DEMO_SAMPLE' ? 'DEMO' : s.isUnsaved ? 'UNSAVED' : 'LIVE'}] {s.patientName} — {s.predictedClass}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('overlay')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                viewMode === 'overlay' ? 'bg-white text-[#0C1B33] shadow-sm' : 'text-slate-600'
              }`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Overlay</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                viewMode === 'split' ? 'bg-white text-[#0C1B33] shadow-sm' : 'text-slate-600'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Side-by-Side</span>
            </button>
          </div>
        </div>
      </div>

      {isDemo && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
          <FlaskConical className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-amber-900 leading-relaxed">
            <strong className="font-semibold">DEMO MODE — Illustrative Heatmap Preview:</strong>{' '}
            This overlay demonstrates the Grad-CAM radiological workstation controls on a sample radiograph. Real clinical scans receive authentic gradient-activation heatmaps computed directly from the MobileNetV2 model.
          </div>
        </div>
      )}

      {!isDemo && !hasHeatmap && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-amber-950 space-y-1.5 leading-relaxed">
            <div className="font-semibold">
              Grad-CAM Heatmap Not Returned by Inference Endpoint ({scan.modelName})
            </div>
            <p>
              The inference endpoint returned the 3-class probabilities without a{' '}
              <code>gradcam_heatmap</code> field. OSTEOSCAN AI displays the authentic radiograph below and never fabricates synthetic heatmaps.
            </p>
            <p className="text-amber-900">
              Use the built-in <code>osteoscan_model.keras</code> engine or return a base64-encoded PNG heatmap as{' '}
              <code>&quot;gradcam_heatmap&quot;</code> from a custom external <code>/predict</code> endpoint.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[#0B172A] rounded-xl border border-slate-800 p-5 text-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-300">
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span>
                {!hasHeatmap
                  ? 'Original Radiograph Windowing Viewer (No Heatmap From Server)'
                  : viewMode === 'overlay'
                    ? 'Grad-CAM Composite Overlay'
                    : 'Original Radiograph vs Grad-CAM Activation'}
              </span>
            </div>
            <OriginLabel origin={scan.recordType} />
          </div>

          {viewMode === 'overlay' ? (
            <div className="rounded-lg bg-[#081224] border border-slate-800 overflow-hidden flex items-center justify-center">
              <canvas
                ref={canvasRef}
                className="max-w-full h-auto max-h-[540px] cursor-crosshair"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-lg bg-[#081224] border border-slate-800 p-3">
                <div className="text-[11px] font-mono text-slate-400 mb-2">Original Spinal X-Ray</div>
                <SecureScanImage
                  src={scan.imageUrl}
                  alt="Original spinal X-ray"
                  authToken={authToken}
                  style={{ filter: `brightness(${brightness}%) contrast(${contrast}%)` }}
                  className="w-full h-[380px] object-contain"
                />
              </div>
              <div className="rounded-lg bg-[#081224] border border-slate-800 p-3">
                <div className="text-[11px] font-mono text-teal-300 mb-2">
                  {hasHeatmap ? `Grad-CAM Overlay (${opacity}%)` : 'Grad-CAM Heatmap'}
                </div>
                {hasHeatmap && scan.gradcamHeatmapDataUrl ? (
                  <div className="relative w-full h-[380px] flex items-center justify-center">
                    <SecureScanImage
                      src={scan.imageUrl}
                      alt="Spinal X-ray with Grad-CAM heatmap"
                      authToken={authToken}
                      style={{ filter: `brightness(${brightness}%) contrast(${contrast}%)` }}
                      className="w-full h-full object-contain"
                    />
                    <img
                      src={scan.gradcamHeatmapDataUrl}
                      alt="Grad-CAM activation overlay"
                      style={{ opacity: opacity / 100 }}
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    />
                  </div>
                ) : (
                  <div className="h-[380px] flex flex-col items-center justify-center p-6 text-center space-y-2 text-slate-400">
                    <WifiOff className="w-6 h-6 text-amber-400" aria-hidden="true" />
                    <div className="text-xs font-semibold text-slate-200">
                      Heatmap Not Provided by Server
                    </div>
                    <div className="text-[11px] leading-relaxed">
                      The active inference endpoint did not include a <code>gradcam_heatmap</code> payload for this scan.
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
            <span className="text-slate-400">Gradient Activation Intensity Scale</span>
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
              <span>Low</span>
              <div className="w-36 h-2.5 rounded-full bg-gradient-to-r from-blue-600 via-teal-400 via-yellow-400 to-red-600" />
              <span>High Influence</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-semibold text-[#0C1B33]">
                Windowing &amp; Layer Controls
              </h2>
              <button
                type="button"
                onClick={() => {
                  setOpacity(60);
                  setBrightness(100);
                  setContrast(105);
                  setZoom(1);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700">Heatmap Opacity</span>
                <span className="font-mono text-slate-600 tabular-nums">
                  {hasHeatmap ? `${opacity}%` : 'N/A'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                disabled={!hasHeatmap}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="w-full accent-teal-600 disabled:opacity-40"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700">Radiograph Brightness</span>
                <span className="font-mono text-slate-600 tabular-nums">{brightness}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={160}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700">Radiograph Contrast</span>
                <span className="font-mono text-slate-600 tabular-nums">{contrast}%</span>
              </div>
              <input
                type="range"
                min={60}
                max={180}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </div>

            {viewMode === 'overlay' && (
              <div className="space-y-2 pt-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-700">Canvas Zoom</span>
                  <span className="font-mono text-slate-600 tabular-nums">{zoom.toFixed(1)}×</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.2).toFixed(1))))}
                    className="flex-1 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="w-4 h-4 text-slate-700" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(1))))}
                    className="flex-1 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="w-4 h-4 text-slate-700" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bg-[#F2F7FD] rounded-xl border border-slate-200 p-5 text-xs text-slate-600 space-y-2 leading-relaxed">
            <div className="font-semibold text-[#0C1B33]">Interpreting Grad-CAM</div>
            <p>
              Warmer zones (red/amber) highlight vertebral regions whose MobileNetV2 convolutional feature maps contributed most strongly to the predicted class ({scan.predictedClass}).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

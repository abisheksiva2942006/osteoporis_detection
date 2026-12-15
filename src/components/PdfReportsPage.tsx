import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  FlaskConical,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { generateClinicalPdfReport } from '../utils/pdfReport';
import { ClassificationLabel, OriginLabel } from './ClassificationLabel';
import { SecureScanImage } from './SecureScanImage';
import type { AppPage, BoneClass, ScanRecord } from '../types/osteoscan';

interface PdfReportsPageProps {
  authToken: string;
  scan: ScanRecord | null;
  availableScans: ScanRecord[];
  onSelectScan: (scan: ScanRecord) => void;
  onNavigate: (page: AppPage) => void;
}

export function PdfReportsPage({
  authToken,
  scan,
  availableScans,
  onSelectScan,
  onNavigate,
}: PdfReportsPageProps) {
  const [generating, setGenerating] = useState(false);
  const [downloadedId, setDownloadedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDownload = async () => {
    if (!scan) return;
    setGenerating(true);
    setError(null);
    setDownloadedId(null);
    try {
      await generateClinicalPdfReport(scan, authToken);
      setDownloadedId(scan.scanId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate PDF report.');
    } finally {
      setGenerating(false);
    }
  };

  if (!scan) {
    return (
      <div className="max-w-4xl space-y-6">
        <h1 className="font-display text-2xl font-bold text-[#0C1B33]">PDF Clinical Reports</h1>
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-4">
          <FileText className="w-10 h-10 text-slate-400 mx-auto" aria-hidden="true" />
          <div className="text-base font-semibold text-[#0C1B33]">No scan selected for export</div>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Register a patient and run a spinal X-ray classification to generate and download a clinical PDF report.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('new-analysis')}
            className="px-4 py-2 rounded-lg bg-[#0C1B33] text-white text-xs font-semibold cursor-pointer"
          >
            Go to New X-Ray Analysis
          </button>
        </div>
      </div>
    );
  }

  const isDemo = scan.recordType === 'DEMO_SAMPLE';
  const classes: BoneClass[] = ['Normal', 'Osteopenia', 'Osteoporosis'];

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0C1B33]">PDF Reports</h1>
          <p className="mt-1 text-sm text-slate-600">
            Preview and export structured diagnostic screening reports containing radiographs, probabilities, Grad-CAM overlays, and disclaimers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {availableScans.length > 1 && (
            <select
              aria-label="Choose scan report"
              value={scan.scanId}
              onChange={(e) => {
                const found = availableScans.find((s) => s.scanId === e.target.value);
                if (found) onSelectScan(found);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              {availableScans.map((s) => (
                <option key={s.scanId} value={s.scanId}>
                  [{s.recordType === 'DEMO_SAMPLE' ? 'DEMO' : 'LIVE'}] {s.scanId} — {s.patientName}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => onNavigate('ai-results')}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0C1B33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to AI Results</span>
          </button>

          <button
            type="button"
            disabled={generating}
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{generating ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {downloadedId === scan.scanId && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center gap-2.5 text-sm text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>PDF report downloaded for {scan.patientName} ({scan.scanId}).</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-[#0C1B33] text-white px-7 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="font-display text-xl font-bold tracking-wide">OSTEOSCAN AI</div>
            <div className="text-xs text-teal-200 mt-0.5">
              Intelligent Bone Health Analysis · Spinal X-Ray Screening Report
            </div>
          </div>
          <div className="text-left sm:text-right text-xs font-mono text-slate-300 space-y-0.5">
            <div>Report ID: {scan.scanId}</div>
            <div>Scan Date: {new Date(scan.scanDate).toLocaleString()}</div>
          </div>
        </div>

        <div className="p-7 space-y-6">
          {isDemo ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 flex items-center gap-2.5 text-xs font-semibold text-amber-950">
              <FlaskConical className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
              <span>DEMO MODE SAMPLE REPORT — SIMULATED PREVIEW DATA ONLY (NOT A LIVE MODEL OUTPUT)</span>
            </div>
          ) : (
            <div className="rounded-lg border border-teal-200 bg-teal-50 p-3.5 flex items-center justify-between text-xs font-semibold text-teal-950">
              <span>LIVE MODEL MODE — ACTUAL MOBILENETV2 MODEL PREDICTION</span>
              <OriginLabel origin="LIVE_MODEL" />
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">Patient ID</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900">{scan.patientId}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Full Name</div>
              <div className="mt-0.5 font-semibold text-slate-900">{scan.patientName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Age / Gender</div>
              <div className="mt-0.5 font-medium text-slate-900 tabular-nums">
                {scan.patientAge} yrs · {scan.patientGender}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Model Architecture</div>
              <div className="mt-0.5 font-medium text-slate-900 truncate">{scan.modelName}</div>
            </div>
            <div className="sm:col-span-2 lg:col-span-4 pt-2 border-t border-slate-200 text-xs text-slate-600">
              <strong className="text-slate-800">Clinical Notes:</strong>{' '}
              {scan.clinicalNotes || 'No clinical notes recorded.'}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-semibold text-[#0C1B33]">
                Three-Class Prediction &amp; Probability Distribution
              </div>
              <ClassificationLabel boneClass={scan.predictedClass} size="md" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {classes.map((cls) => (
                <div key={cls} className="rounded-lg bg-[#F2F7FD] border border-slate-200 p-3.5">
                  <div className="text-xs text-slate-600">{cls}</div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#0C1B33] tabular-nums">
                    {((scan.probabilities[cls] ?? 0) * 100).toFixed(2)}%
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="rounded-lg border border-slate-200 overflow-hidden bg-[#081224]">
              <div className="h-72 flex items-center justify-center p-2">
                <SecureScanImage
                  src={scan.imageUrl}
                  alt="Original spinal X-ray"
                  authToken={authToken}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-700 text-center">
                Original Spinal X-Ray Input
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 overflow-hidden bg-[#081224]">
              <div className="relative h-72 flex items-center justify-center p-2">
                <SecureScanImage
                  src={scan.imageUrl}
                  alt="Spinal X-ray base for Grad-CAM"
                  authToken={authToken}
                  className="max-h-full max-w-full object-contain"
                />
                {scan.gradcamHeatmapDataUrl && (
                  <img
                    src={scan.gradcamHeatmapDataUrl}
                    alt="Grad-CAM activation overlay"
                    className="absolute inset-0 m-auto max-h-full max-w-full object-contain opacity-65 pointer-events-none p-2"
                  />
                )}
              </div>
              <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-700 text-center">
                {scan.gradcamHeatmapDataUrl
                  ? isDemo
                    ? 'Demo Grad-CAM Preview Overlay'
                    : 'Grad-CAM Explainability Overlay'
                  : 'Grad-CAM Heatmap Unavailable'}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex items-start gap-3 text-xs text-slate-600 leading-relaxed">
            <ShieldAlert className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-semibold text-slate-900">
                Model Limitations &amp; Medical Research Screening Disclaimer
              </div>
              <p>
                This MobileNetV2 classifier was trained on a 351-image 3-class spinal radiograph dataset (Normal, Osteopenia, Osteoporosis). Vertebral fracture detection is not currently implemented. OSTEOSCAN AI is a research screening prototype and does not replace DXA bone mineral densitometry or clinical radiological diagnosis.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

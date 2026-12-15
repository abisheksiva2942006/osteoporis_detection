import { useEffect, useState } from 'react';
import {
  Activity,
  BookmarkCheck,
  CheckCircle2,
  Download,
  FileBarChart2,
  FlaskConical,
  Layers,
  Loader2,
  Save,
  ScanLine,
  ShieldAlert,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { saveAuthorizedScan } from '../services/api';
import { generateClinicalPdfReport } from '../utils/pdfReport';
import { ClassificationLabel, OriginLabel } from './ClassificationLabel';
import { SecureScanImage } from './SecureScanImage';
import type {
  AppPage,
  BoneClass,
  ModelHealthStatus,
  PatientRecord,
  ScanRecord,
} from '../types/osteoscan';

interface AIResultsPageProps {
  authToken: string;
  scan: ScanRecord | null;
  availableScans: ScanRecord[];
  patients: PatientRecord[];
  pendingScanFile: File | null;
  modelHealth: ModelHealthStatus | null;
  onSelectScan: (scan: ScanRecord) => void;
  onScanSaved: (savedScan: ScanRecord) => void;
  onNavigate: (page: AppPage) => void;
}

export function AIResultsPage({
  authToken,
  scan,
  availableScans,
  patients,
  pendingScanFile,
  modelHealth,
  onSelectScan,
  onScanSaved,
  onNavigate,
}: AIResultsPageProps) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [savePatientId, setSavePatientId] = useState<string>('');
  const [savingScan, setSavingScan] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [justSavedMsg, setJustSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!scan) return;
    if (
      scan.patientId !== 'UNASSIGNED' &&
      patients.some((p) => p.patientId === scan.patientId)
    ) {
      setSavePatientId(scan.patientId);
    } else if (patients.length > 0) {
      setSavePatientId(patients[0].patientId);
    } else {
      setSavePatientId('');
    }
    setSaveError(null);
  }, [scan, patients]);

  const handleDownloadPdf = async () => {
    if (!scan) return;
    setDownloadingPdf(true);
    try {
      await generateClinicalPdfReport(scan, authToken);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSaveToPatient = async () => {
    if (!scan || !pendingScanFile) return;
    setSaveError(null);
    setJustSavedMsg(null);

    if (!savePatientId) {
      setSaveError('Please select or register a patient before saving this scan.');
      return;
    }

    setSavingScan(true);
    try {
      const saved = await saveAuthorizedScan(authToken, {
        file: pendingScanFile,
        patientId: savePatientId,
        predictedClass: scan.predictedClass,
        probabilities: scan.probabilities,
        gradcamHeatmapDataUrl: scan.gradcamHeatmapDataUrl,
        modelName: scan.modelName,
        inferenceLatencyMs: scan.inferenceLatencyMs,
      });
      setJustSavedMsg(`Saved radiograph and AI prediction to patient ${saved.patientId}.`);
      onScanSaved(saved);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save scan record.');
    } finally {
      setSavingScan(false);
    }
  };

  if (!scan) {
    return (
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0C1B33]">AI Classification Results</h1>
          <p className="mt-1 text-sm text-slate-600">
            Select a completed scan or upload a spinal X-ray to inspect 3-class MobileNetV2 probabilities.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-4">
          {!modelHealth?.connected ? (
            <WifiOff className="w-10 h-10 text-amber-600 mx-auto" aria-hidden="true" />
          ) : (
            <Activity className="w-10 h-10 text-teal-600 mx-auto" aria-hidden="true" />
          )}

          <div className="font-display text-lg font-semibold text-[#0C1B33]">
            {!modelHealth?.connected ? 'AI model not connected' : 'No scan results yet'}
          </div>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            {!modelHealth?.connected
              ? 'Your workspace starts fresh with no pre-loaded predictions. Check your MobileNetV2 model connection in Settings and upload a spinal X-ray to see real 3-class probabilities.'
              : 'Upload a spinal X-ray in New X-Ray Analysis to generate your first classification result.'}
          </p>

          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('new-analysis')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0C1B33] text-white text-xs font-semibold cursor-pointer"
            >
              <ScanLine className="w-4 h-4" aria-hidden="true" />
              <span>Go to New X-Ray Analysis</span>
            </button>
            {!modelHealth?.connected && (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                <span>Configure FastAPI Connection</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isDemo = scan.recordType === 'DEMO_SAMPLE';
  const classes: BoneClass[] = ['Normal', 'Osteopenia', 'Osteoporosis'];

  const barColors: Record<BoneClass, string> = {
    Normal: 'bg-emerald-600',
    Osteopenia: 'bg-amber-500',
    Osteoporosis: 'bg-rose-600',
  };

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0C1B33]">AI Classification Results</h1>
          <div className="mt-1 text-xs text-slate-500 flex flex-wrap items-center gap-2 font-mono">
            <span>{scan.isUnsaved ? 'TRANSIENT PREDICTION (UNSAVED)' : scan.scanId}</span>
            <span aria-hidden="true">·</span>
            <span>{scan.patientId}</span>
            <span aria-hidden="true">·</span>
            <span>{new Date(scan.scanDate).toLocaleString()}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {availableScans.length > 1 && (
            <select
              aria-label="Select scan record"
              value={scan.scanId}
              onChange={(e) => {
                const found = availableScans.find((s) => s.scanId === e.target.value);
                if (found) onSelectScan(found);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {availableScans.map((s) => (
                <option key={s.scanId} value={s.scanId}>
                  [{s.recordType === 'DEMO_SAMPLE' ? 'DEMO' : s.isUnsaved ? 'UNSAVED' : 'LIVE'}] {s.patientName} — {s.predictedClass}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => onNavigate('new-analysis')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0C1B33] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ScanLine className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <span>New X-Ray Analysis</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('gradcam')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileBarChart2 className="w-4 h-4" aria-hidden="true" />
            <span>Open Grad-CAM</span>
          </button>

          <button
            type="button"
            disabled={downloadingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0C1B33] hover:bg-[#15294A] disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {downloadingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {isDemo ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
          <FlaskConical className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm text-amber-950">
            <div className="font-semibold">DEMO MODE — Labelled Sample Data (Not Actual Model Inference)</div>
            <div className="text-xs text-amber-800 mt-0.5">
              This record demonstrates the 3-class result layout and PDF workflow. Connect a live Python FastAPI MobileNetV2 server in Settings to classify real radiographs.
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-teal-950">
            <Activity className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            <span>
              <strong>LIVE MODEL MODE — Experimental AI Research Output (Not a Medical Diagnosis):</strong>{' '}
              Probabilities returned directly by {scan.modelName}
              {scan.inferenceLatencyMs !== null ? ` (${scan.inferenceLatencyMs} ms)` : ''}.
            </span>
          </div>
          <OriginLabel origin="LIVE_MODEL" />
        </div>
      )}

      {justSavedMsg && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 flex items-center gap-2.5 text-xs text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{justSavedMsg}</span>
        </div>
      )}

      {scan.isUnsaved && !isDemo && (
        <div className="rounded-xl border border-sky-200 bg-[#F2F7FD] p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <BookmarkCheck className="w-5 h-5 text-[#0C1B33] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold text-[#0C1B33]">
                  Not Stored on Server Yet — Authorized Save Workflow
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Per privacy safeguards, radiographs and predictions from <code>/api/osteoscan/predict</code> remain in session memory only until you save them to a registered patient record.
                </p>
              </div>
            </div>

            {patients.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('patient-registration')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0C1B33] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Register Patient to Save</span>
              </button>
            )}
          </div>

          {patients.length > 0 && pendingScanFile && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <select
                aria-label="Select patient record for saving scan"
                value={savePatientId}
                onChange={(e) => setSavePatientId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {patients.map((p) => (
                  <option key={p.patientId} value={p.patientId}>
                    {p.patientId} — {p.name} ({p.age}y, {p.gender})
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={savingScan || !savePatientId}
                onClick={handleSaveToPatient}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savingScan ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{savingScan ? 'Saving...' : 'Save to Patient History'}</span>
              </button>
            </div>
          )}

          {saveError && <div className="text-xs text-rose-700 font-medium">{saveError}</div>}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[#0B172A] rounded-xl border border-slate-800 p-5 text-slate-100 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-teal-300">Input Spinal Radiograph</span>
            <OriginLabel origin={scan.recordType} />
          </div>

          <div className="aspect-[3/4] max-h-[420px] w-full rounded-lg bg-[#081224] border border-slate-800 overflow-hidden flex items-center justify-center">
            <SecureScanImage
              src={scan.imageUrl}
              alt={`Spinal X-ray for ${scan.patientName}`}
              authToken={authToken}
              className="w-full h-full object-contain"
            />
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 text-xs text-slate-400 font-mono flex flex-wrap justify-between gap-2">
            <span>{scan.originalFilename}</span>
            <span>{scan.preprocessing.targetSize}</span>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  Predicted Bone Condition (Experimental Research Output)
                </div>
                <div className="mt-2">
                  <ClassificationLabel boneClass={scan.predictedClass} size="lg" />
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-medium text-slate-500">Top Class Score</div>
                <div className="mt-1 font-mono text-3xl font-bold text-[#0C1B33] tabular-nums">
                  {(
                    Math.max(
                      scan.probabilities.Normal,
                      scan.probabilities.Osteopenia,
                      scan.probabilities.Osteoporosis
                    ) * 100
                  ).toFixed(2)}
                  %
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="text-xs font-semibold text-slate-700">
                All Three Model Prediction Scores
              </div>
              {classes.map((cls) => {
                const prob = scan.probabilities[cls] ?? 0;
                const pct = (prob * 100).toFixed(2);
                const isWinner = cls === scan.predictedClass;
                return (
                  <div key={cls} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className={isWinner ? 'font-semibold text-[#0C1B33]' : 'text-slate-600'}>
                        {cls}
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColors[cls]}`}
                        style={{ width: `${Math.max(2, prob * 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-2">
              <div className="text-xs font-semibold text-[#0C1B33]">Patient Information</div>
              <div className="text-sm font-medium text-slate-900">{scan.patientName}</div>
              <div className="text-xs font-mono text-slate-500">
                ID: {scan.patientId}
                {scan.patientAge > 0 ? ` · ${scan.patientAge}y · ${scan.patientGender}` : ''}
              </div>
              <p className="text-xs text-slate-600 pt-1">
                {scan.clinicalNotes || 'No clinical notes recorded.'}
              </p>
            </div>

            <div className="bg-[#F2F7FD] rounded-xl border border-slate-200 p-5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0C1B33]">
                <Layers className="w-4 h-4 text-teal-700" aria-hidden="true" />
                <span>Vertebral Fracture Module</span>
              </div>
              <div className="text-xs font-semibold text-amber-800">
                Not Currently Implemented
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                This modular slot is reserved for a separately trained vertebral fracture detection model and makes no fracture claims in the current release.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-start gap-3 text-xs text-slate-600">
            <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <strong>Experimental AI Research Output — Not a Medical Diagnosis:</strong> Model predictions are experimental research outputs for screening exploration only and must never substitute for DXA bone densitometry or qualified radiological diagnosis.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

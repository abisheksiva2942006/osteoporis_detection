import { useEffect, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Image as ImageIcon,
  Loader2,
  ScanLine,
  ShieldAlert,
  UploadCloud,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import { predictOsteoscanWithProgress } from '../services/api';
import type {
  AppPage,
  ModelHealthStatus,
  PatientRecord,
  ScanRecord,
} from '../types/osteoscan';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

interface NewAnalysisPageProps {
  authToken: string;
  patients: PatientRecord[];
  demoScans: ScanRecord[];
  demoModeEnabled: boolean;
  preselectedPatientId: string | null;
  modelHealth: ModelHealthStatus | null;
  onPredictionSuccess: (scan: ScanRecord, file: File) => void;
  onInspectDemoScan: (scan: ScanRecord) => void;
  onNavigate: (page: AppPage) => void;
}

export function NewAnalysisPage({
  authToken,
  patients,
  demoScans,
  demoModeEnabled,
  preselectedPatientId,
  modelHealth,
  onPredictionSuccess,
  onInspectDemoScan,
  onNavigate,
}: NewAnalysisPageProps) {
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    preselectedPatientId || patients[0]?.patientId || ''
  );
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (preselectedPatientId) {
      setSelectedPatientId(preselectedPatientId);
    } else if (!selectedPatientId && patients.length > 0) {
      setSelectedPatientId(patients[0].patientId);
    }
  }, [preselectedPatientId, patients, selectedPatientId]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const validateAndSetFile = (candidate: File | null) => {
    setErrorMsg(null);
    setErrorDetail(null);
    if (!candidate) return;

    const ext = candidate.name.includes('.')
      ? candidate.name.split('.').pop()?.toLowerCase() || ''
      : '';
    const mime = (candidate.type || '').toLowerCase();
    const allowedExt = ['jpg', 'jpeg', 'jfif', 'png', 'webp'].includes(ext);
    const allowedMime = [
      'image/jpeg',
      'image/jpg',
      'image/pjpeg',
      'image/png',
      'image/x-png',
      'image/webp',
    ].includes(mime);

    // Accept if MIME is a supported image type OR extension is supported and browser provided empty/generic MIME
    const isValidCandidate = allowedMime || (allowedExt && (mime === '' || mime === 'application/octet-stream'));

    if (!isValidCandidate) {
      setErrorMsg(
        'Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP spinal X-ray image.'
      );
      return;
    }
    if (candidate.size > MAX_UPLOAD_BYTES) {
      setErrorMsg('File exceeds the 10 MB upload limit.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const objectUrl = URL.createObjectURL(candidate);
    setFile(candidate);
    setPreviewUrl(objectUrl);
    setUploadProgress(0);

    const img = new Image();
    img.onload = () => {
      setImageDimensions({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.src = objectUrl;
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0] || null;
    validateAndSetFile(dropped);
  };

  const selectedPatient = patients.find((p) => p.patientId === selectedPatientId) || null;

  const handleAnalyze = async () => {
    setErrorMsg(null);
    setErrorDetail(null);

    if (!file) {
      setErrorMsg('Please upload a spinal X-ray image (JPG, PNG, or WEBP up to 10 MB).');
      return;
    }

    setAnalyzing(true);
    setUploadProgress(8);

    try {
      const resp = await predictOsteoscanWithProgress(authToken, file, (pct) =>
        setUploadProgress(pct)
      );

      if (!resp.ok || !resp.predicted_class || !resp.probabilities) {
        setErrorMsg(resp.error || 'AI model not connected');
        setErrorDetail(
          resp.detail ||
            'The MobileNetV2 inference service did not return a valid prediction. No dummy or simulated diagnosis was generated.'
        );
        return;
      }

      const resultPreviewUrl = URL.createObjectURL(file);
      const inferredFormat =
        resp.imageFormat ||
        (file.type.toLowerCase().includes('png')
          ? 'PNG'
          : file.type.toLowerCase().includes('webp')
            ? 'WEBP'
            : 'JPEG');

      const unsavedScan: ScanRecord = {
        scanId: `UNSAVED-${Date.now().toString(36).toUpperCase()}`,
        patientId: selectedPatient?.patientId || 'UNASSIGNED',
        patientName: selectedPatient?.name || 'Unassigned Screening Subject',
        patientAge: selectedPatient?.age ?? 0,
        patientGender: selectedPatient?.gender || 'Other',
        clinicalNotes:
          selectedPatient?.clinicalNotes ||
          'Transient inference preview — not yet saved to patient records.',
        scanDate: new Date().toISOString(),
        imageUrl: resultPreviewUrl,
        originalFilename: file.name,
        fileSizeBytes: resp.fileSizeBytes ?? file.size,
        imageFormat: inferredFormat,
        preprocessing: {
          targetSize: '224 × 224 px',
          colorSpace: 'RGB (3-channel)',
          normalization: 'tf.keras.applications.mobilenet_v2.preprocess_input ([-1, 1])',
        },
        predictedClass: resp.predicted_class,
        probabilities: resp.probabilities,
        gradcamHeatmapDataUrl: resp.gradcam_heatmap ?? null,
        recordType: 'LIVE_MODEL',
        modelName: resp.model_name || 'MobileNetV2 (TensorFlow / Keras · 3-Class)',
        inferenceLatencyMs: resp.inferenceLatencyMs ?? null,
        isUnsaved: true,
      };

      onPredictionSuccess(unsavedScan, file);
    } catch (err) {
      setErrorMsg('AI model not connected');
      setErrorDetail(
        err instanceof Error ? err.message : 'Unable to reach /api/osteoscan/predict.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0C1B33]">New X-Ray Analysis</h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a lumbar spinal radiograph (JPG, PNG, or WEBP up to 10 MB) for live MobileNetV2 3-class classification.
          </p>
        </div>

        <div className="text-xs font-medium flex items-center gap-2">
          {modelHealth?.connected ? (
            <span className="text-teal-700 font-semibold">LIVE MODEL MODE Ready</span>
          ) : (
            <span className="text-amber-700 font-semibold">AI model not connected</span>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1 text-sm text-rose-900">
            <div className="font-semibold">{errorMsg}</div>
            {errorDetail && <div className="text-xs text-rose-800 mt-1">{errorDetail}</div>}
            {errorMsg === 'AI model not connected' && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="px-3 py-1.5 rounded-md bg-white border border-rose-300 text-xs font-semibold text-rose-900 hover:bg-rose-100 cursor-pointer"
                >
                  Check Model Status in Settings
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#0C1B33]">
                1. Assign Patient (Optional for Screening · Required to Save)
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('patient-registration')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Register New Patient</span>
              </button>
            </div>

            {patients.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-[#F2F7FD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-700">
                  No registered patients yet. You can run an unsaved AI screening right away or register a patient to store results in Patient History.
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('patient-registration')}
                  className="px-3.5 py-2 rounded-lg bg-[#0C1B33] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Register Patient
                </button>
              </div>
            ) : (
              <div>
                <select
                  aria-label="Select Registered Patient"
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="">-- Run without storing to patient record --</option>
                  {patients.map((p) => (
                    <option key={p.patientId} value={p.patientId}>
                      {p.patientId} — {p.name} ({p.age}y, {p.gender})
                    </option>
                  ))}
                </select>
                {selectedPatient?.clinicalNotes && (
                  <p className="mt-2 text-xs text-slate-500">
                    Clinical Note: {selectedPatient.clinicalNotes}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h2 className="font-display text-base font-semibold text-[#0C1B33]">
              2. Upload Spinal X-Ray Image
            </h2>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
                dragging
                  ? 'border-teal-500 bg-teal-50/60'
                  : 'border-slate-300 bg-[#F2F7FD]/70 hover:border-teal-500'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.jfif,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => validateAndSetFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <UploadCloud className="w-9 h-9 text-teal-700 mx-auto" aria-hidden="true" />
              <div className="mt-3 text-sm font-semibold text-[#0C1B33]">
                Drag &amp; drop spinal X-ray here, or click to browse
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Supported formats: JPG, JPEG, PNG, WEBP · Maximum size 10 MB
              </div>
            </div>

            {file && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ImageIcon className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{file.name}</div>
                    <div className="text-xs font-mono text-slate-500 tabular-nums">
                      {(file.size / 1024).toFixed(1)} KB
                      {imageDimensions ? ` · ${imageDimensions.width} × ${imageDimensions.height} px` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    if (previewUrl) URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                    setImageDimensions(null);
                    setUploadProgress(0);
                  }}
                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200 cursor-pointer"
                  aria-label="Clear selected X-ray"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {uploadProgress > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>{analyzing ? 'Running MobileNetV2 & Grad-CAM Inference...' : 'Upload Complete'}</span>
                  <span className="font-mono tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-teal-600 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={analyzing || !file}
                onClick={handleAnalyze}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0C1B33] hover:bg-[#15294A] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {analyzing ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ScanLine className="w-4 h-4 text-teal-300" aria-hidden="true" />
                )}
                <span>{analyzing ? 'Analyzing via MobileNetV2...' : 'Analyze X-Ray'}</span>
              </button>

              {demoModeEnabled && demoScans[0] && (
                <button
                  type="button"
                  onClick={() => onInspectDemoScan(demoScans[0])}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-950 transition-colors cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Preview Demo Sample</span>
                </button>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-600">
              <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Experimental AI Research Output:</strong> Prediction is returned directly by your trained MobileNetV2 model without saving the radiograph unless you confirm saving to a patient record. Not a medical diagnosis.
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#0B172A] rounded-xl border border-slate-800 p-5 text-slate-100">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-teal-300">Radiograph Input Preview</span>
              <span className="text-[11px] font-mono text-slate-400">
                {imageDimensions ? `${imageDimensions.width}×${imageDimensions.height}` : 'Awaiting image'}
              </span>
            </div>

            <div className="aspect-[3/4] max-h-[360px] w-full rounded-lg bg-[#081224] border border-slate-800 flex items-center justify-center overflow-hidden">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Uploaded spinal X-ray preview"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center p-6 text-slate-500 text-xs space-y-2">
                  <ImageIcon className="w-8 h-8 mx-auto text-slate-600" aria-hidden="true" />
                  <div>Uploaded JPG/PNG/WEBP radiograph will appear here</div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0C1B33]">
              <CheckCircle2 className="w-4 h-4 text-teal-600" aria-hidden="true" />
              <span>Model Preprocessing Contract</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Radiographs are passed intact to <code>/api/osteoscan/predict</code> and preprocessed identically to your trained <code>osteoscan_model.keras</code> pipeline:
            </p>
            <div className="rounded-lg bg-[#F2F7FD] border border-slate-200 p-3 text-xs font-mono text-slate-700 space-y-1">
              <div>1. Color Space: RGB (3-channel)</div>
              <div>2. Target Resolution: 224 × 224 px</div>
              <div>3. Scaling: mobilenet_v2.preprocess_input [-1, 1]</div>
              <div>4. Output Classes: Normal, Osteopenia, Osteoporosis</div>
            </div>

            {!modelHealth?.connected && (
              <div className="pt-1 flex items-start gap-2 text-xs text-amber-800">
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {modelHealth?.reason ||
                    'Model runtime is still initializing or unavailable. Refresh or check Settings.'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

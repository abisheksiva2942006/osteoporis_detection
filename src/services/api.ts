import type {
  AuthUser,
  BoneClass,
  GenderOption,
  ModelHealthStatus,
  PatientRecord,
  ScanProbabilities,
  ScanRecord,
  SettingsState,
} from '../types/osteoscan';

export interface AnalyzeResponse {
  ok: boolean;
  connected: boolean;
  mode?: 'LIVE_MODEL';
  scan?: ScanRecord;
  error?: string;
  detail?: string;
}

export interface PredictResponse {
  ok: boolean;
  connected: boolean;
  mode?: 'LIVE_MODEL';
  predicted_class?: BoneClass;
  probabilities?: ScanProbabilities;
  gradcam_heatmap?: string | null;
  model_name?: string;
  inferenceLatencyMs?: number | null;
  imageFormat?: 'JPEG' | 'PNG' | 'WEBP';
  fileSizeBytes?: number;
  rawPrediction?: Record<string, unknown>;
  error?: string;
  detail?: string;
}

export interface AuthResponse {
  ok: boolean;
  token: string;
  user: AuthUser;
}

function authHeaders(token: string | null, extra: Record<string, string> = {}): Record<string, string> {
  if (!token) return extra;
  return {
    ...extra,
    Authorization: `Bearer ${token}`,
  };
}

export async function registerUser(payload: {
  fullName: string;
  email: string;
  role: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as Partial<AuthResponse> & { error?: string };
  if (!res.ok || !data.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Account registration failed.');
  }
  return { ok: true, token: data.token, user: data.user };
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as Partial<AuthResponse> & { error?: string };
  if (!res.ok || !data.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Sign in failed.');
  }
  return { ok: true, token: data.token, user: data.user };
}

export async function fetchModelHealth(token: string | null): Promise<ModelHealthStatus> {
  const res = await fetch('/api/osteoscan/health', {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error('Failed to check AI model health.');
  }
  return res.json() as Promise<ModelHealthStatus>;
}

export async function fetchPatients(token: string): Promise<PatientRecord[]> {
  const res = await fetch('/api/patients', {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error('Failed to load registered patients.');
  const data = (await res.json()) as { patients: PatientRecord[] };
  return data.patients;
}

export async function registerPatient(
  token: string,
  payload: {
    patientId: string;
    name: string;
    age: number;
    gender: GenderOption;
    clinicalNotes: string;
  }
): Promise<PatientRecord> {
  const res = await fetch('/api/patients', {
    method: 'POST',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { ok?: boolean; patient?: PatientRecord; error?: string };
  if (!res.ok || !data.patient) {
    throw new Error(data.error || 'Failed to register patient.');
  }
  return data.patient;
}

export async function deletePatient(token: string, patientId: string): Promise<void> {
  const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to delete patient.');
  }
}

export async function fetchScans(token: string): Promise<ScanRecord[]> {
  const res = await fetch('/api/scans', {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error('Failed to load scan history.');
  const data = (await res.json()) as { scans: ScanRecord[] };
  return data.scans;
}

export async function saveAuthorizedScan(
  token: string,
  payload: {
    file: File;
    patientId: string;
    predictedClass: BoneClass;
    probabilities: ScanProbabilities;
    gradcamHeatmapDataUrl: string | null;
    modelName: string;
    inferenceLatencyMs: number | null;
  }
): Promise<ScanRecord> {
  const form = new FormData();
  form.append('file', payload.file);
  form.append('patientId', payload.patientId);
  form.append('predictedClass', payload.predictedClass);
  form.append('probNormal', String(payload.probabilities.Normal));
  form.append('probOsteopenia', String(payload.probabilities.Osteopenia));
  form.append('probOsteoporosis', String(payload.probabilities.Osteoporosis));
  if (payload.gradcamHeatmapDataUrl) {
    form.append('gradcamHeatmapDataUrl', payload.gradcamHeatmapDataUrl);
  }
  form.append('modelName', payload.modelName);
  if (payload.inferenceLatencyMs !== null) {
    form.append('inferenceLatencyMs', String(payload.inferenceLatencyMs));
  }

  const res = await fetch('/api/scans', {
    method: 'POST',
    headers: authHeaders(token),
    body: form,
  });
  const data = (await res.json()) as { ok?: boolean; scan?: ScanRecord; error?: string };
  if (!res.ok || !data.scan) {
    throw new Error(data.error || 'Failed to save scan record.');
  }
  return data.scan;
}

export async function deleteScan(token: string, scanId: string): Promise<void> {
  const res = await fetch(`/api/scans/${encodeURIComponent(scanId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to delete scan record.');
  }
}

export async function fetchSettings(token: string): Promise<SettingsState> {
  const res = await fetch('/api/settings', {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error('Failed to load settings.');
  return res.json() as Promise<SettingsState>;
}

export async function saveSettings(
  token: string,
  fastApiUrl: string
): Promise<{ ok: boolean; fastApiUrl: string; updatedAt: string }> {
  const res = await fetch('/api/settings', {
    method: 'POST',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ fastApiUrl }),
  });
  const data = (await res.json()) as {
    ok: boolean;
    fastApiUrl?: string;
    updatedAt?: string;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Failed to save FastAPI endpoint.');
  }
  return {
    ok: true,
    fastApiUrl: data.fastApiUrl ?? '',
    updatedAt: data.updatedAt ?? new Date().toISOString(),
  };
}

export function predictOsteoscanWithProgress(
  token: string,
  file: File,
  onProgress: (percent: number) => void
): Promise<PredictResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/osteoscan/predict');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.min(95, Math.round((event.loaded / event.total) * 90));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      onProgress(100);
      try {
        const parsed = JSON.parse(xhr.responseText) as PredictResponse;
        resolve(parsed);
      } catch {
        reject(new Error('Invalid response from /api/osteoscan/predict.'));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while connecting to /api/osteoscan/predict.'));
    };

    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}

export async function resolveProtectedImageUrl(src: string, token: string | null): Promise<string> {
  if (!src.startsWith('/api/uploads/')) {
    return src;
  }
  if (!token) {
    throw new Error('Authentication required to view radiograph.');
  }
  const res = await fetch(src, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error('Unable to load radiograph.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

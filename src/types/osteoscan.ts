export type BoneClass = 'Normal' | 'Osteopenia' | 'Osteoporosis';
export type GenderOption = 'Female' | 'Male' | 'Other';
export type RecordOrigin = 'LIVE_MODEL' | 'DEMO_SAMPLE';

export type AppPage =
  | 'open-source'
  | 'dashboard'
  | 'patient-registration'
  | 'new-analysis'
  | 'ai-results'
  | 'gradcam'
  | 'patient-history'
  | 'scan-history'
  | 'pdf-reports'
  | 'settings';

export interface AuthUser {
  userId: string;
  fullName: string;
  email: string;
  role: string;
}

export interface PatientRecord {
  patientId: string;
  name: string;
  age: number;
  gender: GenderOption;
  clinicalNotes: string;
  createdAt: string;
  updatedAt: string;
  origin?: RecordOrigin;
}

export interface ScanProbabilities {
  Normal: number;
  Osteopenia: number;
  Osteoporosis: number;
}

export interface ScanRecord {
  scanId: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender: GenderOption;
  clinicalNotes: string;
  scanDate: string;
  imageUrl: string;
  originalFilename: string;
  fileSizeBytes: number;
  imageFormat: 'JPEG' | 'PNG' | 'WEBP';
  preprocessing: {
    targetSize: string;
    colorSpace: string;
    normalization: string;
  };
  predictedClass: BoneClass;
  probabilities: ScanProbabilities;
  gradcamHeatmapDataUrl: string | null;
  recordType: RecordOrigin;
  modelName: string;
  inferenceLatencyMs: number | null;
  isUnsaved?: boolean;
}

export interface ModelHealthStatus {
  connected: boolean;
  configured: boolean;
  source: 'env' | 'settings' | 'embedded' | 'none';
  endpointDisplay: string;
  modelName: string;
  classes: BoneClass[];
  fractureModule: {
    implemented: boolean;
    status: string;
  };
  persistenceMode: string;
  message: string;
  reason?: string;
}

export interface SettingsState {
  fastApiUrl: string;
  envConfigured: boolean;
  effectiveSource: 'env' | 'settings' | 'embedded' | 'none';
  updatedAt: string | null;
}

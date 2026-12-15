import type { PatientRecord, ScanRecord } from '../types/osteoscan';

export const DEMO_XRAY_ASSET = '/src/assets/images/demo_lumbar_xray_1797267653020.jpg';
export const HERO_WORKSTATION_ASSET = '/src/assets/images/hero_radiology_workstation_1797267653772.jpg';

/**
 * Generates an illustrative RGBA activation map ONLY for strictly labelled DEMO MODE previews.
 * Live model scans always use the real Grad-CAM heatmap returned by the FastAPI MobileNetV2 service.
 */
export function buildDemoIllustrativeOverlay(focusYRatio: number): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 224;
  canvas.height = 224;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const cx = 112;
  const cy = Math.round(224 * focusYRatio);
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 74);
  grad.addColorStop(0, 'rgba(220, 38, 38, 0.78)');
  grad.addColorStop(0.32, 'rgba(249, 115, 22, 0.62)');
  grad.addColorStop(0.62, 'rgba(250, 204, 21, 0.42)');
  grad.addColorStop(0.85, 'rgba(20, 184, 166, 0.22)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 224, 224);

  const secondary = ctx.createRadialGradient(cx, Math.min(200, cy + 44), 4, cx, Math.min(200, cy + 44), 46);
  secondary.addColorStop(0, 'rgba(249, 115, 22, 0.48)');
  secondary.addColorStop(0.6, 'rgba(234, 179, 8, 0.22)');
  secondary.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = secondary;
  ctx.fillRect(0, 0, 224, 224);

  return canvas.toDataURL('image/png');
}

export const DEMO_PATIENTS: PatientRecord[] = [
  {
    patientId: 'DEMO-PT-101',
    name: 'Elena Vance (Sample)',
    age: 64,
    gender: 'Female',
    clinicalNotes: 'DEMO SAMPLE — Post-menopausal bone density screening referral. No clinical fracture history.',
    createdAt: '2026-12-08T09:15:00.000Z',
    updatedAt: '2026-12-08T09:15:00.000Z',
    origin: 'DEMO_SAMPLE',
  },
  {
    patientId: 'DEMO-PT-102',
    name: 'Marcus Sterling (Sample)',
    age: 57,
    gender: 'Male',
    clinicalNotes: 'DEMO SAMPLE — Routine lumbar spine evaluation following mild lower back stiffness.',
    createdAt: '2026-12-10T11:30:00.000Z',
    updatedAt: '2026-12-10T11:30:00.000Z',
    origin: 'DEMO_SAMPLE',
  },
  {
    patientId: 'DEMO-PT-103',
    name: 'Priya Nair (Sample)',
    age: 41,
    gender: 'Female',
    clinicalNotes: 'DEMO SAMPLE — Baseline lumbar trabecular architecture check prior to endurance training program.',
    createdAt: '2026-12-12T14:20:00.000Z',
    updatedAt: '2026-12-12T14:20:00.000Z',
    origin: 'DEMO_SAMPLE',
  },
];

export function createDemoScans(): ScanRecord[] {
  return [
    {
      scanId: 'DEMO-SCAN-901',
      patientId: 'DEMO-PT-101',
      patientName: 'Elena Vance (Sample)',
      patientAge: 64,
      patientGender: 'Female',
      clinicalNotes: 'DEMO SAMPLE — Illustrative Osteoporosis classification preview.',
      scanDate: '2026-12-12T10:12:00.000Z',
      imageUrl: DEMO_XRAY_ASSET,
      originalFilename: 'demo_lumbar_ap_101.jpg',
      fileSizeBytes: 342800,
      imageFormat: 'JPEG',
      preprocessing: {
        targetSize: '224 × 224 px',
        colorSpace: 'RGB (3-channel)',
        normalization: 'tf.keras.applications.mobilenet_v2.preprocess_input ([-1, 1])',
      },
      predictedClass: 'Osteoporosis',
      probabilities: {
        Normal: 0.042,
        Osteopenia: 0.146,
        Osteoporosis: 0.812,
      },
      gradcamHeatmapDataUrl: buildDemoIllustrativeOverlay(0.46),
      recordType: 'DEMO_SAMPLE',
      modelName: 'DEMO PREVIEW (Simulated Sample — Not Live Inference)',
      inferenceLatencyMs: null,
    },
    {
      scanId: 'DEMO-SCAN-902',
      patientId: 'DEMO-PT-102',
      patientName: 'Marcus Sterling (Sample)',
      patientAge: 57,
      patientGender: 'Male',
      clinicalNotes: 'DEMO SAMPLE — Illustrative Osteopenia classification preview.',
      scanDate: '2026-12-11T15:40:00.000Z',
      imageUrl: DEMO_XRAY_ASSET,
      originalFilename: 'demo_lumbar_ap_102.jpg',
      fileSizeBytes: 318400,
      imageFormat: 'JPEG',
      preprocessing: {
        targetSize: '224 × 224 px',
        colorSpace: 'RGB (3-channel)',
        normalization: 'tf.keras.applications.mobilenet_v2.preprocess_input ([-1, 1])',
      },
      predictedClass: 'Osteopenia',
      probabilities: {
        Normal: 0.184,
        Osteopenia: 0.692,
        Osteoporosis: 0.124,
      },
      gradcamHeatmapDataUrl: buildDemoIllustrativeOverlay(0.54),
      recordType: 'DEMO_SAMPLE',
      modelName: 'DEMO PREVIEW (Simulated Sample — Not Live Inference)',
      inferenceLatencyMs: null,
    },
    {
      scanId: 'DEMO-SCAN-903',
      patientId: 'DEMO-PT-103',
      patientName: 'Priya Nair (Sample)',
      patientAge: 41,
      patientGender: 'Female',
      clinicalNotes: 'DEMO SAMPLE — Illustrative Normal bone density preview.',
      scanDate: '2026-12-10T08:45:00.000Z',
      imageUrl: DEMO_XRAY_ASSET,
      originalFilename: 'demo_lumbar_ap_103.jpg',
      fileSizeBytes: 298500,
      imageFormat: 'JPEG',
      preprocessing: {
        targetSize: '224 × 224 px',
        colorSpace: 'RGB (3-channel)',
        normalization: 'tf.keras.applications.mobilenet_v2.preprocess_input ([-1, 1])',
      },
      predictedClass: 'Normal',
      probabilities: {
        Normal: 0.914,
        Osteopenia: 0.068,
        Osteoporosis: 0.018,
      },
      gradcamHeatmapDataUrl: buildDemoIllustrativeOverlay(0.38),
      recordType: 'DEMO_SAMPLE',
      modelName: 'DEMO PREVIEW (Simulated Sample — Not Live Inference)',
      inferenceLatencyMs: null,
    },
  ];
}

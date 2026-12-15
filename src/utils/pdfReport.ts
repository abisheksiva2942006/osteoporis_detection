import { jsPDF } from 'jspdf';
import { resolveProtectedImageUrl } from '../services/api';
import type { ScanRecord } from '../types/osteoscan';

async function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function renderCompositeDataUrl(
  baseSrc: string,
  heatmapSrc: string | null,
  opacity: number,
  authToken: string | null
): Promise<string | null> {
  let safeBaseUrl = baseSrc;
  let createdBlob = false;
  try {
    safeBaseUrl = await resolveProtectedImageUrl(baseSrc, authToken);
    createdBlob = baseSrc.startsWith('/api/uploads/') && safeBaseUrl.startsWith('blob:');
  } catch {
    return null;
  }

  const baseImg = await loadImageElement(safeBaseUrl);
  if (createdBlob) URL.revokeObjectURL(safeBaseUrl);
  if (!baseImg) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#081224';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const scale = Math.min(canvas.width / baseImg.width, canvas.height / baseImg.height);
  const drawW = baseImg.width * scale;
  const drawH = baseImg.height * scale;
  const dx = (canvas.width - drawW) / 2;
  const dy = (canvas.height - drawH) / 2;

  ctx.drawImage(baseImg, dx, dy, drawW, drawH);

  if (heatmapSrc) {
    const heatImg = await loadImageElement(heatmapSrc);
    if (heatImg) {
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.drawImage(heatImg, dx, dy, drawW, drawH);
      ctx.restore();
    }
  }

  return canvas.toDataURL('image/jpeg', 0.92);
}

export async function generateClinicalPdfReport(
  scan: ScanRecord,
  authToken: string | null = null
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const isDemo = scan.recordType === 'DEMO_SAMPLE';

  doc.setFillColor(12, 27, 51);
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('OSTEOSCAN AI', margin, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(153, 246, 228);
  doc.text('Intelligent Bone Health Analysis · Spinal X-Ray Screening Report', margin, 18.5);

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8.5);
  doc.text(`Report ID: ${scan.scanId}`, pageWidth - margin, 12, { align: 'right' });
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth - margin, 18.5, { align: 'right' });

  let y = 35;

  if (isDemo) {
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(217, 119, 6);
    doc.rect(margin, y, contentWidth, 9, 'FD');
    doc.setTextColor(146, 64, 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      'DEMO MODE SAMPLE REPORT — SIMULATED PREVIEW DATA ONLY (NOT A LIVE MODEL PREDICTION)',
      margin + 3,
      y + 5.8
    );
  } else {
    doc.setFillColor(240, 253, 250);
    doc.setDrawColor(13, 148, 136);
    doc.rect(margin, y, contentWidth, 9, 'FD');
    doc.setTextColor(15, 118, 110);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      'LIVE MODEL MODE — ACTUAL MOBILENETV2 MODEL INFERENCE OUTPUT',
      margin + 3,
      y + 5.8
    );
  }

  y += 14;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, contentWidth, 34, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Patient & Study Details', margin + 4, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Patient ID: ${scan.patientId}`, margin + 4, y + 14);
  doc.text(`Full Name: ${scan.patientName}`, margin + 68, y + 14);
  doc.text(`Age / Gender: ${scan.patientAge} yrs / ${scan.patientGender}`, margin + 4, y + 20);
  doc.text(`Scan Date: ${new Date(scan.scanDate).toLocaleString()}`, margin + 68, y + 20);

  const notesText = scan.clinicalNotes ? scan.clinicalNotes : 'No clinical notes recorded.';
  const wrappedNotes = doc.splitTextToSize(`Clinical Notes: ${notesText}`, contentWidth - 8);
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  doc.text(wrappedNotes.slice(0, 2), margin + 4, y + 26.5);

  y += 40;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('AI Bone Condition Classification (3-Class MobileNetV2)', margin, y);
  y += 5;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, contentWidth, 34, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  if (scan.predictedClass === 'Normal') doc.setTextColor(22, 163, 74);
  else if (scan.predictedClass === 'Osteopenia') doc.setTextColor(217, 119, 6);
  else doc.setTextColor(220, 38, 38);

  doc.text(`Predicted Class: ${scan.predictedClass}`, margin + 4, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Model: ${scan.modelName}`, margin + 4, y + 14);
  doc.text(
    `Preprocessing: ${scan.preprocessing.targetSize} · ${scan.preprocessing.colorSpace}`,
    margin + 4,
    y + 19.5
  );

  const classes: Array<'Normal' | 'Osteopenia' | 'Osteoporosis'> = [
    'Normal',
    'Osteopenia',
    'Osteoporosis',
  ];
  classes.forEach((cls, idx) => {
    const prob = scan.probabilities[cls] ?? 0;
    const pct = (prob * 100).toFixed(2);
    const barY = y + 6 + idx * 9;
    const barX = margin + 96;
    doc.setFont('helvetica', cls === scan.predictedClass ? 'bold' : 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(cls, barX, barY + 3);
    doc.text(`${pct}%`, pageWidth - margin - 4, barY + 3, { align: 'right' });

    doc.setFillColor(226, 232, 240);
    doc.rect(barX + 26, barY, 42, 3.5, 'F');
    if (cls === 'Normal') doc.setFillColor(22, 163, 74);
    else if (cls === 'Osteopenia') doc.setFillColor(217, 119, 6);
    else doc.setFillColor(220, 38, 38);
    doc.rect(barX + 26, barY, Math.max(1, 42 * prob), 3.5, 'F');
  });

  y += 41;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Radiographic & Explainable AI (Grad-CAM) Visuals', margin, y);
  y += 4;

  const imgBoxW = (contentWidth - 6) / 2;
  const imgBoxH = 74;

  const originalComposite = await renderCompositeDataUrl(scan.imageUrl, null, 0, authToken);
  const gradcamComposite = scan.gradcamHeatmapDataUrl
    ? await renderCompositeDataUrl(scan.imageUrl, scan.gradcamHeatmapDataUrl, 0.58, authToken)
    : null;

  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, imgBoxW, imgBoxH + 8, 'S');
  if (originalComposite) {
    doc.addImage(originalComposite, 'JPEG', margin + 2, y + 2, imgBoxW - 4, imgBoxH - 2);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Original Spinal X-Ray Input', margin + imgBoxW / 2, y + imgBoxH + 5, { align: 'center' });

  const rightX = margin + imgBoxW + 6;
  doc.rect(rightX, y, imgBoxW, imgBoxH + 8, 'S');
  if (gradcamComposite) {
    doc.addImage(gradcamComposite, 'JPEG', rightX + 2, y + 2, imgBoxW - 4, imgBoxH - 2);
    doc.text(
      isDemo ? 'Demo Grad-CAM Preview Overlay' : 'Grad-CAM Activation Overlay',
      rightX + imgBoxW / 2,
      y + imgBoxH + 5,
      { align: 'center' }
    );
  } else {
    doc.setFontSize(8.5);
    doc.text(
      'Grad-CAM heatmap not provided by inference server.',
      rightX + imgBoxW / 2,
      y + imgBoxH / 2,
      { align: 'center' }
    );
  }

  y += imgBoxH + 15;

  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, contentWidth, 38, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Model Limitations & Medical Research Screening Disclaimer', margin + 4, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const disclaimer =
    '1. Model Scope: MobileNetV2 classifier trained on a 351-image 3-class spinal X-ray dataset (Normal, Osteopenia, Osteoporosis). ' +
    'Performance depends on radiograph acquisition quality, patient positioning, and domain alignment.\n' +
    '2. Vertebral Fracture Module: Not currently implemented; fracture assessment must be performed independently by a radiologist.\n' +
    '3. Medical Disclaimer: OSTEOSCAN AI is a research and clinical decision-support screening prototype. Outputs are NOT a standalone ' +
    'medical diagnosis and do NOT replace DXA bone mineral densitometry or certified radiological interpretation.';

  const wrappedDisclaimer = doc.splitTextToSize(disclaimer, contentWidth - 8);
  doc.text(wrappedDisclaimer, margin + 4, y + 12.5);

  const safePatient = scan.patientId.replace(/[^A-Za-z0-9_-]/g, '_');
  doc.save(`OSTEOSCAN_Report_${safePatient}_${scan.scanId}.pdf`);
}

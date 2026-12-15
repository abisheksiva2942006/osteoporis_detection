import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bone,
  Database,
  FileCheck2,
  Layers,
  Lock,
  Microscope,
  ShieldAlert,
} from 'lucide-react';
import { HERO_WORKSTATION_ASSET } from '../data/demoRecords';
import type { AppPage, ModelHealthStatus } from '../types/osteoscan';

interface OpenSourcePageProps {
  onNavigate: (page: AppPage) => void;
  modelHealth: ModelHealthStatus | null;
  isAuthenticated: boolean;
}

export function OpenSourcePage({
  onNavigate,
  modelHealth,
  isAuthenticated,
}: OpenSourcePageProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#0C1B33] whitespace-nowrap shrink-0"
          >
            OSTEOSCAN AI
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#dataset"
              className="hover:text-[#0C1B33] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Dataset
            </a>
            <a
              href="#architecture"
              className="hover:text-[#0C1B33] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#explainability"
              className="hover:text-[#0C1B33] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Explainability
            </a>
            <a
              href="#disclaimer"
              className="hover:text-[#0C1B33] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Disclaimer
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Return to Workspace' : 'Sign In / Start Fresh'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="bg-[#F2F7FD] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="text-xs font-medium text-teal-800 flex flex-wrap items-center gap-2">
              <span>Open Source Medical AI Research Platform</span>
              <span aria-hidden="true">·</span>
              <span>Intelligent Bone Health Analysis</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-[#0C1B33] leading-[1.14] text-balance">
              Osteoporosis Detection and Bone Condition Classification Using Explainable Artificial Intelligence
            </h1>

            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              OSTEOSCAN AI is a clinical screening interface for lumbar spinal radiographs. Sign in to launch your own private workspace connecting a secure Node.js gateway to a separately trained MobileNetV2 TensorFlow/Keras FastAPI inference service for{' '}
              <strong className="font-semibold text-slate-900">Normal</strong>,{' '}
              <strong className="font-semibold text-slate-900">Osteopenia</strong>, and{' '}
              <strong className="font-semibold text-slate-900">Osteoporosis</strong>{' '}
              screening with real Grad-CAM overlays.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('new-analysis')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0C1B33] hover:bg-[#15294A] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{isAuthenticated ? 'New X-Ray Analysis' : 'Sign In & Start Fresh'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Clinical Dashboard</span>
              </button>
            </div>

            <div className="pt-2 text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <span>
                Inference Bridge:{' '}
                <strong className={modelHealth?.connected ? 'text-teal-700' : 'text-amber-700'}>
                  {modelHealth?.connected
                    ? modelHealth.source === 'embedded'
                      ? 'Built-in Model Active (osteoscan_model.keras)'
                      : 'Live FastAPI Connected'
                    : 'AI model not connected'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>3-Class MobileNetV2</span>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="w-full rounded-xl overflow-hidden border border-slate-200 bg-[#0C1B33] shadow-sm min-h-[280px]">
              {!imgFailed ? (
                <img
                  src={HERO_WORKSTATION_ASSET}
                  alt="Radiologist inspecting lumbar spine densitometry workstation"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-10 text-slate-300 bg-gradient-to-br from-[#0C1B33] to-[#15294A]">
                  <Bone className="w-12 h-12 text-teal-400 mb-3" />
                  <div className="font-display font-semibold text-white">
                    OSTEOSCAN AI Radiology Workstation
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    Spinal X-Ray Screening &amp; Grad-CAM Visualization
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-6 pb-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">Training Cohort Size</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-[#0C1B33] tabular-nums">
                351 Images
              </div>
              <div className="mt-1 text-xs text-slate-500">Trained externally in Google Colab</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">Target Classification</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-[#0C1B33] tabular-nums">
                3 Classes
              </div>
              <div className="mt-1 text-xs text-slate-500">Normal · Osteopenia · Osteoporosis</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">Backbone Architecture</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-teal-700 tabular-nums">
                MobileNetV2
              </div>
              <div className="mt-1 text-xs text-slate-500">224×224 RGB TensorFlow / Keras</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs font-medium text-slate-500">Explainability Method</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-[#0C1B33] tabular-nums">
                Grad-CAM
              </div>
              <div className="mt-1 text-xs text-slate-500">Real gradient-weighted overlays</div>
            </div>
          </div>
        </div>
      </section>

      <section id="dataset" className="max-w-7xl mx-auto px-6 py-16 border-b border-slate-200">
        <div className="max-w-3xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0C1B33] text-balance">
            Three-Class Spinal Radiograph Dataset &amp; Training Boundary
          </h2>
          <p className="mt-3 text-slate-600 leading-relaxed">
            The labelled spinal X-ray dataset comprises 351 diagnostic image files trained separately in Google Colab. Raw training images are intentionally not bundled inside this web application; instead, your exported Keras model is served securely via Python FastAPI.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="text-xs font-mono text-emerald-700 font-semibold">Class 01</div>
            <h3 className="mt-2 font-display text-lg font-semibold text-[#0C1B33]">Normal Bone Density</h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Preserved vertebral trabecular microarchitecture and cortical bone thickness within expected normative radiographic ranges.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="text-xs font-mono text-amber-700 font-semibold">Class 02</div>
            <h3 className="mt-2 font-display text-lg font-semibold text-[#0C1B33]">Osteopenia</h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Early-stage bone mineral density reduction showing subtle trabecular thinning that warrants preventive clinical follow-up or DXA confirmation.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="text-xs font-mono text-rose-700 font-semibold">Class 03</div>
            <h3 className="mt-2 font-display text-lg font-semibold text-[#0C1B33]">Osteoporosis</h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Marked radiographic radiolucency and cortical attenuation associated with elevated fragility risk requiring specialist evaluation.
            </p>
          </div>
        </div>
      </section>

      <section id="architecture" className="max-w-7xl mx-auto px-6 py-16 border-b border-slate-200">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0C1B33]">
              Full-Stack Clinical Inference Pipeline
            </h2>
            <p className="mt-3 text-slate-600 leading-relaxed">
              Every uploaded spinal radiograph passes through strict file validation and exact MobileNetV2 preprocessing before reaching the FastAPI model server. If the AI service is offline, OSTEOSCAN AI explicitly reports <span className="font-mono text-sm text-slate-900">&quot;AI model not connected&quot;</span> and never fabricates clinical scores.
            </p>

            <div className="mt-8 space-y-5">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg bg-[#E6F0FB] text-[#0C1B33] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-slate-900">1. Validated Node.js Gateway</h3>
                  <p className="text-sm text-slate-600 mt-1">
                    <code>POST /api/analyze</code> verifies user authentication, JPEG/PNG magic bytes, and keeps inference endpoints strictly on the server.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                  <Microscope className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-slate-900">2. Consistent Model Preprocessing</h3>
                  <p className="text-sm text-slate-600 mt-1">
                    Images are resized to 224×224 RGB and normalized with <code>mobilenet_v2.preprocess_input</code> ([-1, 1]) to stay faithful to Google Colab training.
                  </p>
                </div>
              </div>

              <div id="explainability" className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg bg-[#E6F0FB] text-[#0C1B33] flex items-center justify-center shrink-0">
                  <Activity className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-slate-900">3. Authentic Grad-CAM &amp; PDF Reports</h3>
                  <p className="text-sm text-slate-600 mt-1">
                    Gradient-weighted Class Activation Maps highlight vertebral regions influencing the softmax prediction, exportable into structured clinical PDFs.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#F2F7FD] p-7 flex flex-col justify-between space-y-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                <Layers className="w-4 h-4" aria-hidden="true" />
                <span>Modular Extensibility</span>
              </div>
              <h3 className="mt-2 font-display text-xl font-bold text-[#0C1B33]">
                Future Vertebral Fracture Detection Module
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                The backend exposes a dedicated modular slot (<code>POST /api/analyze/fracture</code>) designed to integrate a separately trained vertebral compression fracture detector in a future phase.
              </p>
              <div className="mt-4 rounded-lg bg-white border border-slate-200 p-4 text-xs text-slate-700 space-y-1.5">
                <div className="font-semibold text-slate-900">Current Implementation Status</div>
                <div>
                  Bone Condition Classifier (Normal / Osteopenia / Osteoporosis):{' '}
                  <span className="font-semibold text-teal-700">
                    {modelHealth?.source === 'embedded'
                      ? 'Active (Built-in osteoscan_model.keras)'
                      : 'Active (MobileNetV2 Model)'}
                  </span>
                </div>
                <div>
                  Vertebral Fracture Detection:{' '}
                  <span className="font-semibold text-amber-700">Not Currently Implemented</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Configure FastAPI Endpoint</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('pdf-reports')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>PDF Report Exporter</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer id="disclaimer" className="bg-[#0B172A] text-slate-300">
        <div className="max-w-7xl mx-auto px-6 py-10 space-y-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm leading-relaxed">
              <strong className="text-white">Medical Research Screening Disclaimer:</strong>{' '}
              OSTEOSCAN AI is an academic and clinical research screening tool. Predictions generated by the 351-image MobileNetV2 model are decision-support aids only and do not constitute a medical diagnosis. Always confirm bone mineral density via certified DXA scanning and board-certified radiological review.
            </div>
          </div>
          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
            <span>OSTEOSCAN AI · Intelligent Bone Health Analysis</span>
            <span>Open Source Medical AI Workspace</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

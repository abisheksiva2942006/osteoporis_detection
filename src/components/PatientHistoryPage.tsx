import { useMemo, useState } from 'react';
import { FolderClock, Search, Trash2, UserPlus } from 'lucide-react';
import { ClassificationLabel, OriginLabel } from './ClassificationLabel';
import type { AppPage, PatientRecord, ScanRecord } from '../types/osteoscan';

interface PatientHistoryPageProps {
  livePatients: PatientRecord[];
  demoPatients: PatientRecord[];
  liveScans: ScanRecord[];
  demoScans: ScanRecord[];
  demoModeEnabled: boolean;
  onDeletePatient: (patientId: string) => void;
  onSelectScan: (scan: ScanRecord, page: AppPage) => void;
  onNavigate: (page: AppPage) => void;
  onStartScanForPatient: (patientId: string) => void;
}

export function PatientHistoryPage({
  livePatients,
  demoPatients,
  liveScans,
  demoScans,
  demoModeEnabled,
  onDeletePatient,
  onSelectScan,
  onNavigate,
  onStartScanForPatient,
}: PatientHistoryPageProps) {
  const [query, setQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    livePatients[0]?.patientId || (demoModeEnabled ? demoPatients[0]?.patientId : null) || null
  );

  const allPatients = useMemo(() => {
    const liveMarked = livePatients.map((p) => ({ ...p, origin: 'LIVE_MODEL' as const }));
    return demoModeEnabled ? [...liveMarked, ...demoPatients] : liveMarked;
  }, [livePatients, demoPatients, demoModeEnabled]);

  const allScans = useMemo(
    () => (demoModeEnabled ? [...liveScans, ...demoScans] : liveScans),
    [liveScans, demoScans, demoModeEnabled]
  );

  const filteredPatients = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allPatients;
    return allPatients.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.patientId.toLowerCase().includes(q) ||
        p.clinicalNotes.toLowerCase().includes(q)
    );
  }, [allPatients, query]);

  const activePatient =
    allPatients.find((p) => p.patientId === selectedPatientId) || filteredPatients[0] || null;

  const activeScans = useMemo(() => {
    if (!activePatient) return [];
    return allScans.filter((s) => s.patientId === activePatient.patientId);
  }, [activePatient, allScans]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0C1B33]">Patient History</h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse registered patients, review clinical notes, and inspect longitudinal spinal scan records.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('patient-registration')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0C1B33] hover:bg-[#15294A] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          <span>Register Patient</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Directory */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by Patient ID, name, or notes..."
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {filteredPatients.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No matching patient profiles found.
              </div>
            ) : (
              filteredPatients.map((patient) => {
                const isSelected = activePatient?.patientId === patient.patientId;
                const patientScanCount = allScans.filter((s) => s.patientId === patient.patientId).length;
                return (
                  <button
                    key={patient.patientId}
                    type="button"
                    onClick={() => setSelectedPatientId(patient.patientId)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F2F7FD]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-[#0C1B33] truncate">
                          {patient.name}
                        </div>
                        <div className="mt-0.5 text-xs font-mono text-slate-500">
                          {patient.patientId} · {patient.age}y · {patient.gender}
                        </div>
                      </div>
                      <OriginLabel origin={patient.origin || 'LIVE_MODEL'} />
                    </div>
                    <div className="mt-2 text-xs text-slate-500 tabular-nums">
                      {patientScanCount} {patientScanCount === 1 ? 'scan' : 'scans'} recorded
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-7">
          {!activePatient ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
              <FolderClock className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
              <div className="text-sm font-semibold text-slate-800">Select a patient profile</div>
              <p className="text-xs text-slate-500">
                Choose a patient from the directory to view longitudinal spinal X-ray scans.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-display text-xl font-bold text-[#0C1B33]">
                      {activePatient.name}
                    </h2>
                    <OriginLabel origin={activePatient.origin || 'LIVE_MODEL'} />
                  </div>
                  <div className="mt-1 text-xs font-mono text-slate-500">
                    ID: {activePatient.patientId} · Age {activePatient.age} · {activePatient.gender} · Registered{' '}
                    {new Date(activePatient.createdAt).toLocaleDateString()}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {activePatient.origin !== 'DEMO_SAMPLE' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onStartScanForPatient(activePatient.patientId)}
                        className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        New X-Ray Scan
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePatient(activePatient.patientId)}
                        className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-700 hover:border-rose-200 cursor-pointer"
                        aria-label="Delete patient"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="rounded-lg bg-[#F2F7FD] border border-slate-200 p-4">
                <div className="text-xs font-semibold text-[#0C1B33]">Clinical Notes</div>
                <p className="mt-1 text-sm text-slate-700">
                  {activePatient.clinicalNotes || 'No clinical notes recorded for this patient.'}
                </p>
              </div>

              <div className="space-y-3">
                <div className="text-sm font-semibold text-[#0C1B33]">
                  Longitudinal Scan History ({activeScans.length})
                </div>

                {activeScans.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                    No spinal X-ray scans have been attached to this patient yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeScans.map((scan) => (
                      <div
                        key={scan.scanId}
                        className="rounded-lg border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-800">
                              {scan.scanId}
                            </span>
                            <ClassificationLabel boneClass={scan.predictedClass} size="sm" />
                          </div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums">
                            {new Date(scan.scanDate).toLocaleString()} · Normal {(scan.probabilities.Normal * 100).toFixed(1)}% · Osteopenia {(scan.probabilities.Osteopenia * 100).toFixed(1)}% · Osteoporosis {(scan.probabilities.Osteoporosis * 100).toFixed(1)}%
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSelectScan(scan, 'ai-results')}
                            className="px-3 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
                          >
                            Results
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectScan(scan, 'gradcam')}
                            className="px-3 py-1.5 rounded-md bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800 cursor-pointer"
                          >
                            Grad-CAM
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectScan(scan, 'pdf-reports')}
                            className="px-3 py-1.5 rounded-md bg-[#0C1B33] hover:bg-[#15294A] text-xs font-semibold text-white cursor-pointer"
                          >
                            PDF
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

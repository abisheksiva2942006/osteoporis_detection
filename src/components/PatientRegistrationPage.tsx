import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Loader2, UserPlus } from 'lucide-react';
import { registerPatient } from '../services/api';
import type { GenderOption, PatientRecord } from '../types/osteoscan';

interface PatientRegistrationPageProps {
  authToken: string;
  patients: PatientRecord[];
  onPatientRegistered: (patient: PatientRecord) => void;
  onStartScanForPatient: (patientId: string) => void;
}

export function PatientRegistrationPage({
  authToken,
  patients,
  onPatientRegistered,
  onStartScanForPatient,
}: PatientRegistrationPageProps) {
  const [patientId, setPatientId] = useState(`PT-${new Date().getFullYear()}-${String(patients.length + 101)}`);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<GenderOption>('Female');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdPatient, setCreatedPatient] = useState<PatientRecord | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedPatient(null);

    const trimmedId = patientId.trim();
    const trimmedName = name.trim();
    const ageNum = Number(age);

    if (!/^[A-Za-z0-9_-]{3,40}$/.test(trimmedId)) {
      setError('Patient ID must be 3–40 characters (letters, numbers, hyphens, or underscores).');
      return;
    }
    if (trimmedName.length < 2) {
      setError('Please enter the patient full name (at least 2 characters).');
      return;
    }
    if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
      setError('Age must be a whole number between 1 and 120.');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await registerPatient(authToken, {
        patientId: trimmedId,
        name: trimmedName,
        age: ageNum,
        gender,
        clinicalNotes: clinicalNotes.trim(),
      });
      onPatientRegistered(saved);
      setCreatedPatient(saved);
      setName('');
      setAge('');
      setClinicalNotes('');
      setPatientId(`PT-${new Date().getFullYear()}-${String(patients.length + 102)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register patient.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0C1B33]">Patient Registration</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create a validated patient profile in your private workspace prior to spinal radiograph screening.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <UserPlus className="w-5 h-5 text-teal-600" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#0C1B33]">
              Patient Intake Details
            </h2>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {createdPatient && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-semibold">Patient registered successfully</div>
                  <div className="text-xs text-emerald-800">
                    {createdPatient.name} · ID <span className="font-mono">{createdPatient.patientId}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onStartScanForPatient(createdPatient.patientId)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Analyze X-Ray</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="patientId" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Patient ID <span className="text-rose-600">*</span>
              </label>
              <input
                id="patientId"
                type="text"
                required
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                placeholder="e.g. PT-2026-101"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              />
            </div>

            <div>
              <label htmlFor="patientName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Patient Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="patientName"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full legal or clinical name"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="patientAge" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Age (Years) <span className="text-rose-600">*</span>
              </label>
              <input
                id="patientAge"
                type="number"
                min={1}
                max={120}
                required
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="1–120"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              />
            </div>

            <div>
              <label htmlFor="patientGender" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Gender <span className="text-rose-600">*</span>
              </label>
              <select
                id="patientGender"
                value={gender}
                onChange={(e) => setGender(e.target.value as GenderOption)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="clinicalNotes" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Clinical Notes (Optional)
            </label>
            <textarea
              id="clinicalNotes"
              rows={3}
              maxLength={2000}
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              placeholder="Referral reason, prior DXA scores, glucocorticoid history, or lumbar symptoms..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
            />
          </div>

          <div className="pt-2 flex items-center justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0C1B33] hover:bg-[#15294A] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{submitting ? 'Saving Record...' : 'Register Patient'}</span>
            </button>
          </div>
        </form>

        <div className="lg:col-span-5 bg-[#F2F7FD] rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#0C1B33]">
              Your Registered Patients
            </h2>
            <span className="font-mono text-xs text-slate-600 tabular-nums">
              {patients.length} Total
            </span>
          </div>

          {patients.length === 0 ? (
            <div className="rounded-lg bg-white border border-slate-200 p-5 text-xs text-slate-600 leading-relaxed">
              Your workspace is fresh. Register your first patient using the intake form to begin spinal X-ray screening.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {patients.slice(0, 6).map((p) => (
                <div
                  key={p.patientId}
                  className="rounded-lg bg-white border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-slate-900 truncate">{p.name}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {p.patientId} · {p.age}y · {p.gender}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartScanForPatient(p.patientId)}
                    className="px-2.5 py-1.5 rounded-md bg-teal-50 text-teal-800 hover:bg-teal-100 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    New Scan
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

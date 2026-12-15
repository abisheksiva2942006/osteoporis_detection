import { Activity, AlertTriangle, CheckCircle2, Database, FlaskConical, ShieldAlert } from 'lucide-react';
import type { BoneClass, RecordOrigin } from '../types/osteoscan';

export function ClassificationLabel({
  boneClass,
  size = 'md',
}: {
  boneClass: BoneClass;
  size?: 'sm' | 'md' | 'lg';
}) {
  const styles: Record<BoneClass, string> = {
    Normal: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Osteopenia: 'bg-amber-50 text-amber-800 border-amber-200',
    Osteoporosis: 'bg-rose-50 text-rose-800 border-rose-200',
  };

  const Icon =
    boneClass === 'Normal'
      ? CheckCircle2
      : boneClass === 'Osteopenia'
        ? AlertTriangle
        : ShieldAlert;

  const sizeClass =
    size === 'lg'
      ? 'px-3 py-1.5 text-sm font-semibold gap-2'
      : size === 'sm'
        ? 'px-2 py-0.5 text-xs font-medium gap-1.5'
        : 'px-2.5 py-1 text-xs font-semibold gap-1.5';

  return (
    <span
      className={`inline-flex items-center rounded-md border whitespace-nowrap shrink-0 ${styles[boneClass]} ${sizeClass}`}
    >
      <Icon className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} aria-hidden="true" />
      <span>{boneClass}</span>
    </span>
  );
}

export function OriginLabel({ origin }: { origin: RecordOrigin }) {
  if (origin === 'DEMO_SAMPLE') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border bg-amber-50 text-amber-900 border-amber-200 whitespace-nowrap shrink-0">
        <FlaskConical className="w-3 h-3 text-amber-700" aria-hidden="true" />
        <span>DEMO DATA</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border bg-teal-50 text-teal-900 border-teal-200 whitespace-nowrap shrink-0">
      <Activity className="w-3 h-3 text-teal-700" aria-hidden="true" />
      <span>LIVE MODEL</span>
    </span>
  );
}

export function PersistenceNote() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
      <Database className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
      <span>Local Server Workspace Storage</span>
    </span>
  );
}

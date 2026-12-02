export type ExperimentSourceMode = 'ar-virtual' | 'camera' | 'simulation'
export type TimingMethod = 'manual' | 'auto-track' | 'ar-sim'

export interface ObservationRecord {
  id: string
  createdAt: string
  lengthCm: number
  gravity: number
  oscillations: number
  elapsedSec: number
  observedPeriodSec: number
  theoreticalPeriodSec: number
  deviationPct: number
  sourceMode: ExperimentSourceMode
  timingMethod: TimingMethod
  note?: string
}

export const OBSERVATIONS_STORAGE_KEY = 'kanya-lens-observations-v1'
const MAX_RECORDS = 40

function isValidRecord(item: unknown): item is ObservationRecord {
  if (!item || typeof item !== 'object') return false
  const rec = item as Partial<ObservationRecord>
  return (
    typeof rec.id === 'string' &&
    typeof rec.createdAt === 'string' &&
    typeof rec.lengthCm === 'number' && Number.isFinite(rec.lengthCm) && rec.lengthCm > 0 &&
    typeof rec.gravity === 'number' && Number.isFinite(rec.gravity) && rec.gravity > 0 &&
    typeof rec.oscillations === 'number' && Number.isFinite(rec.oscillations) && rec.oscillations >= 1 &&
    typeof rec.elapsedSec === 'number' && Number.isFinite(rec.elapsedSec) && rec.elapsedSec > 0 &&
    typeof rec.observedPeriodSec === 'number' && Number.isFinite(rec.observedPeriodSec) && rec.observedPeriodSec > 0 &&
    typeof rec.theoreticalPeriodSec === 'number' && Number.isFinite(rec.theoreticalPeriodSec) && rec.theoreticalPeriodSec > 0 &&
    typeof rec.deviationPct === 'number' && Number.isFinite(rec.deviationPct) &&
    (rec.sourceMode === 'ar-virtual' || rec.sourceMode === 'camera' || rec.sourceMode === 'simulation') &&
    (rec.timingMethod === 'manual' || rec.timingMethod === 'auto-track' || rec.timingMethod === 'ar-sim')
  )
}

export function loadObservations(storage: Storage | undefined = globalThis.localStorage): ObservationRecord[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(OBSERVATIONS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isValidRecord).slice(0, MAX_RECORDS)
  } catch {
    return []
  }
}

export function saveObservation(
  record: Omit<ObservationRecord, 'id' | 'createdAt'>,
  storage: Storage | undefined = globalThis.localStorage,
): ObservationRecord[] {
  const existing = loadObservations(storage)
  const nextRecord: ObservationRecord = {
    ...record,
    id: `obs-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  }
  const updated = [nextRecord, ...existing].slice(0, MAX_RECORDS)
  try {
    storage?.setItem(OBSERVATIONS_STORAGE_KEY, JSON.stringify(updated))
  } catch {
    // Ignore storage quota errors gracefully
  }
  return updated
}

export function deleteObservation(
  id: string,
  storage: Storage | undefined = globalThis.localStorage,
): ObservationRecord[] {
  const updated = loadObservations(storage).filter(item => item.id !== id)
  try {
    storage?.setItem(OBSERVATIONS_STORAGE_KEY, JSON.stringify(updated))
  } catch {
    // Ignore storage quota errors gracefully
  }
  return updated
}

export function clearObservations(storage: Storage | undefined = globalThis.localStorage): ObservationRecord[] {
  try {
    storage?.removeItem(OBSERVATIONS_STORAGE_KEY)
  } catch {
    // Ignore storage quota errors gracefully
  }
  return []
}

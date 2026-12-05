import { applyInvestigationAction, createInvestigation } from './experiments/investigation.ts'
import type { InvestigationAction } from './experiments/investigation.ts'

export type Log = { id: string; createdAtMs: number; actions: InvestigationAction[] }
export type Notebook = { version: 1; current: Log; earlier: Log[] }

const legacyKey = 'kanya-lab-twinlab-v1'
export const entryId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
export function freshLog(): Log {
  const createdAtMs = Date.now()
  return { id: entryId(), createdAtMs, actions: [{ type: 'advance', atMs: createdAtMs }] }
}

export function restore(log: Log) {
  const start = createInvestigation(log)
  if (!start.ok || !Array.isArray(log.actions)) throw new Error('Invalid experiment log')
  let run = start.value
  for (const action of log.actions) {
    const result = applyInvestigationAction(run, action)
    if (!result.ok) throw new Error('Invalid investigation step')
    run = result.value
  }
  return run
}

export class StaleJournalError extends Error {}

let memoryNotebook: Notebook | undefined

function initialNotebook(): Notebook {
  try {
    const saved = JSON.parse(localStorage.getItem(legacyKey) ?? 'null') as Notebook | null
    if (saved?.version === 1 && Array.isArray(saved.earlier)) {
      const run = restore(saved.current)
      for (const past of saved.earlier) restore(past)
      if (run.stage === 'introduction') saved.current.actions.push({ type: 'advance', atMs: run.createdAtMs })
      return saved
    }
  } catch { /* Leave unreadable legacy data available in localStorage. */ }
  return { version: 1, current: freshLog(), earlier: [] }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(legacyKey, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('journal')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      database.onversionchange = () => database.close()
      resolve(database)
    }
  })
}

function mutateNotebook(database: IDBDatabase, update: (saved: Notebook) => Notebook): Promise<Notebook> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('journal', 'readwrite')
    const store = transaction.objectStore('journal')
    const request = store.get('notebook')
    let next: Notebook
    let failure: unknown
    request.onsuccess = () => {
      try {
        const saved = request.result as Notebook | undefined
        next = update(saved ?? initialNotebook())
        if (saved !== next) store.put(next, 'notebook')
      } catch (error) {
        failure = error
        transaction.abort()
      }
    }
    transaction.oncomplete = () => resolve(next)
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Journal write aborted'))
  })
}

function updateLog(notebook: Notebook, log: Log, expectedRevision: number | null): Notebook {
  const current = notebook.current.id === log.id
  const existing = current ? notebook.current : notebook.earlier.find(past => past.id === log.id)
  if (existing && JSON.stringify(existing.actions) === JSON.stringify(log.actions)) return notebook
  if (expectedRevision === null && !existing) {
    return { ...notebook, current: log, earlier: [...notebook.earlier, notebook.current] }
  }
  if (!existing || existing.actions.length !== expectedRevision) throw new StaleJournalError()
  return current
    ? { ...notebook, current: log }
    : { ...notebook, earlier: notebook.earlier.map(past => past.id === log.id ? log : past) }
}

export async function openJournal() {
  let database: IDBDatabase | undefined
  let notebook: Notebook
  try {
    database = await openDatabase()
    notebook = await mutateNotebook(database, saved => {
      if (saved.version !== 1 || !Array.isArray(saved.earlier)) throw new Error('Unsupported journal format')
      restore(saved.current)
      for (const past of saved.earlier) restore(past)
      return saved
    })
    memoryNotebook = notebook
  } catch {
    database?.close()
    database = undefined
    notebook = memoryNotebook ??= initialNotebook()
  }
  const connection = database
  return {
    notebook,
    persistent: Boolean(connection),
    close: () => connection?.close(),
    async save(log: Log, expectedRevision: number | null) {
      const update = (saved: Notebook) => updateLog(saved, log, expectedRevision)
      memoryNotebook = connection ? await mutateNotebook(connection, update) : update(memoryNotebook ?? notebook)
      return memoryNotebook
    },
  }
}

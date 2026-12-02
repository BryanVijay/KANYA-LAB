import type { Language } from './data'

type MessageMeta = { id: string; lang: Language; created: number }
export type PodMessage = MessageMeta & ({ kind: 'text'; text: string } | { kind: 'voice'; audio: Blob })
export const podMessageLimit = 32
const session = new Map<string, PodMessage>()
let connection: Promise<IDBDatabase> | undefined

function database() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('kanya-lab-didi-pods', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('messages', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Pod storage is busy'))
  })
  return connection
}

export async function loadPodMessages() {
  try {
    const db = await database()
    const stored = await new Promise<PodMessage[]>((resolve, reject) => {
      const request = db.transaction('messages').objectStore('messages').getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    for (const message of stored) session.set(message.id, message)
  } catch { /* In-memory messages are still available. */ }
  return [...session.values()].sort((a, b) => a.created - b.created)
}

export async function storePodMessage(message: PodMessage): Promise<boolean> {
  session.set(message.id, message)
  try {
    const db = await database()
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('messages', 'readwrite')
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
      transaction.objectStore('messages').put(message)
    })
    return true
  } catch {
    return false
  }
}

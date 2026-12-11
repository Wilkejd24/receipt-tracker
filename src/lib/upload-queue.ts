/**
 * Browser-side queue for receipt uploads that could not reach the server (no signal in a parking lot).
 * The photos wait in IndexedDB in this page, not in the service worker, and are sent as soon as the
 * browser is back online or the app is next opened. Each sent item becomes an ordinary draft receipt.
 * Client-only: every function here needs `window`.
 */

export interface QueuedUpload {
  id: string;
  /** The signed-in person who took the photo. Only they ever see or send it (receipts are never shared). */
  owner: string;
  files: Blob[];
  names: string[];
  createdAt: string;
  /** Set when the server answered with anything but success. Such items wait for the person to retry or remove them. */
  error?: string;
}

const DB_NAME = "rt-uploads";
const STORE = "items";
/** Fired on window whenever the queue changes, so lists can reload. */
export const QUEUE_EVENT = "rt-uploads-changed";
/** Fired on window after a queued item became a draft, so pages can refresh. */
export const SENT_EVENT = "rt-uploads-sent";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = run(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

const changed = () => window.dispatchEvent(new Event(QUEUE_EVENT));
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `q-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function queueAvailable(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

export async function enqueue(files: File[], owner: string): Promise<QueuedUpload> {
  const item: QueuedUpload = { id: newId(), owner, files: files.map((f) => f.slice(0, f.size, f.type)), names: files.map((f) => f.name), createdAt: new Date().toISOString() };
  await tx("readwrite", (s) => s.put(item));
  changed();
  return item;
}

/** This person's queued uploads, oldest first. Items from someone else signed in on this browser are never listed. */
export async function list(owner: string): Promise<QueuedUpload[]> {
  if (!queueAvailable() || !owner) return [];
  const all = await tx("readonly", (s) => s.getAll() as IDBRequest<QueuedUpload[]>);
  return all.filter((i) => i.owner === owner).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function remove(id: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(id));
  changed();
}

async function update(item: QueuedUpload): Promise<void> {
  await tx("readwrite", (s) => s.put(item));
  changed();
}

type PostResult = { ok: true; id: string } | { ok: false; status: number | null; error: string };

/** One POST to /api/expenses. `status` is null when no response arrived (offline / network failure). */
async function post(files: Blob[], names: string[]): Promise<PostResult> {
  const fd = new FormData();
  files.forEach((f, i) => fd.append("files", f, names[i] || `receipt-${i + 1}`));
  try {
    const res = await fetch("/api/expenses", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.id) return { ok: true, id: data.id };
    return { ok: false, status: res.status, error: data.error ?? `Upload failed (${res.status})` };
  } catch {
    return { ok: false, status: null, error: "No connection" };
  }
}

let running: Promise<number> | null = null;

/**
 * Sends this person's waiting items (skipping ones that already failed, unless `retryId` names one), oldest first.
 * Only a network failure stops it and leaves the item waiting quietly; any other failed response marks that
 * item with an error (so Retry / Remove show) and goes on to the next. Returns how many became drafts.
 */
export function flush(owner: string, retryId?: string): Promise<number> {
  if (!queueAvailable() || !owner) return Promise.resolve(0);
  if (running) return running.then(() => (retryId ? flush(owner, retryId) : 0));
  const work = async () => {
    let sent = 0;
    for (const item of await list(owner)) {
      if (item.error && item.id !== retryId) continue;
      if (typeof navigator !== "undefined" && navigator.onLine === false) break;
      const r = await post(item.files, item.names);
      if (r.ok) {
        await remove(item.id);
        sent++;
      } else if (r.status === null) {
        if (item.id === retryId) await update({ ...item, error: undefined });
        break;
      } else {
        await update({ ...item, error: r.error });
      }
    }
    if (sent) window.dispatchEvent(new Event(SENT_EVENT));
    return sent;
  };
  // One tab at a time sends the queue, so a photo is never uploaded twice.
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  running = (locks ? locks.request("rt-uploads", work) : work()).finally(() => { running = null; });
  return running;
}

export type UploadOutcome = { id: string } | { queued: true };

/**
 * Uploads now when possible. When the browser is offline, the request never arrives, or the server is
 * down (5xx), the files are kept in the queue instead, so the photo is not lost.
 * A refusal (4xx, e.g. an unsupported file) still throws, as before, so the person can choose another file.
 */
export async function uploadOrQueue(files: File[], owner: string): Promise<UploadOutcome> {
  if (files.length === 0) throw new Error("No file chosen");
  const canQueue = queueAvailable() && !!owner;
  if (canQueue && typeof navigator !== "undefined" && navigator.onLine === false) {
    await enqueue(files, owner);
    return { queued: true };
  }
  const r = await post(files, files.map((f) => f.name));
  if (r.ok) return { id: r.id };
  const refused = r.status !== null && r.status < 500;
  if (refused || !canQueue) throw new Error(r.error);
  await enqueue(files, owner);
  return { queued: true };
}

/** Sends this person's queue now and whenever the browser comes back online. Returns a cleanup function. */
export function startQueueSync(owner: string): () => void {
  if (!queueAvailable() || !owner) return () => {};
  const go = () => { void flush(owner).catch(() => {}); };
  window.addEventListener("online", go);
  go();
  return () => window.removeEventListener("online", go);
}

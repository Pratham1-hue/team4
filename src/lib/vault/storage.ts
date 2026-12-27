import type { SealedData } from "./crypto";

const STORE = "offline_docs";
const INDEX = "vault-index-v2";

export interface VaultIndex extends SealedData {
  salt: Uint8Array<ArrayBuffer>;
  revision: string;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("voyage_vault_db", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function read<T>(id: string): Promise<T | undefined> {
  const db = await openDB();
  try {
    const request = db.transaction(STORE).objectStore(STORE).get(id);
    return await new Promise<T | undefined>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export const readIndex = () => read<VaultIndex>(INDEX);
export const readFile = (id: string) => read<SealedData>(id);

// Commit the encrypted catalogue and file changes together, including across tabs.
export async function commitVault(
  expectedRevision: string | undefined,
  index: VaultIndex,
  files: Map<string, SealedData | null>
) {
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const current = store.get(INDEX);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Vault changed in another tab. Lock and reopen it."));
      current.onsuccess = () => {
        if (current.result?.revision !== expectedRevision) {
          tx.abort();
          return;
        }
        for (const [id, data] of files) {
          if (data) store.put({ id, ...data });
          else store.delete(id);
        }
        store.put({ ...index, id: INDEX });
      };
    });
  } finally {
    db.close();
  }
}

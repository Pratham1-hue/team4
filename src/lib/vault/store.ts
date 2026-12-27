"use client";

import { create } from "zustand";
import { useApp } from "../store";
import { base64ToBuffer, deriveKey, seal, unseal, verifyPin, type SealedData } from "./crypto";
import { commitVault, readFile, readIndex } from "./storage";
import type { VaultAuditAction, VaultAuditEntry, VaultDocument } from "./types";

const LEGACY_KEY = "yatri_vault_state_v1";
export const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

interface Catalogue {
  documents: VaultDocument[];
  auditLogs: VaultAuditEntry[];
}

interface Session {
  key: CryptoKey;
  salt: Uint8Array<ArrayBuffer>;
  revision: string;
}

type Details = Pick<VaultDocument, "name" | "category" | "tripId" | "tripName" | "expiryDate" | "notes" | "documentNumber">;

interface VaultState extends Catalogue {
  ready: boolean;
  storageError: boolean;
  hasPin: boolean;
  isLocked: boolean;
  session: Session | null;
  hydrateVault: () => Promise<void>;
  setupPin: (pin: string) => Promise<boolean>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  lockVault: () => void;
  addDocument: (details: Details, file: File) => Promise<void>;
  openDocument: (id: string) => Promise<File>;
  deleteDocument: (id: string) => Promise<void>;
  logAudit: (id: string, action: VaultAuditAction) => Promise<void>;
}

function withAudit(logs: VaultAuditEntry[], doc: VaultDocument, action: VaultAuditAction): VaultAuditEntry[] {
  return [{
    id: crypto.randomUUID(), documentId: doc.id, documentName: doc.name, action,
    timestamp: new Date().toISOString(), userName: useApp.getState().preferences.name,
    device: window.innerWidth < 768 ? "Mobile device" : "Desktop browser",
  }, ...logs.slice(0, 99)];
}

async function save(session: Session, data: Catalogue, files = new Map<string, SealedData | null>()) {
  const sealed = await seal(new TextEncoder().encode(JSON.stringify(data)).buffer, session.key);
  const next = { ...session, revision: crypto.randomUUID() };
  await commitVault(session.revision || undefined, { ...sealed, salt: next.salt, revision: next.revision }, files);
  return next;
}

async function initialize(pin: string, legacy?: Catalogue) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(pin, salt);
  const data: Catalogue = { documents: [], auditLogs: legacy?.auditLogs ?? [] };
  const files = new Map<string, SealedData | null>();
  for (const old of legacy?.documents ?? []) {
    // V1 saved placeholder strings for PDFs. Only local image previews contain actual bytes.
    const { previewThumbnail, ...doc } = old as VaultDocument & { previewThumbnail?: string };
    files.set(doc.id, null);
    if (doc.id.startsWith("doc-")) continue; // bundled examples
    const image = previewThumbnail?.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
    if (image) {
      const bytes = base64ToBuffer(image[2]);
      files.set(doc.id, await seal(new Uint8Array(bytes).buffer, key));
      doc.mimeType = image[1];
      doc.fileSize = bytes.length;
    }
    data.documents.push({ ...doc, fileName: doc.name, isOffline: !!image });
  }
  const session = await save({ salt, key, revision: "" }, data, files);
  if (legacy) localStorage.removeItem(LEGACY_KEY);
  return { ...data, session, isLocked: false, hasPin: true };
}

export const useVault = create<VaultState>((set, get) => {
  let updates = Promise.resolve();
  const update = (change: (state: VaultState, files: Map<string, SealedData | null>) => Catalogue) => {
    const key = get().session?.key;
    const pending = updates.then(async () => {
      const state = get();
      if (!state.session || state.session.key !== key) throw new Error("Vault locked");
      const files = new Map<string, SealedData | null>();
      const data = change(state, files);
      const session = await save(state.session, data, files);
      if (get().session?.key === key) set({ ...data, session });
    });
    updates = pending.catch(() => {});
    return pending;
  };

  return {
    ready: false, storageError: false, hasPin: false, isLocked: true,
    session: null, documents: [], auditLogs: [],

    hydrateVault: async () => {
      if (get().ready) return;
      try {
        if (!crypto.subtle) throw new Error("Secure context required");
        const index = await readIndex();
        const hasPin = !!index || localStorage.getItem(LEGACY_KEY) !== null;
        if (!get().ready) set({ ready: true, hasPin });
      } catch {
        set({ storageError: true });
      }
    },

    setupPin: async (pin) => {
      if (!get().ready || get().hasPin || !/^\d{4}$/.test(pin) || localStorage.getItem(LEGACY_KEY)) return false;
      set(await initialize(pin));
      return true;
    },

    unlockWithPin: async (pin) => {
      if (!get().ready || !get().hasPin || !/^\d{4}$/.test(pin)) return false;
      const index = await readIndex();
      if (!index) {
        const raw = localStorage.getItem(LEGACY_KEY);
        if (!raw) return false;
        const old = JSON.parse(raw);
        if (!old.pinHash || !old.salt || !await verifyPin(pin, old.pinHash, old.salt)) return false;
        set(await initialize(pin, old));
        return true;
      }
      const key = await deriveKey(pin, index.salt);
      const bytes = await unseal(index, key).catch(() => null);
      if (!bytes) return false;
      const { documents, auditLogs } = JSON.parse(new TextDecoder().decode(bytes)) as Catalogue;
      set({ documents, auditLogs, session: { key, salt: index.salt, revision: index.revision }, isLocked: false });
      return true;
    },

    lockVault: () => set({ isLocked: true, session: null, documents: [], auditLogs: [] }),

    addDocument: async (details, file) => {
      const session = get().session;
      if (!session || !file.size || !FILE_TYPES.includes(file.type)) throw new Error("Invalid file or locked vault");
      const now = new Date().toISOString();
      const doc: VaultDocument = {
        ...details, id: crypto.randomUUID(), createdAt: now, updatedAt: now,
        fileName: file.name, fileSize: file.size, mimeType: file.type,
        fileType: file.type === "application/pdf" ? "pdf" : "image", isOffline: true,
      };
      const sealed = await seal(await file.arrayBuffer(), session.key);
      if (get().session?.key !== session.key) throw new Error("Session ended");
      await update(({ documents, auditLogs }, files) => {
        files.set(doc.id, sealed);
        return { documents: [doc, ...documents], auditLogs: withAudit(auditLogs, doc, "created") };
      });
    },

    openDocument: async (id) => {
      const { session, documents } = get();
      const doc = documents.find((d) => d.id === id);
      if (!session || !doc?.isOffline) throw new Error("File unavailable");
      const sealed = await readFile(id);
      if (!sealed) throw new Error("File unavailable");
      const bytes = await unseal(sealed, session.key);
      if (get().session?.key !== session.key) throw new Error("Session ended");
      return new File([bytes], doc.fileName, { type: doc.mimeType });
    },

    deleteDocument: (id) => update(({ documents, auditLogs }, files) => {
      const doc = documents.find((d) => d.id === id);
      if (!doc) throw new Error("Document not found");
      files.set(id, null);
      return { documents: documents.filter((d) => d.id !== id), auditLogs: withAudit(auditLogs, doc, "deleted") };
    }),

    logAudit: (id, action) => update(({ documents, auditLogs }) => {
      const doc = documents.find((d) => d.id === id);
      if (!doc) throw new Error("Document not found");
      return { documents, auditLogs: withAudit(auditLogs, doc, action) };
    }),
  };
});

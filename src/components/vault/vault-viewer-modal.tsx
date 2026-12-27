"use client";

import { FilePreview } from "./file-preview";
import { useEffect, useState } from "react";
import {
  Printer,
  Lock,
  Share2,
  WifiOff,
} from "lucide-react";
import type { VaultDocument } from "@/lib/vault/types";
import { Modal, Button, Badge } from "@/components/ui";
import { useVault } from "@/lib/vault/store";
import { useApp } from "@/lib/store";

interface Props {
  doc: VaultDocument | null;
  onClose: () => void;
  onShare: (doc: VaultDocument) => void;
}

export function VaultViewerModal({ doc, onClose, onShare }: Props) {
  const { logAudit, openDocument } = useVault();
  const { toast } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    openDocument(doc.id).then((original) => {
      if (cancelled) return;
      setFile(original);
      logAudit(doc.id, "viewed").catch(() => toast("Audit log unavailable", undefined, "error"));
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [doc, logAudit, openDocument, toast]);

  if (!doc) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal open={!!doc} onClose={onClose} title={doc.name} size="lg">
      <div className="space-y-4 pt-2">
        {/* Status Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <Badge variant="soft" className="uppercase text-[11px]">
              {doc.category}
            </Badge>
            {doc.documentNumber && (
              <span className="font-mono text-xs font-semibold text-fg">
                #{doc.documentNumber}
              </span>
            )}
            {doc.isOffline && (
              <Badge variant="green" className="text-[10px]">
                <WifiOff size={10} /> Offline Ready
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-muted">
            <Lock size={12} className="text-accent" />
            <span>Local vault</span>
          </div>
        </div>

        {file ? (
          <FilePreview file={file} onDownload={() => {
            logAudit(doc.id, "downloaded").catch(() => toast("Audit log unavailable", undefined, "error"));
          }} />
        ) : <p role="status">{failed ? "Original file unavailable. Please upload it again." : "Decrypting…"}</p>}

        {/* Metadata Details */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl border border-line bg-card2/40 p-3 text-xs">
          <div>
            <p className="text-[10px] uppercase font-bold text-muted">Trip Link</p>
            <p className="font-semibold text-fg mt-0.5">{doc.tripName || "Unassigned"}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-muted">Expiry Date</p>
            <p className="font-semibold text-fg mt-0.5">{doc.expiryDate || "Does not expire"}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-muted">Security</p>
            <p className="font-semibold text-accent mt-0.5">AES-256 Encrypted</p>
          </div>
        </div>

        {doc.notes && (
          <div className="rounded-xl border border-line bg-card2/60 p-3 text-xs text-fg">
            <p className="text-[10px] uppercase font-bold text-muted mb-1">Notes & Details</p>
            <p>{doc.notes}</p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-between border-t border-line pt-3">
          <Button
            variant="outline"
            size="sm"
            disabled={!file}
            onClick={() => {
              onClose();
              onShare(doc);
            }}
          >
            <Share2 size={13} />
            <span>Generate Expiring Link</span>
          </Button>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handlePrint}>
              <Printer size={13} />
              <span>Print</span>
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

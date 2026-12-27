"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import { FilePreview } from "@/components/vault/file-preview";
import { readShare } from "@/lib/vault/share";

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

export default function SharedVaultDocumentPage() {
  const { token } = useParams<{ token: string }>();
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => "");
  return <SharedFile key={token + hash} token={token} fragment={hash.slice(1)} />;
}

function SharedFile({ token, fragment }: { token: string; fragment: string }) {
  const [file, setFile] = useState<File | null>();
  useEffect(() => {
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      if (!fragment) throw new Error("Incomplete link");
      const res = await fetch(`/api/vault/share?token=${encodeURIComponent(token)}`, {
        signal: ctrl.signal, cache: "no-store",
      });
      if (!res.ok) throw new Error("Link unavailable");
      const result = await readShare(await res.arrayBuffer(), fragment);
      const remaining = Number(res.headers.get("X-Expires")) - Date.now();
      if (!(remaining > 0)) throw new Error("Expired link");
      if (ctrl.signal.aborted) return;
      setFile(result);
      timer = setTimeout(() => setFile(null), remaining);
    }
    load().catch(() => { if (!ctrl.signal.aborted) setFile(null); });
    return () => { ctrl.abort(); clearTimeout(timer); };
  }, [token, fragment]);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 text-center">
      <h1 className="break-words text-xl font-bold">{file ? file.name : file === null ? "Link invalid or expired" : "Opening document…"}</h1>
      {file && <FilePreview file={file} />}
      {file === null && <p>Check the full link or request a new one from its owner.</p>}
    </div>
  );
}

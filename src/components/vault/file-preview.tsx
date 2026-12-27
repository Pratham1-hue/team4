"use client";

import { useEffect, useRef } from "react";
import { Download } from "lucide-react";

export function FilePreview({ file, onDownload }: { file: File; onDownload?: () => void }) {
  const download = useRef<HTMLAnchorElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const pdf = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const src = URL.createObjectURL(file);
    if (image.current) image.current.src = src;
    if (pdf.current) pdf.current.src = src;
    if (download.current) download.current.href = src;
    return () => URL.revokeObjectURL(src);
  }, [file]);

  return (
    <div className="space-y-3 text-center">
      {file.type === "application/pdf" ? (
        <iframe title={file.name} ref={pdf} className="h-[50vh] w-full rounded-xl" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- decrypted blob is local to the browser
        <img alt={file.name} ref={image} className="mx-auto max-h-[50vh] rounded-xl object-contain" />
      )}
      <a className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-accent-fg"
        ref={download} download={file.name} onClick={onDownload}>
        <Download size={14} /> Download
      </a>
    </div>
  );
}

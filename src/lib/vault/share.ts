import { base64ToBuffer, bufferToBase64, seal, unseal } from "./crypto";

export const MAX_SHARE_BYTES = 8 * 1024 * 1024;

// A fresh key per link. Only the URL fragment contains the key.
export async function prepareShare(file: File) {
  if (file.size > MAX_SHARE_BYTES) throw new Error("Choose a smaller file");
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
  const header = JSON.stringify({ name: file.name, type: file.type }) + "\n";
  const { ciphertext, iv } = await seal(await new Blob([header, file]).arrayBuffer(), key);
  const body = new Blob([iv, ciphertext], { type: "application/octet-stream" });
  if (body.size > MAX_SHARE_BYTES) throw new Error("File too large");
  return { body, fragment: encodeURIComponent(bufferToBase64(raw)) };
}

export async function readShare(bytes: ArrayBuffer, fragment: string) {
  const raw = new Uint8Array(base64ToBuffer(decodeURIComponent(fragment)));
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const payload = await unseal({ iv: new Uint8Array(bytes.slice(0, 12)), ciphertext: bytes.slice(12) }, key);
  const split = new Uint8Array(payload).indexOf(10);
  if (split < 0) throw new Error("Missing header");
  const { name, type } = JSON.parse(new TextDecoder().decode(payload.slice(0, split)));
  if (typeof name !== "string" || !["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(type)) {
    throw new Error("Unsupported document");
  }
  return new File([payload.slice(split + 1)], name, { type });
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import { useVault } from "../src/lib/vault/store";
import { readFile, readIndex } from "../src/lib/vault/storage";
import { prepareShare, readShare } from "../src/lib/vault/share";
import { hashPin } from "../src/lib/vault/crypto";
import { GET, POST } from "../src/app/api/vault/share/route";

const file = new File(["original PDF bytes"], "example.pdf", { type: "application/pdf" });
const state = useVault.getState;
const storage = new Map<string, string>();

function reset() {
  storage.clear();
  Object.defineProperties(globalThis, {
    indexedDB: { configurable: true, value: new IDBFactory() },
    window: { configurable: true, value: { innerWidth: 960 } },
    localStorage: { configurable: true, value: {
      getItem: (key: string) => storage.get(key) ?? null,
      removeItem: (key: string) => storage.delete(key),
    } },
  });
  useVault.setState(useVault.getInitialState(), true);
}

test("setup waits for hydration, saves encrypted bytes and metadata and clears session on lock", async () => {
  reset();
  assert.equal(await state().setupPin("8150"), false);
  await state().hydrateVault();
  assert.equal(state().hasPin, false);
  assert.equal(await state().setupPin("8150"), true);
  await state().addDocument({ name: "Private title", category: "tickets", notes: "Private notes" }, file);
  const id = state().documents[0].id;
  assert.ok((await readIndex())?.ciphertext.byteLength);
  assert.ok((await readFile(id))?.ciphertext.byteLength);
  assert.equal(storage.size, 0);
  state().lockVault();
  assert.equal(state().session, null);
  assert.deepEqual(state().documents, []);
  await assert.rejects(state().openDocument(id));
  assert.equal(await state().setupPin("4444"), false);
  assert.equal(await state().unlockWithPin("4444"), false);
  assert.equal(await state().unlockWithPin("8150"), true);
  assert.equal(state().documents[0].notes, "Private notes");
  assert.equal(await (await state().openDocument(id)).text(), await file.text());
  await Promise.all([state().logAudit(id, "viewed"), state().logAudit(id, "downloaded")]);
  assert.equal(state().auditLogs.length, 3);
  await state().deleteDocument(id);
  assert.equal(await readFile(id), undefined);
  state().lockVault();
  await state().unlockWithPin("8150");
  assert.deepEqual(state().documents, []);
});

test("legacy previews migrate only after PIN confirmation and missing originals stay unavailable", async () => {
  reset();
  const { hash, salt } = await hashPin("2718");
  storage.set("yatri_vault_state_v1", JSON.stringify({
    pinHash: hash, salt, documents: [
      { id: "doc_image", name: "Picture", previewThumbnail: "data:image/png;base64,YWJj" },
      { id: "doc_pdf", name: "Missing PDF" },
    ],
  }));
  await state().hydrateVault();
  assert.equal(await state().unlockWithPin("0000"), false);
  assert.equal(storage.size, 1);
  assert.equal(await state().unlockWithPin("2718"), true);
  assert.equal(storage.size, 0);
  assert.equal(await (await state().openDocument("doc_image")).text(), "abc");
  await assert.rejects(state().openDocument("doc_pdf"));
});

test("only encrypted payloads round-trip through the share API and unknown or expired tokens fail", async (t) => {
  const { body, fragment } = await prepareShare(file);
  const url = "https://example.com/api/vault/share";
  const send = (hours: number) => POST(new Request(`${url}?hours=${hours}`, {
    method: "POST", headers: { "content-length": String(body.size) }, body,
  }));
  assert.equal((await send(-1)).status, 400);
  assert.equal((await GET(new Request(url + "?token=unknown"))).status, 404);
  const { token, expiresAt } = await (await send(1)).json();
  const fetchLink = () => GET(new Request(`${url}?token=${token}`));
  const response = await fetchLink();
  assert.match(response.headers.get("cache-control")!, /no-store/);
  const result = await readShare(await response.arrayBuffer(), fragment);
  assert.equal(result.name, file.name);
  assert.equal(await result.text(), await file.text());
  t.mock.method(Date, "now", () => Date.parse(expiresAt));
  assert.equal((await fetchLink()).status, 404);
});

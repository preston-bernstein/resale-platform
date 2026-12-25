import * as fc from "fast-check";
import { expect, it } from "vitest";
import { fileToBase64 } from "./intake/fileToBase64";

it("encodes any bytes so that decoding gives the bytes back", async () => {
  await fc.assert(
    fc.asyncProperty(fc.uint8Array({ maxLength: 256 }), async (bytes) => {
      const encoded = await fileToBase64(
        new File([bytes], "photo.bin", { type: "application/octet-stream" }),
      );
      const decoded = Uint8Array.from(atob(encoded), (char) =>
        char.charCodeAt(0),
      );
      expect(Array.from(decoded)).toEqual(Array.from(bytes));
    }),
  );
});

it("returns text with no data-URL prefix", async () => {
  await fc.assert(
    fc.asyncProperty(fc.uint8Array({ maxLength: 64 }), async (bytes) => {
      const encoded = await fileToBase64(new File([bytes], "photo.bin"));
      expect(encoded.startsWith("data:")).toBe(false);
      expect(encoded).toMatch(/^[A-Za-z0-9+/]*={0,2}$/);
    }),
  );
});

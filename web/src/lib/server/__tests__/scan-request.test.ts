// @vitest-environment node

import { describe, expect, it } from "vitest";
import { parseScanRequest, ScanRequestValidationError } from "../scan-request";

const JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);

describe("parseScanRequest", () => {
  it("rejects non-upload requests without supplied receipt lines instead of using seed demo rows", async () => {
    const request = new Request("http://localhost/api/scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });

    await expect(parseScanRequest(request)).rejects.toMatchObject({
      code: "BAD_PHOTO",
    } satisfies Partial<ScanRequestValidationError>);
  });

  it("rejects multipart requests without an image or supplied receipt lines", async () => {
    const form = new FormData();
    form.set("debug", "1");
    const request = new Request("http://localhost/api/scan", {
      method: "POST",
      headers: { "content-length": "512" },
      body: form,
    });

    await expect(parseScanRequest(request)).rejects.toMatchObject({
      code: "BAD_PHOTO",
    } satisfies Partial<ScanRequestValidationError>);
  });

  it("rejects supplied JSON manual lines when none are valid", async () => {
    const request = new Request("http://localhost/api/scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        lines: [{ rawName: "", lineTotal: -1, itemCode: "7290004131074" }],
      }),
    });

    await expect(parseScanRequest(request)).rejects.toMatchObject({
      code: "BAD_PHOTO",
    } satisfies Partial<ScanRequestValidationError>);
  });

  it("rejects multipart manual lines when linesJson contains only invalid rows", async () => {
    const form = new FormData();
    form.set("linesJson", JSON.stringify([{ rawName: "", lineTotal: "NaN" }]));
    form.set(
      "receiptImage",
      new File(["fake"], "receipt.jpg", { type: "image/jpeg" }),
    );
    const request = new Request("http://localhost/api/scan", {
      method: "POST",
      headers: { "content-length": "512" },
      body: form,
    });

    await expect(parseScanRequest(request)).rejects.toMatchObject({
      code: "BAD_PHOTO",
    } satisfies Partial<ScanRequestValidationError>);
  });

  it("rejects oversized multipart requests before parsing the body when content-length is known", async () => {
    const request = new Request("http://localhost/api/scan", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=test",
        "content-length": String(11 * 1024 * 1024),
      },
      body: "--test--",
    });

    await expect(parseScanRequest(request)).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
    } satisfies Partial<ScanRequestValidationError>);
  });

  it("rejects multipart requests with unknown content length before buffering form data", async () => {
    const form = new FormData();
    form.append(
      "receiptImage",
      new Blob(["receipt-bytes"], { type: "image/jpeg" }),
      "receipt.jpg",
    );
    const request = new Request("http://localhost/api/scan", {
      method: "POST",
      body: form,
    });

    await expect(parseScanRequest(request)).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
    } satisfies Partial<ScanRequestValidationError>);
  });

  it("keeps image-only multipart uploads available for OCR without persisting them", async () => {
    const form = new FormData();
    form.append(
      "receiptImage",
      new Blob([JPEG_BYTES], { type: "image/jpeg" }),
      "receipt.jpg",
    );
    const request = new Request("http://localhost/api/scan", {
      method: "POST",
      headers: { "content-length": "512" },
      body: form,
    });

    const parsed = await parseScanRequest(request);

    expect(parsed).toMatchObject({
      intakeMode: "uploaded_image_pending_ocr",
      uploadedImagePresent: true,
      receiptLines: [],
      uploadedImage: {
        mimeType: "image/jpeg",
      },
    });
    expect(parsed.uploadedImage?.fileName).toBeTruthy();
    expect(parsed.uploadedImage?.size).toBeGreaterThan(0);
    expect(parsed.uploadedImage?.bytes.byteLength).toBeGreaterThan(0);
  });

  it("rejects multipart image uploads whose bytes do not match an accepted image signature", async () => {
    const form = new FormData();
    form.append(
      "receiptImage",
      new Blob(["not an image"], { type: "image/jpeg" }),
      "receipt.jpg",
    );
    const request = new Request("http://localhost/api/scan", {
      method: "POST",
      headers: { "content-length": "512" },
      body: form,
    });

    await expect(parseScanRequest(request)).rejects.toMatchObject({
      code: "BAD_PHOTO",
    } satisfies Partial<ScanRequestValidationError>);
  });

  it("accepts a multipart debug flag without storing scan data in browser storage", async () => {
    const form = new FormData();
    form.set("debug", "1");
    form.append(
      "receiptImage",
      new Blob([JPEG_BYTES], { type: "image/jpeg" }),
      "receipt.jpg",
    );
    const request = new Request("http://localhost/api/scan", {
      method: "POST",
      headers: { "content-length": "512" },
      body: form,
    });

    const parsed = await parseScanRequest(request);

    expect(parsed.debugRequested).toBe(true);
    expect(parsed.intakeMode).toBe("uploaded_image_pending_ocr");
  });
});

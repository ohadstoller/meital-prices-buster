import type { ErrorCode, Store } from "@/types/api";
import {
  buildManualSeedDemoReceiptLines,
  type ReceiptLineInput,
} from "@/lib/backend/runtime-matcher";

export interface ParsedScanRequest {
  debugRequested: boolean;
  receiptLines: ReceiptLineInput[];
  receiptStore: Store;
  intakeMode:
    | "manual_request_lines"
    | "manual_seed_demo_without_ocr"
    | "uploaded_image_pending_ocr";
  uploadedImage: UploadedReceiptImage | null;
  uploadedImagePresent: boolean;
}

export interface UploadedReceiptImage {
  bytes: Buffer;
  fileName: string;
  mimeType: string;
  size: number;
}

interface JsonScanBody {
  debug?: unknown;
  lines?: unknown;
  store?: Partial<Store>;
}

interface UploadedFormFile {
  arrayBuffer(): Promise<ArrayBuffer>;
  name?: string;
  size: number;
  type: string;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_MULTIPART_REQUEST_BYTES = MAX_FILE_BYTES + 512 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/heic",
  "image/heif",
]);
const DEFAULT_STORE: Store = {
  name: "MVP proof receipt",
  chain: "manual-demo",
  city: "Ramat Gan",
};

export class ScanRequestValidationError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export async function parseScanRequest(request: Request): Promise<ParsedScanRequest> {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    const body = (await request.json()) as unknown;
    const jsonBody = isRecord(body) ? (body as JsonScanBody) : {};
    if (hasOwn(jsonBody, "lines")) {
      const lines = normalizeSuppliedReceiptLines(jsonBody.lines);
      return {
        debugRequested: normalizeDebugFlag(jsonBody.debug),
        receiptLines: lines,
        receiptStore: normalizeStore(jsonBody.store),
        intakeMode: "manual_request_lines",
        uploadedImage: null,
        uploadedImagePresent: false,
      };
    }
  }

  if (contentType.includes("multipart/form-data")) {
    validateMultipartContentLength(request);
    const form = await request.formData();
    const linesJson = form.get("linesJson");
    const uploadedImage = form.get("receiptImage");
    validateUploadedImage(uploadedImage);

    if (typeof linesJson === "string") {
      const lines = normalizeSuppliedReceiptLines(parseLinesJson(linesJson));
      return {
        debugRequested: normalizeDebugFlag(form.get("debug")),
        receiptLines: lines,
        receiptStore: normalizeStoreFromForm(form),
        intakeMode: "manual_request_lines",
        uploadedImage: null,
        uploadedImagePresent: isUploadedFile(uploadedImage),
      };
    }

    if (isUploadedFile(uploadedImage)) {
      return {
        debugRequested: normalizeDebugFlag(form.get("debug")),
        receiptLines: [],
        receiptStore: normalizeStoreFromForm(form),
        intakeMode: "uploaded_image_pending_ocr",
        uploadedImage: await readUploadedImage(uploadedImage),
        uploadedImagePresent: true,
      };
    }

    return {
      debugRequested: normalizeDebugFlag(form.get("debug")),
      receiptLines: buildManualSeedDemoReceiptLines(),
      receiptStore: normalizeStoreFromForm(form),
      intakeMode: "manual_seed_demo_without_ocr",
      uploadedImage: null,
      uploadedImagePresent: isUploadedFile(uploadedImage),
    };
  }

  return {
    debugRequested: false,
    receiptLines: buildManualSeedDemoReceiptLines(),
    receiptStore: DEFAULT_STORE,
    intakeMode: "manual_seed_demo_without_ocr",
    uploadedImage: null,
    uploadedImagePresent: false,
  };
}

function normalizeDebugFlag(value: unknown): boolean {
  return value === true || value === "true" || value === "1";
}

async function readUploadedImage(file: UploadedFormFile): Promise<UploadedReceiptImage> {
  return {
    bytes: Buffer.from(await file.arrayBuffer()),
    fileName: file.name ?? "receipt-image",
    mimeType: file.type,
    size: file.size,
  };
}

function parseLinesJson(linesJson: string): Array<Partial<ReceiptLineInput>> {
  try {
    const parsed = JSON.parse(linesJson) as unknown;
    if (!Array.isArray(parsed)) {
      throw new ScanRequestValidationError("BAD_PHOTO", "Manual receipt lines must be an array.");
    }
    return parsed as Array<Partial<ReceiptLineInput>>;
  } catch (error) {
    if (error instanceof ScanRequestValidationError) throw error;
    throw new ScanRequestValidationError("BAD_PHOTO", "Manual receipt lines are invalid JSON.");
  }
}

function hasOwn(value: object, key: string) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validateUploadedImage(value: FormDataEntryValue | null) {
  if (value === null) return;
  if (!isUploadedFile(value)) {
    throw new ScanRequestValidationError("BAD_PHOTO", "Receipt image must be a file.");
  }
  if (value.size > MAX_FILE_BYTES) {
    throw new ScanRequestValidationError("FILE_TOO_LARGE", "Receipt image is too large.");
  }
  if (value.size === 0 || !ACCEPTED_IMAGE_TYPES.has(value.type)) {
    throw new ScanRequestValidationError("BAD_PHOTO", "Unsupported receipt image type.");
  }
}

function isUploadedFile(value: unknown): value is UploadedFormFile {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<UploadedFormFile>;

  return (
    typeof candidate.arrayBuffer === "function" &&
    typeof candidate.size === "number" &&
    typeof candidate.type === "string"
  );
}

function validateMultipartContentLength(request: Request) {
  const rawLength = request.headers.get("content-length");
  if (!rawLength) {
    throw new ScanRequestValidationError("FILE_TOO_LARGE", "Receipt upload size is unknown.");
  }
  const length = Number(rawLength);
  if (
    !Number.isFinite(length) ||
    length <= 0 ||
    length > MAX_MULTIPART_REQUEST_BYTES
  ) {
    throw new ScanRequestValidationError("FILE_TOO_LARGE", "Receipt upload is too large.");
  }
}

function normalizeSuppliedReceiptLines(lines: unknown): ReceiptLineInput[] {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new ScanRequestValidationError(
      "BAD_PHOTO",
      "Manual receipt lines must be a non-empty array.",
    );
  }

  return lines.map((line, index) => {
    if (!line || typeof line !== "object") {
      throw new ScanRequestValidationError("BAD_PHOTO", "Manual receipt line is invalid.");
    }
    const normalized = normalizeReceiptLine(
      line as Partial<ReceiptLineInput>,
      index,
    );
    if (!normalized) {
      throw new ScanRequestValidationError("BAD_PHOTO", "Manual receipt line is invalid.");
    }
    return normalized;
  });
}

function normalizeReceiptLine(
  line: Partial<ReceiptLineInput>,
  index: number,
): ReceiptLineInput | null {
  const rawName = stringValue(line.rawName);
  const lineTotal = numberValue(line.lineTotal);

  if (!rawName || !Number.isFinite(lineTotal) || lineTotal < 0) {
    return null;
  }

  return {
    id: stringValue(line.id) || `manual_line_${index + 1}`,
    rawName,
    rawNameSource: "manual",
    itemCode: nullableStringValue(line.itemCode),
    lineTotal,
    quantity: nullableNumberValue(line.quantity),
    unit: nullableStringValue(line.unit),
    unitPrice: nullableNumberValue(line.unitPrice),
  };
}

function normalizeStore(store: Partial<Store> | undefined): Store {
  return {
    name: stringValue(store?.name) || DEFAULT_STORE.name,
    chain: stringValue(store?.chain) || DEFAULT_STORE.chain,
    city: stringValue(store?.city) || DEFAULT_STORE.city,
  };
}

function normalizeStoreFromForm(form: FormData): Store {
  return normalizeStore({
    name: formString(form, "storeName"),
    chain: formString(form, "storeChain"),
    city: formString(form, "storeCity"),
  });
}

function formString(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value : undefined;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function nullableStringValue(value: unknown): string | null {
  const normalized = stringValue(value);
  return normalized.length > 0 ? normalized : null;
}

function numberValue(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

function nullableNumberValue(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = numberValue(value);
  return Number.isFinite(parsed) ? parsed : null;
}

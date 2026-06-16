import { deflateSync } from "node:zlib";
import type { MatchedProduct, ScanResponse } from "@/types/api";

type Rgba = readonly [number, number, number, number];

const WIDTH = 1080;
const HEIGHT = 1350;

const COLORS = {
  background: [245, 238, 222, 255],
  paper: [255, 251, 242, 255],
  ink: [36, 36, 32, 255],
  muted: [107, 96, 84, 255],
  accent: [24, 125, 115, 255],
  alert: [184, 66, 48, 255],
  line: [210, 198, 178, 255],
  safe: [232, 244, 238, 255],
} satisfies Record<string, Rgba>;

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function renderSharePng(session: ScanResponse): Uint8Array {
  const canvas = new PngCanvas(WIDTH, HEIGHT, COLORS.background);
  canvas.fillRect(48, 48, 984, 1254, COLORS.paper);
  canvas.strokeRect(48, 48, 984, 1254, COLORS.ink, 4);

  canvas.drawText("MEITAL PRICE BUSTER", 92, 92, 6, COLORS.ink);
  canvas.drawText("MVP RECEIPT SUMMARY", 96, 170, 3, COLORS.muted);
  canvas.fillRect(92, 224, 896, 7, COLORS.accent);

  const tax = formatMoney(session.summary.frayerTax);
  canvas.drawText("FRAYER TAX", 96, 282, 5, COLORS.muted);
  canvas.drawText(`NIS ${tax}`, 96, 350, 11, session.summary.frayerTax > 0 ? COLORS.alert : COLORS.accent);

  const liveReady = session.capabilityFlags?.livePriceComparisonReady === true;
  const priceStatus = liveReady ? "LIVE PRICE COMPARISON READY" : "LIVE PRICE COMPARISON BLOCKED";
  canvas.fillRect(96, 508, 888, 96, liveReady ? COLORS.safe : [255, 239, 232, 255]);
  canvas.strokeRect(96, 508, 888, 96, liveReady ? COLORS.accent : COLORS.alert, 3);
  canvas.drawText(priceStatus, 124, 540, 3, liveReady ? COLORS.accent : COLORS.alert);
  canvas.drawText("PERSISTED MATCHED FACTS ONLY", 124, 574, 2, COLORS.muted);

  canvas.drawText(`PAID TOTAL   NIS ${formatMoney(session.summary.paidTotal)}`, 96, 664, 3, COLORS.ink);
  canvas.drawText(`FAIR TOTAL   NIS ${formatMoney(session.summary.fairTotal)}`, 96, 710, 3, COLORS.ink);
  canvas.drawText(`MATCHED ITEMS ${session.products.length}`, 96, 756, 3, COLORS.ink);
  canvas.drawText(`UNMATCHED     ${session.summary.unmatchedCount ?? session.unmatchedProducts?.length ?? 0}`, 96, 802, 3, COLORS.ink);

  canvas.fillRect(96, 862, 888, 3, COLORS.line);
  canvas.drawText(`STORE ${toShareText(session.store.chain || session.store.name, 26)}`, 96, 914, 3, COLORS.ink);
  canvas.drawText(`CITY  ${toShareText(session.store.city, 26)}`, 96, 960, 3, COLORS.ink);
  canvas.drawText(`DATA  ${toShareText(session.snapshotDate, 26)}`, 96, 1006, 3, COLORS.ink);

  canvas.fillRect(96, 1066, 888, 3, COLORS.line);
  canvas.drawText("TOP MATCHED FACTS", 96, 1114, 3, COLORS.muted);

  topProducts(session.products).forEach((product, index) => {
    const y = 1162 + index * 44;
    const code = product.barcode ?? product.matchType.toUpperCase();
    canvas.drawText(`${index + 1} ${toShareText(code, 18)} NIS ${formatMoney(product.pricePaid)}`, 116, y, 3, COLORS.ink);
  });

  canvas.drawText("NOT OCR PROOF. NOT ALIAS PROMOTION.", 96, 1280, 2, COLORS.muted);
  return canvas.toPng();
}

function topProducts(products: MatchedProduct[]) {
  return [...products]
    .sort((left, right) => Math.abs(right.diff) - Math.abs(left.diff) || right.pricePaid - left.pricePaid)
    .slice(0, 3);
}

function formatMoney(value: number) {
  return value.toFixed(2);
}

function toShareText(value: string, maxLength: number) {
  const ascii = value
    .normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
  const safe = ascii || "MANUAL DEMO";
  return safe.length <= maxLength ? safe : safe.slice(0, Math.max(0, maxLength - 1)).trimEnd();
}

class PngCanvas {
  private readonly pixels: Uint8Array;

  constructor(
    private readonly width: number,
    private readonly height: number,
    background: Rgba,
  ) {
    this.pixels = new Uint8Array(width * height * 4);
    this.fillRect(0, 0, width, height, background);
  }

  fillRect(x: number, y: number, width: number, height: number, color: Rgba) {
    const minX = clamp(Math.floor(x), 0, this.width);
    const minY = clamp(Math.floor(y), 0, this.height);
    const maxX = clamp(Math.ceil(x + width), 0, this.width);
    const maxY = clamp(Math.ceil(y + height), 0, this.height);

    for (let py = minY; py < maxY; py += 1) {
      for (let px = minX; px < maxX; px += 1) {
        this.setPixel(px, py, color);
      }
    }
  }

  strokeRect(x: number, y: number, width: number, height: number, color: Rgba, thickness = 2) {
    this.fillRect(x, y, width, thickness, color);
    this.fillRect(x, y + height - thickness, width, thickness, color);
    this.fillRect(x, y, thickness, height, color);
    this.fillRect(x + width - thickness, y, thickness, height, color);
  }

  drawText(text: string, x: number, y: number, scale: number, color: Rgba) {
    let cursor = x;
    for (const char of text.toUpperCase()) {
      const glyph = FONT_5X7[char] ?? FONT_5X7[" "];
      this.drawGlyph(glyph, cursor, y, scale, color);
      cursor += 6 * scale;
    }
  }

  toPng() {
    const raw = new Uint8Array((this.width * 4 + 1) * this.height);
    let rawOffset = 0;
    let pixelOffset = 0;
    for (let y = 0; y < this.height; y += 1) {
      raw[rawOffset] = 0;
      rawOffset += 1;
      raw.set(this.pixels.subarray(pixelOffset, pixelOffset + this.width * 4), rawOffset);
      rawOffset += this.width * 4;
      pixelOffset += this.width * 4;
    }

    return concat([
      PNG_SIGNATURE,
      pngChunk("IHDR", ihdr(this.width, this.height)),
      pngChunk("IDAT", deflateSync(raw)),
      pngChunk("IEND", new Uint8Array()),
    ]);
  }

  private drawGlyph(glyph: readonly string[], x: number, y: number, scale: number, color: Rgba) {
    glyph.forEach((row, rowIndex) => {
      for (let colIndex = 0; colIndex < row.length; colIndex += 1) {
        if (row[colIndex] === "1") {
          this.fillRect(x + colIndex * scale, y + rowIndex * scale, scale, scale, color);
        }
      }
    });
  }

  private setPixel(x: number, y: number, color: Rgba) {
    const offset = (y * this.width + x) * 4;
    this.pixels[offset] = color[0];
    this.pixels[offset + 1] = color[1];
    this.pixels[offset + 2] = color[2];
    this.pixels[offset + 3] = color[3];
  }
}

function ihdr(width: number, height: number) {
  const data = new Uint8Array(13);
  const view = new DataView(data.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  data[8] = 8;
  data[9] = 6;
  data[10] = 0;
  data[11] = 0;
  data[12] = 0;
  return data;
}

function pngChunk(type: string, data: Uint8Array) {
  const typeBytes = new TextEncoder().encode(type);
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(typeBytes, 4);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(concat([typeBytes, data])));
  return chunk;
}

function concat(parts: readonly Uint8Array[]) {
  const totalLength = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

const CRC_TABLE = new Uint32Array(256).map((_, index) => {
  let c = index;
  for (let bit = 0; bit < 8; bit += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

const FONT_5X7: Record<string, readonly string[]> = {
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "%": ["11001", "11010", "00100", "01000", "10110", "00110", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  "/": ["00001", "00010", "00100", "01000", "10000", "00000", "00000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
};

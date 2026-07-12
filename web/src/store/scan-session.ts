"use client";

import { create } from "zustand";
import type {
  ChatRevealProduct,
  MatchedProduct,
  ScanResponse,
  Store,
} from "@/types/api";

type UnmatchedProduct = NonNullable<ScanResponse["unmatchedProducts"]>[number];
type IntakeDiagnostics = NonNullable<NonNullable<ScanResponse["intake"]>["diagnostics"]>;

export type ChatPhase = "intro" | "progressive" | "summary";

interface ChatRevealPage {
  pageNum: number;
  totalPages: number;
  products: ChatRevealProduct[];
  isFinalPage: boolean;
}

interface ScanSessionState {
  // Set after OCR
  sessionId: string | null;
  snapshotDate: string | null;
  store: Store | null;
  paidTotal: number | null;
  fairTotal: number | null;
  frayerTax: number | null;
  frayerTaxPct: number | null;
  itemCount: number | null;
  matchedCount: number | null;
  receiptLineCount: number | null;
  unmatchedCount: number | null;
  outlierCount: number | null;
  topOutliers: Array<{ id: string; name: string; diff: number }>;
  annualProjection: number | null;
  products: MatchedProduct[];
  unmatchedProducts: UnmatchedProduct[];
  intakeDiagnostics: IntakeDiagnostics | null;

  // Chat pagination
  currentPage: number;
  totalPages: number;
  revealedProducts: ChatRevealProduct[];
  chatPhase: ChatPhase;
  chatIntroDone: boolean;
  chatSummaryDone: boolean;
  chatPages: ChatRevealPage[];
  chatPageDones: Record<number, boolean>;
  chatRevealedCount: number;

  // Upload preview (in-memory only — never persisted)
  uploadPreviewUrl: string | null;
  uploadFile: File | null;

  // Actions
  setUploadPreview: (url: string | null, file?: File | null) => void;
  setScanResult: (result: ScanResponse) => void;
  appendRevealedProducts: (products: ChatRevealProduct[]) => void;
  setPagination: (page: number, totalPages: number) => void;
  setChatPhase: (phase: ChatPhase) => void;
  setChatIntroDone: (done: boolean) => void;
  setChatSummaryDone: (done: boolean) => void;
  appendChatPage: (page: ChatRevealPage, revealedCount: number) => void;
  setChatPageDone: (pageNum: number, done: boolean) => void;
  reset: () => void;
}

const initialState = {
  sessionId: null,
  snapshotDate: null,
  store: null,
  paidTotal: null,
  fairTotal: null,
  frayerTax: null,
  frayerTaxPct: null,
  itemCount: null,
  matchedCount: null,
  receiptLineCount: null,
  unmatchedCount: null,
  outlierCount: null,
  topOutliers: [],
  annualProjection: null,
  products: [],
  unmatchedProducts: [],
  intakeDiagnostics: null,
  currentPage: 0,
  totalPages: 0,
  revealedProducts: [],
  chatPhase: "intro",
  chatIntroDone: false,
  chatSummaryDone: false,
  chatPages: [],
  chatPageDones: {},
  chatRevealedCount: 0,
  uploadPreviewUrl: null,
  uploadFile: null,
} satisfies Omit<
  ScanSessionState,
  | "setUploadPreview"
  | "setScanResult"
  | "appendRevealedProducts"
  | "setPagination"
  | "setChatPhase"
  | "setChatIntroDone"
  | "setChatSummaryDone"
  | "appendChatPage"
  | "setChatPageDone"
  | "reset"
>;

export const useScanSession = create<ScanSessionState>((set, get) => ({
  ...initialState,

  setUploadPreview: (url, file = null) => {
    // Revoke the previous blob URL to prevent memory leak.
    const prev = get().uploadPreviewUrl;
    if (prev && prev.startsWith("blob:")) {
      URL.revokeObjectURL(prev);
    }
    set({ uploadPreviewUrl: url, uploadFile: file });
  },

  setScanResult: (result) =>
    set({
      sessionId: result.sessionId,
      snapshotDate: result.snapshotDate,
      store: result.store,
      paidTotal: result.summary.paidTotal,
      fairTotal: result.summary.fairTotal,
      frayerTax: result.summary.frayerTax,
      frayerTaxPct: result.summary.frayerTaxPct,
      itemCount: result.summary.itemCount,
      matchedCount: result.summary.matchedCount ?? result.products.length,
      receiptLineCount:
        result.summary.receiptLineCount ??
        result.products.length + (result.unmatchedProducts?.length ?? 0),
      unmatchedCount:
        result.summary.unmatchedCount ?? result.unmatchedProducts?.length ?? 0,
      outlierCount: result.summary.outlierCount,
      topOutliers: result.summary.topOutliers,
      annualProjection: result.summary.annualProjection,
      products: result.products,
      unmatchedProducts: result.unmatchedProducts ?? [],
      intakeDiagnostics: result.intake?.diagnostics ?? null,
      currentPage: 0,
      totalPages: 0,
      revealedProducts: [],
      chatPhase: "intro",
      chatIntroDone: false,
      chatSummaryDone: false,
      chatPages: [],
      chatPageDones: {},
      chatRevealedCount: 0,
    }),

  appendRevealedProducts: (products) =>
    set((s) => ({
      revealedProducts: [...s.revealedProducts, ...products],
    })),

  setPagination: (page, totalPages) => set({ currentPage: page, totalPages }),

  setChatPhase: (phase) => set({ chatPhase: phase }),

  setChatIntroDone: (done) => set({ chatIntroDone: done }),

  setChatSummaryDone: (done) => set({ chatSummaryDone: done }),

  appendChatPage: (page, revealedCount) =>
    set((s) => ({
      chatPages: [...s.chatPages, page],
      chatRevealedCount: revealedCount,
    })),

  setChatPageDone: (pageNum, done) =>
    set((s) => ({
      chatPageDones: { ...s.chatPageDones, [pageNum]: done },
    })),

  reset: () => {
    const prev = get().uploadPreviewUrl;
    if (prev && prev.startsWith("blob:")) {
      URL.revokeObjectURL(prev);
    }
    set({ ...initialState });
  },
}));

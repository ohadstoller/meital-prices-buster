export const BARCODE_KINDS = [
  "global_ean13",
  "global_upca",
  "chain_private",
  "weighted_internal",
  "invalid",
  "unknown",
] as const;

export type BarcodeKind = (typeof BARCODE_KINDS)[number];

export const REVIEW_STATUSES = [
  "auto",
  "manual",
  "needs_review",
  "deprecated",
] as const;

export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const ALIAS_TYPES = [
  "source_name",
  "receipt_name",
  "manual",
  "barcode",
] as const;

export type AliasType = (typeof ALIAS_TYPES)[number];

export const ALIAS_CREATION_METHODS = [
  "barcode_global",
  "exact_normalized",
  "offline_score",
  "manual_review",
] as const;

export type AliasCreationMethod = (typeof ALIAS_CREATION_METHODS)[number];

export const PRODUCT_MATCH_DECISIONS = [
  "pending",
  "accepted",
  "rejected",
  "needs_manual_review",
] as const;

export type ProductMatchDecision = (typeof PRODUCT_MATCH_DECISIONS)[number];

export type ProductIdentityRef = string | number;

export interface ProductQuantityIdentity {
  quantityValue?: number | null;
  quantityUnit?: string | null;
  unitOfMeasure?: string | null;
  packCount?: number | null;
}

export interface SourceProductIdentity extends ProductQuantityIdentity {
  id?: ProductIdentityRef;
  chainId?: ProductIdentityRef;
  chainCode?: string | null;
  sourceItemCode: string;
  sourceItemName: string;
  normalizedName: string;
  manufacturerName?: string | null;
  brand?: string | null;
  category?: string | null;
  barcodeKind: BarcodeKind;
  isWeighted: boolean;
}

export interface CanonicalProductIdentity extends ProductQuantityIdentity {
  id?: ProductIdentityRef;
  canonicalName: string;
  normalizedName: string;
  brand?: string | null;
  manufacturerName?: string | null;
  category?: string | null;
  reviewStatus: ReviewStatus;
}

export interface ProductAliasIdentity {
  id?: ProductIdentityRef;
  canonicalProductId: ProductIdentityRef;
  sourceProductId?: ProductIdentityRef | null;
  aliasName: string;
  normalizedAlias: string;
  aliasType: AliasType;
  aliasCreationMethod: AliasCreationMethod;
  confidence: number;
  active: boolean;
  reasons?: Record<string, unknown> | null;
}

export interface ProductMatchCandidateIdentity {
  id?: ProductIdentityRef;
  leftSourceProductId?: ProductIdentityRef | null;
  rightSourceProductId?: ProductIdentityRef | null;
  canonicalProductId?: ProductIdentityRef | null;
  score: number;
  decision: ProductMatchDecision;
  reasons?: Record<string, unknown> | null;
}

export type SourceCodeClassificationReason =
  | "empty"
  | "valid_ean13"
  | "valid_upca"
  | "internal_weighted_prefix"
  | "invalid_ean13_checksum"
  | "numeric_private_source_code"
  | "code_like_private_source_code"
  | "not_code_like";

export interface ClassifiedSourceCode {
  input: string | null;
  normalizedCode: string | null;
  barcodeKind: BarcodeKind;
  isWeighted: boolean;
  isGlobalBarcode: boolean;
  reason: SourceCodeClassificationReason;
}

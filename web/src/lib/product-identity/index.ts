export { classifySourceCode } from "./classify-source-code";
export {
  classifyGoldSetExpectation,
  evaluateGoldSetReadiness,
} from "./gold-set-evaluator";
export { normalizeProductName } from "./normalize-product-name";
export {
  buildStaticSourceOfTruthIndex,
  evaluateStaticSourceOfTruthReadiness,
  inspectInactiveBarcodeAliasCandidate,
  lookupCanonicalProductByKey,
  lookupSourceRow,
} from "./source-of-truth-evaluator";
export type {
  BarcodeEvidence,
  GoldSetArtifact,
  GoldSetCase,
  GoldSetCaseType,
  GoldSetEvaluationCase,
  GoldSetEvaluationReport,
  GoldSetExpectedConfidenceBand,
  GoldSetExpectedDecision,
  GoldSetExpectedMatchType,
  GoldSetExpectedRuntimeMatchMethod,
  GoldSetExpectationKind,
} from "./gold-set-evaluator";
export type {
  StaticBarcodeAliasCandidate,
  StaticBarcodeAliasInspectionResult,
  StaticCanonicalLookupResult,
  StaticCanonicalProduct,
  StaticCanonicalSeedFixture,
  StaticLookupMiss,
  StaticLookupStatus,
  StaticSourceOfTruthArtifacts,
  StaticSourceOfTruthFixtureReadiness,
  StaticSourceOfTruthIndex,
  StaticSourceOfTruthMappingContract,
  StaticSourceOfTruthMappingReadiness,
  StaticSourceOfTruthReadinessReport,
  StaticSourceProductRow,
  StaticSourceRowLookupQuery,
  StaticSourceRowLookupResult,
} from "./source-of-truth-evaluator";
export type {
  AliasCreationMethod,
  AliasType,
  BarcodeKind,
  CanonicalProductIdentity,
  ClassifiedSourceCode,
  ProductAliasIdentity,
  ProductIdentityRef,
  ProductMatchCandidateIdentity,
  ProductMatchDecision,
  ProductQuantityIdentity,
  ReviewStatus,
  SourceCodeClassificationReason,
  SourceProductIdentity,
} from "./types";
export {
  ALIAS_CREATION_METHODS,
  ALIAS_TYPES,
  BARCODE_KINDS,
  PRODUCT_MATCH_DECISIONS,
  REVIEW_STATUSES,
} from "./types";

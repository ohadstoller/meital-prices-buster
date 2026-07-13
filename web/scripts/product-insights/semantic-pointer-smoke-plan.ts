import { createHash } from "node:crypto";

export const SEMANTIC_POINTER_SMOKE_PLAN_KIND =
  "semantic_pointer_live_smoke_plan" as const;
export const SEMANTIC_POINTER_SMOKE_PLAN_VERSION = "1.2" as const;

export type SemanticPointerSmokeCaseRole =
  | "target_positive"
  | "target_negative"
  | "unrelated_positive";

export interface SemanticPointerSmokeInsightIdentity {
  category: string | null;
  displayBodySha256: string;
  reasonCategory: string | null;
  textSha256: string;
}

export type SemanticPointerSmokeNegativePostState =
  | { policy: "no_insight" }
  | {
      insightIdentity: SemanticPointerSmokeInsightIdentity;
      policy: "exact_unrelated_insight";
    };

interface SemanticPointerSmokePlanCaseBase {
  barcode: string;
  canonicalProductId: string;
  label: string;
}

export interface SemanticPointerSmokeTargetPositiveCase
  extends SemanticPointerSmokePlanCaseBase {
  role: "target_positive";
  shouldShowInsight: boolean;
}

export interface SemanticPointerSmokeUnrelatedPositiveCase
  extends SemanticPointerSmokePlanCaseBase {
  insightIdentity: SemanticPointerSmokeInsightIdentity;
  role: "unrelated_positive";
  shouldShowInsight: boolean;
}

export interface SemanticPointerSmokeNegativeCase
  extends SemanticPointerSmokePlanCaseBase {
  postState: SemanticPointerSmokeNegativePostState;
  role: "target_negative";
  shouldShowInsight: boolean;
  transition: "legacy_target_false_positive" | "stable";
}

export type SemanticPointerSmokePlanCase =
  | SemanticPointerSmokeTargetPositiveCase
  | SemanticPointerSmokeUnrelatedPositiveCase
  | SemanticPointerSmokeNegativeCase;

export interface SemanticPointerSmokePlan {
  approvedTargetInsight: SemanticPointerSmokeInsightIdentity;
  artifactKind: typeof SEMANTIC_POINTER_SMOKE_PLAN_KIND;
  artifactVersion: typeof SEMANTIC_POINTER_SMOKE_PLAN_VERSION;
  cases: SemanticPointerSmokePlanCase[];
  planId: string;
  targetPointerId: string;
}

export const FROZEN_FISH_APPROVED_INSIGHT_TEXT =
  "דג קפוא זה דג שמת, קפא ונכנס לשקית — לא סלמון שעבר חוויה רוחנית בנורווגיה. בישראל כל פילה קפוא מגיע כאילו שחה לכאן עם דרכון דיפלומטי. הטריק הוא לא רק מחיר הדג; זה גלייזינג, שכבת קרח, אריזות שמדברות בקילו, כשרות, יבואנים, מקפיאים ורשתות שיודעות שאף אחד לא יחשב מחיר למאה גרם אחרי הפשרה. הממשלה נכשלה כי לא הכריחה את המדף להגיד בפשטות כמה דג אתה קונה וכמה מים מצטרפים אליו. אנחנו מפשירים פילה, שופכים חצי שקית לכיור — ומגלים ששוב דגו אותנו.";

export const FROZEN_FISH_UNRELATED_CHOCOLATE_CONTROL_TEXT =
  "שוקולד של 100 גרם הפך מפרס קטן לקנס קטן. גם כשמחירי הקקאו עולים, עדיין קשה להסביר למה נחמה חומה בסיסית מטפסת לדו־ספרתי כאילו כל קובייה עברה בידוק ביטחוני. זה לא רק קקאו; זה יבוא מסורבל, כשרות, מדף צפוף, מותגים חזקים ורשתות שמעדיפות תחרות רזה. התאגידים מעלים סוכר, הפוליטיקאים מעלים כתפיים, ואנחנו עומדים מול המדף ומגלים שהדבר היחיד שנמס באמת הוא האומץ לטפל בזה.";

export interface SemanticPointerSmokePlanBinding {
  planHash: string;
  planId: string;
  targetPointerId: string;
}

export const FROZEN_FISH_SEMANTIC_POINTER_SMOKE_PLAN: SemanticPointerSmokePlan = {
  approvedTargetInsight: {
    category: "למה זה יקר",
    displayBodySha256:
      "sha256:fb761c0df9e695b436ab1f7b348ca30dc39f957ba6b4b95660c3dce88f1b941b",
    reasonCategory: "import_tax",
    textSha256:
      "sha256:fb761c0df9e695b436ab1f7b348ca30dc39f957ba6b4b95660c3dce88f1b941b",
  },
  artifactKind: SEMANTIC_POINTER_SMOKE_PLAN_KIND,
  artifactVersion: SEMANTIC_POINTER_SMOKE_PLAN_VERSION,
  planId: "frozen_fish_controlled_receipt_v1",
  targetPointerId: "frozen_fish",
  cases: [
    {
      barcode: "7290004645632",
      canonicalProductId: "13089",
      label: "true_frozen_fish",
      role: "target_positive",
      shouldShowInsight: true,
    },
    {
      barcode: "7290008750677",
      canonicalProductId: "14651",
      insightIdentity: {
        category: "למה זה יקר",
        displayBodySha256:
          "sha256:970367e4f3bd420e619d2982cc0664ad133e0f58069b739f7976ccb906076ce9",
        reasonCategory: "market_concentration",
        textSha256:
          "sha256:970367e4f3bd420e619d2982cc0664ad133e0f58069b739f7976ccb906076ce9",
      },
      label: "unrelated_chocolate_control",
      role: "unrelated_positive",
      shouldShowInsight: true,
    },
    {
      barcode: "7290001303214",
      canonicalProductId: "10113",
      label: "frozen_chicken",
      postState: { policy: "no_insight" },
      role: "target_negative",
      shouldShowInsight: false,
      transition: "legacy_target_false_positive",
    },
    {
      barcode: "7290017712628",
      canonicalProductId: "20175",
      label: "salmon_cat_food",
      postState: { policy: "no_insight" },
      role: "target_negative",
      shouldShowInsight: false,
      transition: "legacy_target_false_positive",
    },
    {
      barcode: "7290002517566",
      canonicalProductId: "11389",
      label: "fish_seasoning",
      postState: { policy: "no_insight" },
      role: "target_negative",
      shouldShowInsight: false,
      transition: "legacy_target_false_positive",
    },
    {
      barcode: "7290112340122",
      canonicalProductId: "25989",
      label: "three_grain_cereal_cakes",
      postState: { policy: "no_insight" },
      role: "target_negative",
      shouldShowInsight: false,
      transition: "legacy_target_false_positive",
    },
  ],
};

export function parseSemanticPointerSmokePlan(
  value: unknown,
): SemanticPointerSmokePlan {
  assertRecord(value, "Smoke plan must be an object.");
  assertExactKeys(
    value,
    [
      "approvedTargetInsight",
      "artifactKind",
      "artifactVersion",
      "cases",
      "planId",
      "targetPointerId",
    ],
    "Smoke plan",
  );
  assert(
    value.artifactKind === SEMANTIC_POINTER_SMOKE_PLAN_KIND &&
      value.artifactVersion === SEMANTIC_POINTER_SMOKE_PLAN_VERSION,
    "Smoke plan identity/version is invalid.",
  );
  assertIdentifier(value.planId, "Smoke plan planId");
  assertIdentifier(value.targetPointerId, "Smoke plan targetPointerId");
  const approvedTargetInsight = parseInsightIdentity(
    value.approvedTargetInsight,
    "Smoke plan approvedTargetInsight",
  );
  assert(Array.isArray(value.cases), "Smoke plan cases must be an array.");

  const cases = value.cases.map((candidate, index) =>
    parseSmokeCase(candidate, index),
  );
  const duplicateBarcode = firstDuplicate(cases.map(({ barcode }) => barcode));
  const duplicateCanonical = firstDuplicate(
    cases.map(({ canonicalProductId }) => canonicalProductId),
  );
  const duplicateLabel = firstDuplicate(cases.map(({ label }) => label));
  assert(!duplicateBarcode, `Smoke plan contains duplicate barcode ${duplicateBarcode}.`);
  assert(
    !duplicateCanonical,
    `Smoke plan contains duplicate canonical product ${duplicateCanonical}.`,
  );
  assert(!duplicateLabel, `Smoke plan contains duplicate label ${duplicateLabel}.`);

  for (const role of [
    "target_positive",
    "target_negative",
    "unrelated_positive",
  ] as const) {
    assert(
      cases.some((candidate) => candidate.role === role),
      `Smoke plan requires at least one ${role} case.`,
    );
  }

  for (const candidate of cases) {
    const unrelatedIdentity = candidate.role === "unrelated_positive"
      ? candidate.insightIdentity
      : candidate.role === "target_negative" &&
          candidate.postState.policy === "exact_unrelated_insight"
        ? candidate.postState.insightIdentity
        : null;
    if (unrelatedIdentity) {
      assert(
        stableStringify(unrelatedIdentity) !==
          stableStringify(approvedTargetInsight),
        `Smoke plan case ${candidate.label} exact unrelated identity must differ from the approved target insight.`,
      );
    }
  }

  const expectedDisplayStates = semanticPointerSmokeExpectedDisplayStates({
    approvedTargetInsight,
    cases,
  });
  cases.forEach((candidate, index) => {
    assert(
      candidate.shouldShowInsight === expectedDisplayStates[index],
      `Smoke plan case ${candidate.label} shouldShowInsight must be ${String(expectedDisplayStates[index])} from the exact ordered insight identities.`,
    );
  });

  return {
    approvedTargetInsight,
    artifactKind: SEMANTIC_POINTER_SMOKE_PLAN_KIND,
    artifactVersion: SEMANTIC_POINTER_SMOKE_PLAN_VERSION,
    cases,
    planId: value.planId,
    targetPointerId: value.targetPointerId,
  };
}

export function semanticPointerSmokeExpectedDisplayStates(
  plan: Pick<SemanticPointerSmokePlan, "approvedTargetInsight" | "cases">,
): boolean[] {
  const seenInsightIdentities = new Set<string>();
  return plan.cases.map((candidate) => {
    const identity = candidate.role === "target_positive"
      ? plan.approvedTargetInsight
      : candidate.role === "unrelated_positive"
        ? candidate.insightIdentity
        : candidate.postState.policy === "exact_unrelated_insight"
          ? candidate.postState.insightIdentity
          : null;
    if (identity === null) return false;
    const key = identity.displayBodySha256;
    const shouldShowInsight = !seenInsightIdentities.has(key);
    seenInsightIdentities.add(key);
    return shouldShowInsight;
  });
}

export function semanticPointerSmokePlanBinding(
  plan: SemanticPointerSmokePlan,
): SemanticPointerSmokePlanBinding {
  const validated = parseSemanticPointerSmokePlan(plan);
  return {
    planHash: `sha256:${createHash("sha256")
      .update(stableStringify(validated), "utf8")
      .digest("hex")}`,
    planId: validated.planId,
    targetPointerId: validated.targetPointerId,
  };
}

function parseSmokeCase(
  value: unknown,
  index: number,
): SemanticPointerSmokePlanCase {
  assertRecord(value, `Smoke plan case ${index + 1} must be an object.`);
  assert(
    typeof value.barcode === "string" && /^[0-9]{8,14}$/u.test(value.barcode),
    `Smoke plan case ${index + 1} barcode must contain 8-14 digits.`,
  );
  assert(
    typeof value.canonicalProductId === "string" &&
      /^[1-9][0-9]*$/u.test(value.canonicalProductId),
    `Smoke plan case ${index + 1} canonicalProductId must be canonical decimal text.`,
  );
  assertIdentifier(value.label, `Smoke plan case ${index + 1} label`);
  assert(
    value.role === "target_positive" ||
      value.role === "target_negative" ||
      value.role === "unrelated_positive",
    `Smoke plan case ${index + 1} role is invalid.`,
  );
  const base = {
    barcode: value.barcode,
    canonicalProductId: value.canonicalProductId,
    label: value.label,
  };
  if (value.role === "target_negative") {
    assert(
      typeof value.shouldShowInsight === "boolean",
      `Smoke plan case ${index + 1} target_negative requires explicit shouldShowInsight.`,
    );
    assertExactKeys(
      value,
      [
        "barcode",
        "canonicalProductId",
        "label",
        "postState",
        "role",
        "shouldShowInsight",
        "transition",
      ],
      `Smoke plan case ${index + 1}`,
    );
    assert(
      value.transition === "legacy_target_false_positive" ||
        value.transition === "stable",
      `Smoke plan case ${index + 1} target_negative transition is invalid.`,
    );
    const postState = parseNegativePostState(
      value.postState,
      `Smoke plan case ${index + 1} postState`,
    );
    assert(
      postState.policy !== "no_insight" || value.shouldShowInsight === false,
      `Smoke plan case ${index + 1} no_insight requires shouldShowInsight=false.`,
    );
    return {
      ...base,
      postState,
      role: value.role,
      shouldShowInsight: value.shouldShowInsight,
      transition: value.transition,
    };
  }
  assert(
    typeof value.shouldShowInsight === "boolean",
    `Smoke plan case ${index + 1} ${value.role} requires explicit shouldShowInsight.`,
  );
  if (value.role === "unrelated_positive") {
    assertExactKeys(
      value,
      [
        "barcode",
        "canonicalProductId",
        "insightIdentity",
        "label",
        "role",
        "shouldShowInsight",
      ],
      `Smoke plan case ${index + 1}`,
    );
    return {
      ...base,
      insightIdentity: parseInsightIdentity(
        value.insightIdentity,
        `Smoke plan case ${index + 1} insightIdentity`,
      ),
      role: value.role,
      shouldShowInsight: value.shouldShowInsight,
    };
  }
  assertExactKeys(
    value,
    ["barcode", "canonicalProductId", "label", "role", "shouldShowInsight"],
    `Smoke plan case ${index + 1}`,
  );
  return {
    ...base,
    role: value.role,
    shouldShowInsight: value.shouldShowInsight,
  };
}

function parseNegativePostState(
  value: unknown,
  label: string,
): SemanticPointerSmokeNegativePostState {
  assertRecord(value, `${label} must be an object.`);
  assert(
    value.policy === "no_insight" ||
      value.policy === "exact_unrelated_insight",
    `${label} policy is invalid.`,
  );
  if (value.policy === "exact_unrelated_insight") {
    assertExactKeys(value, ["insightIdentity", "policy"], label);
    return {
      insightIdentity: parseInsightIdentity(
        value.insightIdentity,
        `${label} insightIdentity`,
      ),
      policy: value.policy,
    };
  }
  assertExactKeys(value, ["policy"], label);
  return { policy: value.policy };
}

function parseInsightIdentity(
  value: unknown,
  label: string,
): SemanticPointerSmokeInsightIdentity {
  assertRecord(value, `${label} must be an object.`);
  assertExactKeys(
    value,
    ["category", "displayBodySha256", "reasonCategory", "textSha256"],
    label,
  );
  assertNullableNonEmptyString(value.category, `${label} category`);
  assertNullableNonEmptyString(
    value.reasonCategory,
    `${label} reasonCategory`,
  );
  assert(
    typeof value.displayBodySha256 === "string" &&
      /^sha256:[a-f0-9]{64}$/u.test(value.displayBodySha256),
    `${label} displayBodySha256 must be a lowercase sha256 binding.`,
  );
  assert(
    typeof value.textSha256 === "string" &&
      /^sha256:[a-f0-9]{64}$/u.test(value.textSha256),
    `${label} textSha256 must be a lowercase sha256 binding.`,
  );
  return {
    category: value.category,
    displayBodySha256: value.displayBodySha256,
    reasonCategory: value.reasonCategory,
    textSha256: value.textSha256,
  };
}

export function semanticPointerSmokeInsightIdentity(input: {
  category: string | null;
  reasonCategory: string | null;
  text: string;
}): SemanticPointerSmokeInsightIdentity {
  assertNullableNonEmptyString(
    input.category,
    "Smoke insight identity category",
  );
  assertNullableNonEmptyString(
    input.reasonCategory,
    "Smoke insight identity reasonCategory",
  );
  assert(
    typeof input.text === "string" && input.text.trim().length > 0,
    "Smoke insight identity text is empty.",
  );
  return {
    category: input.category,
    displayBodySha256: semanticPointerSmokeDisplayBodyHash(input.text),
    reasonCategory: input.reasonCategory,
    textSha256: `sha256:${createHash("sha256")
      .update(input.text, "utf8")
      .digest("hex")}`,
  };
}

export function semanticPointerSmokeDisplayBodyHash(text: string): string {
  assert(
    typeof text === "string" && text.trim().length > 0,
    "Smoke display insight text is empty.",
  );
  const normalizedBody = text.normalize("NFKC").replace(/\s+/gu, " ").trim();
  return `sha256:${createHash("sha256")
    .update(normalizedBody, "utf8")
    .digest("hex")}`;
}

function assertNullableNonEmptyString(
  value: unknown,
  label: string,
): asserts value is string | null {
  assert(
    value === null ||
      (typeof value === "string" && value.trim().length > 0),
    `${label} must be a non-empty string or null.`,
  );
}

function firstDuplicate(values: string[]): string | null {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) return value;
    seen.add(value);
  }
  return null;
}

function assertIdentifier(value: unknown, label: string): asserts value is string {
  assert(
    typeof value === "string" && /^[a-z0-9][a-z0-9_-]*$/u.test(value),
    `${label} must be a lowercase identifier.`,
  );
}

function assertExactKeys(
  value: Record<string, unknown>,
  expected: string[],
  label: string,
): void {
  const actual = Object.keys(value).sort(compareCodePoints);
  const sortedExpected = [...expected].sort(compareCodePoints);
  assert(
    stableStringify(actual) === stableStringify(sortedExpected),
    `${label} keys must be exactly ${sortedExpected.join(", ")}.`,
  );
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((child) => stableStringify(child)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort(compareCodePoints)
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function compareCodePoints(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function assertRecord(
  value: unknown,
  message: string,
): asserts value is Record<string, unknown> {
  assert(Boolean(value) && typeof value === "object" && !Array.isArray(value), message);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

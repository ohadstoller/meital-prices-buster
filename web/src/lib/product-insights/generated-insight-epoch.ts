export const GENERATED_INSIGHT_TRANSACTION_LOCK_KEY =
  "781934135407731144" as const;

export interface GeneratedInsightEpochClient {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{
    rowCount: number | null;
    rows: Row[];
  }>;
}

/**
 * Holds the current generated-insight epoch for one scan transaction.
 * Promotion cannot switch active insight rows until the scan has persisted its
 * session and committed; scans that start during promotion wait for its commit.
 */
export async function acquireGeneratedInsightScanEpoch(
  client: GeneratedInsightEpochClient,
): Promise<void> {
  await client.query(
    "SELECT pg_advisory_xact_lock_shared($1::bigint)",
    [GENERATED_INSIGHT_TRANSACTION_LOCK_KEY],
  );
}

/**
 * Acquires the session-scoped exclusive counterpart used by promotion.
 *
 * This must happen before BEGIN SERIALIZABLE. A transaction-scoped advisory
 * lock is acquired by a SELECT inside the transaction, which can establish a
 * snapshot before the SELECT finishes waiting on an older scan. The
 * session-scoped lock finishes in its own autocommit statement, so promotion's
 * later serializable transaction always starts after older scans commit.
 */
export async function acquireGeneratedInsightPromotionEpoch(
  client: GeneratedInsightEpochClient,
): Promise<void> {
  await client.query(
    "SELECT pg_advisory_lock($1::bigint)",
    [GENERATED_INSIGHT_TRANSACTION_LOCK_KEY],
  );
}

export async function releaseGeneratedInsightPromotionEpoch(
  client: GeneratedInsightEpochClient,
): Promise<void> {
  const result = await client.query<{ unlocked: boolean }>(
    "SELECT pg_advisory_unlock($1::bigint) AS unlocked",
    [GENERATED_INSIGHT_TRANSACTION_LOCK_KEY],
  );
  if (result.rows[0]?.unlocked !== true) {
    throw new Error("Generated-insight promotion epoch was not held by this session.");
  }
}

export async function withGeneratedInsightPromotionEpoch<Value>(
  client: GeneratedInsightEpochClient,
  operation: () => Promise<Value>,
): Promise<Value> {
  await acquireGeneratedInsightPromotionEpoch(client);
  let operationFailed = false;
  let operationError: unknown;
  try {
    return await operation();
  } catch (error) {
    operationFailed = true;
    operationError = error;
    throw error;
  } finally {
    try {
      await releaseGeneratedInsightPromotionEpoch(client);
    } catch (releaseError) {
      if (operationFailed) {
        throw new AggregateError(
          [operationError, releaseError],
          "Generated-insight promotion failed and its session lock could not be released.",
        );
      }
      throw releaseError;
    }
  }
}

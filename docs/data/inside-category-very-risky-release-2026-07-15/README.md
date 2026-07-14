# Inside Category very-risky release

This release suppresses 70 reviewed product/pointer matches that were judged likely to point to the wrong Inside Category insight.

- Source input hash: `sha256:a27df64fc51d5ee12fc2d4fd5613d9b5c17900abb27a2481a116746beb03cb77`
- Target count: 70 canonical-product/pointer pairs
- Change: set the matching insight rows to `active = false`; products and evidence are retained
- Rollback data: `insights_inside_category_q_20260715_70`
- Matching key: canonical product ID plus the pointer ID in `metadata.seedNames`

The SQL migration is intentionally fail-closed: it refuses to run when its backup table already contains rows, requires all 70 active targets before updating, and verifies that no active target remains afterward.

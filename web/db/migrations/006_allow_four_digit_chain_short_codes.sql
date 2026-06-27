DO $$
DECLARE
  old_short_code_constraint_name TEXT;
  old_suffix_constraint_name TEXT;
BEGIN
  SELECT constraint_meta.conname
    INTO old_short_code_constraint_name
  FROM pg_constraint AS constraint_meta
  WHERE constraint_meta.conrelid = 'public.chain_short_code_candidates'::regclass
    AND constraint_meta.contype = 'c'
    AND pg_get_constraintdef(constraint_meta.oid) ILIKE '%short_code%'
    AND pg_get_constraintdef(constraint_meta.oid) ILIKE '%^[0-9]{5,7}$%'
  LIMIT 1;

  IF old_short_code_constraint_name IS NOT NULL THEN
    EXECUTE format(
      'ALTER TABLE chain_short_code_candidates DROP CONSTRAINT %I',
      old_short_code_constraint_name
    );
  END IF;

  SELECT constraint_meta.conname
    INTO old_suffix_constraint_name
  FROM pg_constraint AS constraint_meta
  WHERE constraint_meta.conrelid = 'public.chain_short_code_candidates'::regclass
    AND constraint_meta.contype = 'c'
    AND pg_get_constraintdef(constraint_meta.oid) ILIKE '%suffix_length%'
    AND pg_get_constraintdef(constraint_meta.oid) ILIKE '%BETWEEN 5 AND 7%'
  LIMIT 1;

  IF old_suffix_constraint_name IS NOT NULL THEN
    EXECUTE format(
      'ALTER TABLE chain_short_code_candidates DROP CONSTRAINT %I',
      old_suffix_constraint_name
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.chain_short_code_candidates'::regclass
      AND conname = 'chain_short_code_candidates_short_code_check'
  ) THEN
    ALTER TABLE chain_short_code_candidates
      ADD CONSTRAINT chain_short_code_candidates_short_code_check
      CHECK (short_code ~ '^[0-9]{4,7}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.chain_short_code_candidates'::regclass
      AND conname = 'chain_short_code_candidates_check'
  ) THEN
    ALTER TABLE chain_short_code_candidates
      ADD CONSTRAINT chain_short_code_candidates_check
      CHECK (suffix_length BETWEEN 4 AND 7 AND suffix_length = length(short_code));
  END IF;
END $$;

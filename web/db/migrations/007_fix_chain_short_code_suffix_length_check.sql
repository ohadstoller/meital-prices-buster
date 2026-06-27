DO $$
DECLARE
  suffix_constraint_name TEXT;
BEGIN
  SELECT constraint_meta.conname
    INTO suffix_constraint_name
  FROM pg_constraint AS constraint_meta
  WHERE constraint_meta.conrelid = 'public.chain_short_code_candidates'::regclass
    AND constraint_meta.contype = 'c'
    AND pg_get_constraintdef(constraint_meta.oid) ILIKE '%suffix_length%'
    AND pg_get_constraintdef(constraint_meta.oid) ILIKE '%length(short_code)%'
  LIMIT 1;

  IF suffix_constraint_name IS NOT NULL THEN
    EXECUTE format(
      'ALTER TABLE chain_short_code_candidates DROP CONSTRAINT %I',
      suffix_constraint_name
    );
  END IF;

  ALTER TABLE chain_short_code_candidates
    ADD CONSTRAINT chain_short_code_candidates_check
    CHECK (suffix_length BETWEEN 4 AND 7 AND suffix_length = length(short_code));
END $$;

-- Gives the "user" table a primary key on id (board item 8.8 of VTK IAM): the script that created the table had none,
-- so nothing stopped two rows from sharing an id. The code never writes an id itself (the column default makes a new
-- uuid), so the release that is running keeps working during and after this script.
-- Safe to run more than once: it does nothing when the table already has a primary key, and only says which one.
--
-- Before running it, this query must return no row (an id held by several rows, or no id at all), otherwise the
-- script stops with an error and changes nothing:
--
--   SELECT id, COUNT(*) AS total FROM public."user" GROUP BY id HAVING COUNT(*) > 1 OR id IS NULL;
--
-- Run it with: psql "<connection>" -v ON_ERROR_STOP=1 -f Script-Migration-User-Primary-Key.sql
--
-- To undo it (only the key this script added, never one that was there before):
--
--   ALTER TABLE public."user" DROP CONSTRAINT IF EXISTS user_pkey;

BEGIN;

DO $$
DECLARE
  existing_primary_key text;
  shared_or_missing_ids bigint;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO existing_primary_key
  FROM pg_constraint WHERE conrelid = 'public."user"'::regclass AND contype = 'p';
  IF existing_primary_key IS NOT NULL THEN
    RAISE NOTICE 'public."user" already has a primary key (%), nothing to do', existing_primary_key;
    RETURN;
  END IF;

  -- Counted here as well, so the error says why instead of the bare unique violation of ADD CONSTRAINT
  SELECT COUNT(*) INTO shared_or_missing_ids
  FROM (SELECT id FROM public."user" GROUP BY id HAVING COUNT(*) > 1 OR id IS NULL) AS problem_ids;
  IF shared_or_missing_ids > 0 THEN
    RAISE EXCEPTION '% id value(s) of public."user" are shared by several rows or missing: fix them first', shared_or_missing_ids;
  END IF;

  ALTER TABLE public."user" ADD CONSTRAINT user_pkey PRIMARY KEY (id);
END
$$;

COMMIT;

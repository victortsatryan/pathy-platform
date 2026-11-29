# DAT-06: read-only migration gate

This gate is a precondition for a controlled release, not a migration runner or
history repair. It never executes migration files, modifies production, or
creates a second journal. The authoritative journal being inspected is
`supabase_migrations.schema_migrations` and the repository source is
`supabase/migrations`. The target is one exact 14-digit next version. A missing
historical version, gap before the target, unknown journal version, already
applied target, malformed input, missing basic schema object, disabled RLS, no
visible policies, or inability to read the journal blocks the gate. The nine
known historical versions are identity checks only; their SQL is not executed
or audited again. The small explicit object/RLS list is a baseline, not proof
that all constraints, policy semantics or historical data are correct.

An authorized operator may run the gate **only** against a DB target and
read-only connection mechanism supported by the environment, after confirming
its identity. Supply `PGHOST`, `PGDATABASE`, `PGUSER`, optionally `PGPORT`,
`PGPASSWORD`, `PGSSLROOTCERT`, and for TCP `PGSSLMODE=verify-full` through a
supported private channel; never paste secrets into chat or logs. The query is
wrapped in a PostgreSQL `READ ONLY` transaction; no database URL or password is
passed on the command line. For example, with the environment already set:

```sh
python3 scripts/dat06_migration_gate.py --target 20261118131500
```

The workflow `.github/workflows/dat-06-migration-history-repair.yml` now runs
this check only and contains no history repair or application step. Its secret
names are placeholders: none were created or configured by this PR. It is
manual, consumes Actions minutes if invoked, and must not be run without the
separately required cost authorization. A failed or unavailable gate means stop.

## Current managed Lovable limitation

The recorded environment has no owner-accessible direct PostgreSQL credentials,
and no documented supported self-service operation to mark the nine historical
versions as applied without running their SQL. SQL Editor writes do not create
migration-file/journal entries. The prior repair workflow relied on credentials
that are unavailable in this model; it must not be used as an alternative path.
This PR cannot establish a supported single apply-and-register mechanism in the
current managed environment and does not implement one by assuming database
ownership or altering the journal. It cannot make Lovable's independent UI or
SQL Editor technically obey a repository workflow. Until a supported mechanism
with access to the same target and journal is demonstrably available, DAT-06
reconciliation and the migration release remain blocked. Do not infer that the
nine versions are safe to mark applied merely because a few basic objects exist.

A green check is point-in-time evidence only. A release needs a controlled
maintenance boundary and a supported applier that checks the same target, commit
and journal immediately before applying, records the version atomically with its
SQL, and refuses stale state. The check cannot guarantee this or enforce a lock
on unrelated UI actions; the owner must not treat green CI as permission or as a
solution to the time-of-check/time-of-use race. No production operation is
authorized by this document.

## Isolated verification

`tests/dat06-local-postgres.py` requires a disposable `pathy_test_` database on a
`/tmp` Unix socket, creates only synthetic local fixture schema and synthetic
journal entries, and never runs historical migration SQL. It exercises repeat
read-only checks, partial history, missing objects, RLS drift, duplicate target,
unknown versions and recovery after the simulated failure. It does not prove
Lovable deployment, live privileges or the nine historical schema effects.

"""Applies supabase/seed.sql (built from data/seed.json) to the live database.

The file upserts universes, characters, versions, abilities and evidence scores, so running it
again is safe. Used by the "Apply roster" GitHub workflow after the roster file changes.
"""
import argparse
import pathlib
import sys

import psycopg


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--db', required=True)
    ap.add_argument('--file', default=str(pathlib.Path(__file__).resolve().parent.parent / 'supabase' / 'seed.sql'))
    args = ap.parse_args()
    sql = pathlib.Path(args.file).read_text()
    with psycopg.connect(args.db, autocommit=True) as conn:
        conn.execute(sql)
        n = conn.execute('select count(*) filter (where is_combatant), count(*) from characters').fetchone()
    print(f'applied {args.file}: {n[0]} fighters, {n[1]} characters')
    return 0


if __name__ == '__main__':
    sys.exit(main())

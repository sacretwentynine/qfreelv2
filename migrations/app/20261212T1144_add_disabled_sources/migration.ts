#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/9d6191cc986ed5920a3c40afefbf61d1e7ae6a7d3703f43d5d99da795801ff1e/contract';
import endContract from '../../snapshots/9d6191cc986ed5920a3c40afefbf61d1e7ae6a7d3703f43d5d99da795801ff1e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/ace9c1c90ec2bf556ba00b56e575d867c945e8947dfbad8a8965b9ec96cf5b34/contract';
import startContract from '../../snapshots/ace9c1c90ec2bf556ba00b56e575d867c945e8947dfbad8a8965b9ec96cf5b34/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('disabledSources', 'text[]', {
          notNull: true,
          default: lit([]),
          codecRef: { codecId: 'pg/text@1', many: true },
        }),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'User',
        constraint: 'User_disabledSources_elem_not_null_ff53f210',
        expression: sql`array_position("disabledSources", NULL) IS NULL`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);

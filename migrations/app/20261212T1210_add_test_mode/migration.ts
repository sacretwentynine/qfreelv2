#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/75ced4a6ed455049421e68cd4ca097d3c576bda6fd7ade618f0326bd89205e5b/contract';
import endContract from '../../snapshots/75ced4a6ed455049421e68cd4ca097d3c576bda6fd7ade618f0326bd89205e5b/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/9d6191cc986ed5920a3c40afefbf61d1e7ae6a7d3703f43d5d99da795801ff1e/contract';
import startContract from '../../snapshots/9d6191cc986ed5920a3c40afefbf61d1e7ae6a7d3703f43d5d99da795801ff1e/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('testMode', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);

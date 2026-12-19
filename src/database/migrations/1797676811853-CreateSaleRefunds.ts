
import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

export class CreateSaleRefunds1797676811853
  implements MigrationInterface
{
  name = 'CreateSaleRefunds1797676811853';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'sale_refunds',
        columns: [
          {
            name: 'id',
            type: 'bigint',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'sale_id',
            type: 'bigint',
            isNullable: false,
          },
          {
            name: 'amount',
            type: 'numeric',
            precision: 14,
            scale: 2,
            isNullable: false,
          },
          {
            name: 'payment_method',
            type: 'enum',
            enum: ['cash', 'bank_transfer', 'card', 'other'],
            enumName: 'sale_payment_method_enum',
            isNullable: false,
          },
          {
            name: 'refund_date',
            type: 'timestamptz',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
          {
            name: 'notes',
            type: 'varchar',
            length: '1000',
            isNullable: true,
          },
          {
            name: 'created_by_id',
            type: 'bigint',
            isNullable: false,
          },
          {
            name: 'created_at',
            type: 'timestamptz',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
          {
            name: 'updated_at',
            type: 'timestamptz',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'sale_refunds',
      new TableIndex({
        name: 'IDX_sale_refunds_sale_id',
        columnNames: ['sale_id'],
      }),
    );

    await queryRunner.createIndex(
      'sale_refunds',
      new TableIndex({
        name: 'IDX_sale_refunds_refund_date',
        columnNames: ['refund_date'],
      }),
    );

    await queryRunner.createForeignKey(
      'sale_refunds',
      new TableForeignKey({
        name: 'FK_sale_refunds_sale',
        columnNames: ['sale_id'],
        referencedTableName: 'sales',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'sale_refunds',
      new TableForeignKey({
        name: 'FK_sale_refunds_created_by',
        columnNames: ['created_by_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey(
      'sale_refunds',
      'FK_sale_refunds_created_by',
    );

    await queryRunner.dropForeignKey(
      'sale_refunds',
      'FK_sale_refunds_sale',
    );

    await queryRunner.dropIndex(
      'sale_refunds',
      'IDX_sale_refunds_refund_date',
    );

    await queryRunner.dropIndex(
      'sale_refunds',
      'IDX_sale_refunds_sale_id',
    );

    await queryRunner.dropTable('sale_refunds');
  }
}

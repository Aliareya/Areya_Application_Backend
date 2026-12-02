import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPurchaseInventoryUniqueIndexes1796150490921
  implements MigrationInterface
{
  name = 'AddPurchaseInventoryUniqueIndexes1796150490921';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_inventory_purchase_with_variant"
      ON "inventory_transactions" (
        "shop_id",
        "warehouse_id",
        "reference_type",
        "reference_id",
        "product_id",
        "variant_id"
      )
      WHERE
        "reference_type" = 'purchase'
        AND "transaction_type" = 'in'
        AND "reference_id" IS NOT NULL
        AND "variant_id" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_inventory_purchase_without_variant"
      ON "inventory_transactions" (
        "shop_id",
        "warehouse_id",
        "reference_type",
        "reference_id",
        "product_id"
      )
      WHERE
        "reference_type" = 'purchase'
        AND "transaction_type" = 'in'
        AND "reference_id" IS NOT NULL
        AND "variant_id" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX "public"."UQ_inventory_purchase_without_variant"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."UQ_inventory_purchase_with_variant"
    `);
  }
}
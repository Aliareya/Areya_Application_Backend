
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInventory1796131023694
  implements MigrationInterface
{
  name = 'CreateInventory1796131023694';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Inventory table
    await queryRunner.query(`
      CREATE TABLE "inventories" (
        "id" BIGSERIAL NOT NULL,
        "shop_id" bigint NOT NULL,
        "warehouse_id" bigint NOT NULL,
        "product_id" bigint NOT NULL,
        "variant_id" bigint,
        "unit_id" bigint NOT NULL,
        "quantity" numeric(14,3) NOT NULL DEFAULT '0',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_inventory_quantity_non_negative"
          CHECK ("quantity" >= 0),
        CONSTRAINT "PK_inventories" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_inventory_variant_stock"
      ON "inventories" ("shop_id", "warehouse_id", "product_id", "variant_id")
      WHERE "variant_id" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_inventory_fabric_stock"
      ON "inventories" ("shop_id", "warehouse_id", "product_id")
      WHERE "variant_id" IS NULL
    `);

    // Inventory transaction enums
    await queryRunner.query(`
      CREATE TYPE "public"."inventory_transaction_type_enum"
      AS ENUM ('in', 'out')
    `);

    await queryRunner.query(`
      CREATE TYPE "public"."inventory_reference_type_enum"
      AS ENUM ('purchase', 'production', 'sale', 'adjustment')
    `);

    // Inventory transactions table
    await queryRunner.query(`
      CREATE TABLE "inventory_transactions" (
        "id" BIGSERIAL NOT NULL,
        "shop_id" bigint NOT NULL,
        "warehouse_id" bigint NOT NULL,
        "product_id" bigint NOT NULL,
        "variant_id" bigint,
        "unit_id" bigint NOT NULL,
        "transaction_type" "public"."inventory_transaction_type_enum" NOT NULL,
        "quantity" numeric(14,3) NOT NULL,
        "reference_type" "public"."inventory_reference_type_enum",
        "reference_id" bigint,
        "notes" text,
        "created_by" bigint,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_inventory_transaction_quantity_positive"
          CHECK ("quantity" > 0),
        CONSTRAINT "PK_inventory_transactions" PRIMARY KEY ("id")
      )
    `);

    // Indexes
    await queryRunner.query(`
      CREATE INDEX "IDX_inventory_transactions_created_at"
      ON "inventory_transactions" ("created_at")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_inventory_transactions_reference"
      ON "inventory_transactions" ("reference_type", "reference_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_inventory_transactions_product"
      ON "inventory_transactions" ("product_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_inventory_transactions_warehouse"
      ON "inventory_transactions" ("warehouse_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_inventory_transactions_shop"
      ON "inventory_transactions" ("shop_id")
    `);

    // Inventory foreign keys
    await queryRunner.query(`
      ALTER TABLE "inventories"
      ADD CONSTRAINT "FK_inventory_shop"
      FOREIGN KEY ("shop_id") REFERENCES "shops"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "inventories"
      ADD CONSTRAINT "FK_inventory_warehouse"
      FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "inventories"
      ADD CONSTRAINT "FK_inventory_product"
      FOREIGN KEY ("product_id") REFERENCES "products"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "inventories"
      ADD CONSTRAINT "FK_inventory_product_variant"
      FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "inventories"
      ADD CONSTRAINT "FK_inventory_unit"
      FOREIGN KEY ("unit_id") REFERENCES "units"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    // Inventory transaction foreign keys
    await queryRunner.query(`
      ALTER TABLE "inventory_transactions"
      ADD CONSTRAINT "FK_inventory_transactions_shop"
      FOREIGN KEY ("shop_id") REFERENCES "shops"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "inventory_transactions"
      ADD CONSTRAINT "FK_inventory_transactions_warehouse"
      FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "inventory_transactions"
      ADD CONSTRAINT "FK_inventory_transactions_product"
      FOREIGN KEY ("product_id") REFERENCES "products"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "inventory_transactions"
      ADD CONSTRAINT "FK_inventory_transactions_variant"
      FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "inventory_transactions"
      ADD CONSTRAINT "FK_inventory_transactions_unit"
      FOREIGN KEY ("unit_id") REFERENCES "units"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Inventory transaction foreign keys
    await queryRunner.query(`
      ALTER TABLE "inventory_transactions"
      DROP CONSTRAINT "FK_inventory_transactions_unit"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventory_transactions"
      DROP CONSTRAINT "FK_inventory_transactions_variant"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventory_transactions"
      DROP CONSTRAINT "FK_inventory_transactions_product"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventory_transactions"
      DROP CONSTRAINT "FK_inventory_transactions_warehouse"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventory_transactions"
      DROP CONSTRAINT "FK_inventory_transactions_shop"
    `);

    // Inventory foreign keys
    await queryRunner.query(`
      ALTER TABLE "inventories"
      DROP CONSTRAINT "FK_inventory_unit"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventories"
      DROP CONSTRAINT "FK_inventory_product_variant"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventories"
      DROP CONSTRAINT "FK_inventory_product"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventories"
      DROP CONSTRAINT "FK_inventory_warehouse"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventories"
      DROP CONSTRAINT "FK_inventory_shop"
    `);

    // Drop transaction indexes and table
    await queryRunner.query(`
      DROP INDEX "public"."IDX_inventory_transactions_shop"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."IDX_inventory_transactions_warehouse"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."IDX_inventory_transactions_product"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."IDX_inventory_transactions_reference"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."IDX_inventory_transactions_created_at"
    `);

    await queryRunner.query(`
      DROP TABLE "inventory_transactions"
    `);

    await queryRunner.query(`
      DROP TYPE "public"."inventory_reference_type_enum"
    `);

    await queryRunner.query(`
      DROP TYPE "public"."inventory_transaction_type_enum"
    `);

    // Drop inventory indexes and table
    await queryRunner.query(`
      DROP INDEX "public"."UQ_inventory_fabric_stock"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."UQ_inventory_variant_stock"
    `);

    await queryRunner.query(`
      DROP TABLE "inventories"
    `);
  }
}

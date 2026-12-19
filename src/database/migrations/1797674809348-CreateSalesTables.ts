
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSalesTables1797674809348
  implements MigrationInterface
{
  name = 'CreateSalesTables1797674809348';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Sales status enum
    await queryRunner.query(`
      CREATE TYPE "public"."sales_status_enum"
      AS ENUM('completed', 'cancelled')
    `);

    // 2. Payment method enum
    await queryRunner.query(`
      CREATE TYPE "public"."sale_payment_method_enum"
      AS ENUM('cash', 'bank_transfer', 'card', 'other')
    `);

    // 3. Sales table
    await queryRunner.query(`
      CREATE TABLE "sales" (
        "id" BIGSERIAL NOT NULL,
        "shop_id" bigint NOT NULL,
        "customer_id" bigint,
        "invoice_number" character varying(50) NOT NULL,
        "sale_date" date NOT NULL,
        "total_amount" numeric(14,2) NOT NULL DEFAULT '0',
        "paid_amount" numeric(14,2) NOT NULL DEFAULT '0',
        "due_amount" numeric(14,2) NOT NULL DEFAULT '0',
        "status" "public"."sales_status_enum"
          NOT NULL DEFAULT 'completed',
        "notes" text,
        "created_by" bigint NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_4f0bc990ae81dba46da680895ea"
          PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sales_sale_date"
      ON "sales" ("sale_date")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sales_customer"
      ON "sales" ("customer_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sales_shop"
      ON "sales" ("shop_id")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_sales_shop_invoice_number"
      ON "sales" ("shop_id", "invoice_number")
    `);

    // 4. Sale items table
    await queryRunner.query(`
      CREATE TABLE "sale_items" (
        "id" BIGSERIAL NOT NULL,
        "sale_id" bigint NOT NULL,
        "product_id" bigint NOT NULL,
        "variant_id" bigint,
        "unit_id" bigint NOT NULL,
        "quantity" numeric(14,3) NOT NULL,
        "unit_price" numeric(14,2) NOT NULL,
        "line_total" numeric(14,2) NOT NULL,
        CONSTRAINT "PK_5a7dc5b4562a9e590528b3e08ab"
          PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sale_items_product"
      ON "sale_items" ("product_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sale_items_sale"
      ON "sale_items" ("sale_id")
    `);

    // 5. Sale payments table
    await queryRunner.query(`
      CREATE TABLE "sale_payments" (
        "id" BIGSERIAL NOT NULL,
        "sale_id" bigint NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "payment_method" "public"."sale_payment_method_enum" NOT NULL,
        "payment_date" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "notes" text,
        "created_by" bigint NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_1117d02608a00d131b95f60a58e"
          PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sale_payments_payment_date"
      ON "sale_payments" ("payment_date")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sale_payments_sale"
      ON "sale_payments" ("sale_id")
    `);

    // 6. Foreign keys - Sales
    await queryRunner.query(`
      ALTER TABLE "sales"
      ADD CONSTRAINT "FK_4cc004d8ae1797e47e62635f7ac"
      FOREIGN KEY ("shop_id")
      REFERENCES "shops"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "sales"
      ADD CONSTRAINT "FK_c51005b2b06cec7aa17462c54f5"
      FOREIGN KEY ("customer_id")
      REFERENCES "customers"("id")
      ON DELETE SET NULL
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "sales"
      ADD CONSTRAINT "FK_83a12e5e2723eafe9a47c441457"
      FOREIGN KEY ("created_by")
      REFERENCES "users"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    // 7. Foreign keys - Sale items
    await queryRunner.query(`
      ALTER TABLE "sale_items"
      ADD CONSTRAINT "FK_c210a330b80232c29c2ad68462a"
      FOREIGN KEY ("sale_id")
      REFERENCES "sales"("id")
      ON DELETE CASCADE
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "sale_items"
      ADD CONSTRAINT "FK_4ecae62db3f9e9cc9a368d57adb"
      FOREIGN KEY ("product_id")
      REFERENCES "products"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "sale_items"
      ADD CONSTRAINT "FK_8a27886f7a349f48572087f91da"
      FOREIGN KEY ("variant_id")
      REFERENCES "product_variants"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "sale_items"
      ADD CONSTRAINT "FK_9550d99eae21ff2a033ecd17853"
      FOREIGN KEY ("unit_id")
      REFERENCES "units"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    // 8. Foreign keys - Sale payments
    await queryRunner.query(`
      ALTER TABLE "sale_payments"
      ADD CONSTRAINT "FK_0e4445597642c2456ebdd7e23b1"
      FOREIGN KEY ("sale_id")
      REFERENCES "sales"("id")
      ON DELETE CASCADE
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "sale_payments"
      ADD CONSTRAINT "FK_11a5c41ecfa9a1dcb45158bc9a9"
      FOREIGN KEY ("created_by")
      REFERENCES "users"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove foreign keys
    await queryRunner.query(`
      ALTER TABLE "sale_payments"
      DROP CONSTRAINT "FK_11a5c41ecfa9a1dcb45158bc9a9"
    `);

    await queryRunner.query(`
      ALTER TABLE "sale_payments"
      DROP CONSTRAINT "FK_0e4445597642c2456ebdd7e23b1"
    `);

    await queryRunner.query(`
      ALTER TABLE "sale_items"
      DROP CONSTRAINT "FK_9550d99eae21ff2a033ecd17853"
    `);

    await queryRunner.query(`
      ALTER TABLE "sale_items"
      DROP CONSTRAINT "FK_8a27886f7a349f48572087f91da"
    `);

    await queryRunner.query(`
      ALTER TABLE "sale_items"
      DROP CONSTRAINT "FK_4ecae62db3f9e9cc9a368d57adb"
    `);

    await queryRunner.query(`
      ALTER TABLE "sale_items"
      DROP CONSTRAINT "FK_c210a330b80232c29c2ad68462a"
    `);

    await queryRunner.query(`
      ALTER TABLE "sales"
      DROP CONSTRAINT "FK_83a12e5e2723eafe9a47c441457"
    `);

    await queryRunner.query(`
      ALTER TABLE "sales"
      DROP CONSTRAINT "FK_c51005b2b06cec7aa17462c54f5"
    `);

    await queryRunner.query(`
      ALTER TABLE "sales"
      DROP CONSTRAINT "FK_4cc004d8ae1797e47e62635f7ac"
    `);

    // Drop indexes
    await queryRunner.query(`DROP INDEX "public"."IDX_sale_payments_sale"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sale_payments_payment_date"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sale_items_sale"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sale_items_product"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_sales_shop_invoice_number"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sales_shop"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sales_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sales_sale_date"`);

    // Drop tables
    await queryRunner.query(`DROP TABLE "sale_payments"`);
    await queryRunner.query(`DROP TABLE "sale_items"`);
    await queryRunner.query(`DROP TABLE "sales"`);

    // Drop enums
    await queryRunner.query(`DROP TYPE "public"."sale_payment_method_enum"`);
    await queryRunner.query(`DROP TYPE "public"."sales_status_enum"`);
  }
}

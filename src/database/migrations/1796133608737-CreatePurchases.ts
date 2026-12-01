
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePurchases1796133608737
  implements MigrationInterface
{
  name = 'CreatePurchases1796133608737';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."purchases_status_enum"
      AS ENUM ('draft', 'completed', 'cancelled')
    `);

    await queryRunner.query(`
      CREATE TYPE "public"."purchase_payments_payment_method_enum"
      AS ENUM ('cash', 'bank_transfer', 'mobile_money', 'other')
    `);

    await queryRunner.query(`
      CREATE TABLE "purchases" (
        "id" BIGSERIAL NOT NULL,
        "shop_id" bigint NOT NULL,
        "warehouse_id" bigint NOT NULL,
        "supplier_id" bigint NOT NULL,
        "purchase_number" varchar(50) NOT NULL,
        "supplier_invoice_number" varchar(100),
        "purchase_date" date NOT NULL,
        "status" "public"."purchases_status_enum"
          NOT NULL DEFAULT 'draft',
        "total_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "notes" text,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),

        CONSTRAINT "PK_purchases"
          PRIMARY KEY ("id"),

        CONSTRAINT "uq_purchases_shop_purchase_number"
          UNIQUE ("shop_id", "purchase_number"),

        CONSTRAINT "FK_purchases_shop"
          FOREIGN KEY ("shop_id")
          REFERENCES "shops"("id")
          ON DELETE RESTRICT,

        CONSTRAINT "FK_purchases_warehouse"
          FOREIGN KEY ("warehouse_id")
          REFERENCES "warehouses"("id")
          ON DELETE RESTRICT,

        CONSTRAINT "FK_purchases_supplier"
          FOREIGN KEY ("supplier_id")
          REFERENCES "suppliers"("id")
          ON DELETE RESTRICT
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "purchase_items" (
        "id" BIGSERIAL NOT NULL,
        "purchase_id" bigint NOT NULL,
        "product_id" bigint NOT NULL,
        "unit_id" bigint NOT NULL,
        "variant_id" bigint,
        "quantity" numeric(14,3) NOT NULL,
        "unit_price" numeric(14,2) NOT NULL,
        "total_price" numeric(14,2) NOT NULL,
        "notes" text,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),

        CONSTRAINT "PK_purchase_items"
          PRIMARY KEY ("id"),

        CONSTRAINT "FK_purchase_items_purchase"
          FOREIGN KEY ("purchase_id")
          REFERENCES "purchases"("id")
          ON DELETE RESTRICT,

        CONSTRAINT "FK_purchase_items_product"
          FOREIGN KEY ("product_id")
          REFERENCES "products"("id")
          ON DELETE RESTRICT,

        CONSTRAINT "FK_purchase_items_unit"
          FOREIGN KEY ("unit_id")
          REFERENCES "units"("id")
          ON DELETE RESTRICT,

        CONSTRAINT "FK_purchase_items_variant"
          FOREIGN KEY ("variant_id")
          REFERENCES "product_variants"("id")
          ON DELETE RESTRICT
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "purchase_payments" (
        "id" BIGSERIAL NOT NULL,
        "purchase_id" bigint NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "payment_method"
          "public"."purchase_payments_payment_method_enum"
          NOT NULL DEFAULT 'cash',
        "payment_date" TIMESTAMPTZ NOT NULL,
        "reference_number" varchar(100),
        "notes" text,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),

        CONSTRAINT "PK_purchase_payments"
          PRIMARY KEY ("id"),

        CONSTRAINT "FK_purchase_payments_purchase"
          FOREIGN KEY ("purchase_id")
          REFERENCES "purchases"("id")
          ON DELETE RESTRICT
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_purchase_items_purchase_id"
      ON "purchase_items" ("purchase_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_purchase_payments_purchase_id"
      ON "purchase_payments" ("purchase_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX "public"."IDX_purchase_payments_purchase_id"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."IDX_purchase_items_purchase_id"
    `);

    await queryRunner.query(`DROP TABLE "purchase_payments"`);
    await queryRunner.query(`DROP TABLE "purchase_items"`);
    await queryRunner.query(`DROP TABLE "purchases"`);

    await queryRunner.query(`
      DROP TYPE "public"."purchase_payments_payment_method_enum"
    `);

    await queryRunner.query(`
      DROP TYPE "public"."purchases_status_enum"
    `);
  }
}


import { MigrationInterface, QueryRunner } from 'typeorm';

export class Productions1796198137276 implements MigrationInterface {
  name = 'Productions1796198137276';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "production_deliveries" (
        "id" BIGSERIAL NOT NULL,
        "shop_id" bigint NOT NULL,
        "delivery_number" varchar(50) NOT NULL,
        "delivery_date" date NOT NULL,
        "notes" text,
        "created_by" bigint NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_production_delivery_shop_number"
          UNIQUE ("shop_id", "delivery_number"),
        CONSTRAINT "PK_production_deliveries"
          PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_production_delivery_shop_date"
      ON "production_deliveries" ("shop_id", "delivery_date")
    `);

    await queryRunner.query(`
      CREATE TABLE "production_delivery_items" (
        "id" BIGSERIAL NOT NULL,
        "delivery_id" bigint NOT NULL,
        "product_id" bigint NOT NULL,
        "variant_id" bigint NOT NULL,
        "quantity" numeric(14,3) NOT NULL,
        "notes" text,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_production_delivery_item_variant"
          UNIQUE ("delivery_id", "variant_id"),
        CONSTRAINT "CHK_production_delivery_item_quantity_positive"
          CHECK ("quantity" > 0),
        CONSTRAINT "PK_production_delivery_items"
          PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_production_delivery_item_product"
      ON "production_delivery_items" ("product_id")
    `);

    await queryRunner.query(`
      CREATE TABLE "production_delivery_materials" (
        "id" BIGSERIAL NOT NULL,
        "delivery_id" bigint NOT NULL,
        "product_id" bigint NOT NULL,
        "variant_id" bigint,
        "unit_id" bigint NOT NULL,
        "quantity" numeric(14,3) NOT NULL,
        "notes" text,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_production_delivery_material_quantity_positive"
          CHECK ("quantity" > 0),
        CONSTRAINT "PK_production_delivery_materials"
          PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_production_delivery_material_product"
      ON "production_delivery_materials" ("product_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_production_delivery_material_delivery"
      ON "production_delivery_materials" ("delivery_id")
    `);

    await queryRunner.query(`
      ALTER TABLE "production_deliveries"
      ADD CONSTRAINT "FK_production_delivery_shop"
      FOREIGN KEY ("shop_id")
      REFERENCES "shops"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_items"
      ADD CONSTRAINT "FK_production_delivery_item_delivery"
      FOREIGN KEY ("delivery_id")
      REFERENCES "production_deliveries"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_items"
      ADD CONSTRAINT "FK_production_delivery_item_product"
      FOREIGN KEY ("product_id")
      REFERENCES "products"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_items"
      ADD CONSTRAINT "FK_production_delivery_item_variant"
      FOREIGN KEY ("variant_id")
      REFERENCES "product_variants"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      ADD CONSTRAINT "FK_production_delivery_material_delivery"
      FOREIGN KEY ("delivery_id")
      REFERENCES "production_deliveries"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      ADD CONSTRAINT "FK_production_delivery_material_product"
      FOREIGN KEY ("product_id")
      REFERENCES "products"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      ADD CONSTRAINT "FK_production_delivery_material_variant"
      FOREIGN KEY ("variant_id")
      REFERENCES "product_variants"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      ADD CONSTRAINT "FK_production_delivery_material_unit"
      FOREIGN KEY ("unit_id")
      REFERENCES "units"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      DROP CONSTRAINT "FK_production_delivery_material_unit"
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      DROP CONSTRAINT "FK_production_delivery_material_variant"
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      DROP CONSTRAINT "FK_production_delivery_material_product"
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      DROP CONSTRAINT "FK_production_delivery_material_delivery"
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_items"
      DROP CONSTRAINT "FK_production_delivery_item_variant"
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_items"
      DROP CONSTRAINT "FK_production_delivery_item_product"
    `);

    await queryRunner.query(`
      ALTER TABLE "production_delivery_items"
      DROP CONSTRAINT "FK_production_delivery_item_delivery"
    `);

    await queryRunner.query(`
      ALTER TABLE "production_deliveries"
      DROP CONSTRAINT "FK_production_delivery_shop"
    `);

    await queryRunner.query(`
      DROP INDEX "IDX_production_delivery_material_delivery"
    `);

    await queryRunner.query(`
      DROP INDEX "IDX_production_delivery_material_product"
    `);

    await queryRunner.query(`
      DROP TABLE "production_delivery_materials"
    `);

    await queryRunner.query(`
      DROP INDEX "IDX_production_delivery_item_product"
    `);

    await queryRunner.query(`
      DROP TABLE "production_delivery_items"
    `);

    await queryRunner.query(`
      DROP INDEX "IDX_production_delivery_shop_date"
    `);

    await queryRunner.query(`
      DROP TABLE "production_deliveries"
    `);
  }
}

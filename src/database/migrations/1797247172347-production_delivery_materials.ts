
import { MigrationInterface, QueryRunner } from 'typeorm';

export class UpdateProductionDeliveryMaterialRelation1797247172348
  implements MigrationInterface
{
  name = 'UpdateProductionDeliveryMaterialRelation1797247172348';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // بررسی امکان انتقال مواد مصرفی به ردیف لباس
    // هر تحویل دارای مواد باید دقیقاً یک ردیف لباس داشته باشد.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM "production_delivery_materials" m
          LEFT JOIN (
            SELECT
              "delivery_id",
              COUNT(*) AS item_count
            FROM "production_delivery_items"
            GROUP BY "delivery_id"
          ) i ON i."delivery_id" = m."delivery_id"
          WHERE COALESCE(i.item_count, 0) <> 1
        ) THEN
          RAISE EXCEPTION
            'انتقال مواد مصرفی ناممکن است: بعضی تحویل‌ها دقیقاً یک ردیف لباس ندارند.';
        END IF;
      END
      $$;
    `);

    // حذف ارتباط قبلی با جدول تحویل
    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      DROP CONSTRAINT "FK_production_delivery_material_delivery"
    `);

    // انتقال شناسه تحویل به شناسه ردیف لباس
    await queryRunner.query(`
      UPDATE "production_delivery_materials" m
      SET "delivery_id" = i."id"
      FROM "production_delivery_items" i
      WHERE i."delivery_id" = m."delivery_id"
    `);

    // تغییر نام ستون
    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      RENAME COLUMN "delivery_id" TO "delivery_item_id"
    `);

    // تغییر نام Index
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_production_delivery_material_delivery"
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_production_delivery_material_item"
      ON "production_delivery_materials" ("delivery_item_id")
    `);

    // ایجاد ارتباط جدید با ردیف لباس
    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      ADD CONSTRAINT "FK_production_delivery_material_item"
      FOREIGN KEY ("delivery_item_id")
      REFERENCES "production_delivery_items"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // حذف ارتباط جدید
    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      DROP CONSTRAINT "FK_production_delivery_material_item"
    `);

    // بازگرداندن شناسه ردیف لباس به شناسه تحویل
    await queryRunner.query(`
      UPDATE "production_delivery_materials" m
      SET "delivery_item_id" = i."delivery_id"
      FROM "production_delivery_items" i
      WHERE i."id" = m."delivery_item_id"
    `);

    // تغییر نام ستون به نام قبلی
    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      RENAME COLUMN "delivery_item_id" TO "delivery_id"
    `);

    // حذف Index جدید
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_production_delivery_material_item"
    `);

    // ایجاد Index قبلی
    await queryRunner.query(`
      CREATE INDEX "IDX_production_delivery_material_delivery"
      ON "production_delivery_materials" ("delivery_id")
    `);

    // بازگرداندن ارتباط قبلی با تحویل
    await queryRunner.query(`
      ALTER TABLE "production_delivery_materials"
      ADD CONSTRAINT "FK_production_delivery_material_delivery"
      FOREIGN KEY ("delivery_id")
      REFERENCES "production_deliveries"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);
  }
}

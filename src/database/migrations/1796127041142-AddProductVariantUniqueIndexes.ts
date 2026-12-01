
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProductVariantUniqueIndexes1796127041142
  implements MigrationInterface
{
  name = 'AddProductVariantUniqueIndexes1796127041142';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // حذف محدودیت‌های یکتایی قبلی Variantها
    await queryRunner.query(`
      DROP INDEX IF EXISTS "public"."UQ_pv_product_no_options"
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "public"."UQ_pv_product_size"
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "public"."UQ_pv_product_color"
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "public"."UQ_pv_product_color_size"
    `);

    // جلوگیری از ثبت Variant تکراری پارچه
    // ترکیب: محصول + نوع پارچه + رنگ + عرض
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_pv_fabric_combination"
      ON "product_variants" (
        "product_id",
        LOWER(BTRIM("fabric_type")),
        COALESCE("color_id", 0),
        COALESCE("width_cm", -1)
      )
      WHERE "fabric_type" IS NOT NULL
        AND "size_id" IS NULL
    `);

    // جلوگیری از ثبت ترکیب رنگ و سایز تکراری لباس آماده
    // ترکیب: محصول + رنگ + سایز
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_pv_clothing_combination"
      ON "product_variants" (
        "product_id",
        "color_id",
        "size_id"
      )
      WHERE "fabric_type" IS NULL
        AND "color_id" IS NOT NULL
        AND "size_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // حذف محدودیت‌های جدید
    await queryRunner.query(`
      DROP INDEX IF EXISTS "public"."UQ_pv_clothing_combination"
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "public"."UQ_pv_fabric_combination"
    `);

    // بازگرداندن محدودیت‌های قبلی
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_pv_product_color_size"
      ON "product_variants" (
        "color_id",
        "product_id",
        "size_id"
      )
      WHERE "color_id" IS NOT NULL
        AND "size_id" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_pv_product_color"
      ON "product_variants" (
        "color_id",
        "product_id"
      )
      WHERE "color_id" IS NOT NULL
        AND "size_id" IS NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_pv_product_size"
      ON "product_variants" (
        "product_id",
        "size_id"
      )
      WHERE "color_id" IS NULL
        AND "size_id" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_pv_product_no_options"
      ON "product_variants" ("product_id")
      WHERE "color_id" IS NULL
        AND "size_id" IS NULL
    `);
  }
}

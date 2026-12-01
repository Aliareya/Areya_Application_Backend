import { MigrationInterface, QueryRunner } from 'typeorm';

export class UpdateProductVariants1796047377662 implements MigrationInterface {
  name = 'UpdateProductVariants1796047377662';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // انتقال مشخصات پارچه به product_variants
    await queryRunner.query(`
      ALTER TABLE "product_variants"
      ADD COLUMN "fabric_type" VARCHAR(100) NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "product_variants"
      ADD COLUMN "width_cm" NUMERIC(10, 2) NULL
    `);

    // حذف مشخصات پارچه از products
    await queryRunner.query(`
      ALTER TABLE "products"
      DROP COLUMN "fabric_type"
    `);

    await queryRunner.query(`
      ALTER TABLE "products"
      DROP COLUMN "width_cm"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // بازگرداندن ستون‌ها به products
    await queryRunner.query(`
      ALTER TABLE "products"
      ADD COLUMN "fabric_type" VARCHAR(100) NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "products"
      ADD COLUMN "width_cm" NUMERIC(10, 2) NULL
    `);

    // حذف ستون‌ها از product_variants
    await queryRunner.query(`
      ALTER TABLE "product_variants"
      DROP COLUMN "fabric_type"
    `);

    await queryRunner.query(`
      ALTER TABLE "product_variants"
      DROP COLUMN "width_cm"
    `);
  }
}

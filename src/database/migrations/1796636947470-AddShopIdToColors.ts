
import {
  MigrationInterface,
  QueryRunner,
} from 'typeorm';

export class AddShopIdToColors1796636947470
  implements MigrationInterface
{
  name = 'AddShopIdToColors1796636947470';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add nullable shopId
    await queryRunner.query(`
      ALTER TABLE "colors"
      ADD "shopId" bigint
    `);

    // Remove old unique constraints
    await queryRunner.query(`
      ALTER TABLE "colors"
      DROP CONSTRAINT "UQ_colors_name"
    `);

    await queryRunner.query(`
      ALTER TABLE "colors"
      DROP CONSTRAINT "UQ_colors_code"
    `);

    // Unique code for shop-specific colors
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_colors_shop_code"
      ON "colors" ("shopId", "code")
      WHERE "shopId" IS NOT NULL
    `);

    // Unique code for global colors
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_colors_global_code"
      ON "colors" ("code")
      WHERE "shopId" IS NULL
    `);

    // Unique name for shop-specific colors
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_colors_shop_name"
      ON "colors" ("shopId", "name")
      WHERE "shopId" IS NOT NULL
    `);

    // Unique name for global colors
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_colors_global_name"
      ON "colors" ("name")
      WHERE "shopId" IS NULL
    `);

    // Foreign key to shops
    await queryRunner.query(`
      ALTER TABLE "colors"
      ADD CONSTRAINT "FK_3bbc9809aa8f9af1c20d52e7498"
      FOREIGN KEY ("shopId")
      REFERENCES "shops"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "colors"
      DROP CONSTRAINT "FK_3bbc9809aa8f9af1c20d52e7498"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."UQ_colors_global_name"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."UQ_colors_shop_name"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."UQ_colors_global_code"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."UQ_colors_shop_code"
    `);

    await queryRunner.query(`
      ALTER TABLE "colors"
      DROP COLUMN "shopId"
    `);

    // Restore previous unique constraints
    await queryRunner.query(`
      ALTER TABLE "colors"
      ADD CONSTRAINT "UQ_colors_name" UNIQUE ("name")
    `);

    await queryRunner.query(`
      ALTER TABLE "colors"
      ADD CONSTRAINT "UQ_colors_code" UNIQUE ("code")
    `);
  }
}

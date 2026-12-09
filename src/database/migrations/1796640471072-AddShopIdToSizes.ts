
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddShopIdToSizes1796640471072
  implements MigrationInterface
{
  name = 'AddShopIdToSizes1796640471072';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add nullable shopId
    await queryRunner.query(`
      ALTER TABLE "sizes"
      ADD "shopId" bigint
    `);

    // Remove old global unique constraint
    await queryRunner.query(`
      ALTER TABLE "sizes"
      DROP CONSTRAINT "UQ_sizes_name"
    `);

    // Unique name for shop-specific sizes
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_sizes_shop_name"
      ON "sizes" ("shopId", "name")
      WHERE "shopId" IS NOT NULL
    `);

    // Unique name for global sizes
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_sizes_global_name"
      ON "sizes" ("name")
      WHERE "shopId" IS NULL
    `);

    // Foreign key to shops
    await queryRunner.query(`
      ALTER TABLE "sizes"
      ADD CONSTRAINT "FK_7f97d4e3f0d3f1a50fa5b7d941a"
      FOREIGN KEY ("shopId")
      REFERENCES "shops"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove foreign key
    await queryRunner.query(`
      ALTER TABLE "sizes"
      DROP CONSTRAINT "FK_7f97d4e3f0d3f1a50fa5b7d941a"
    `);

    // Remove indexes
    await queryRunner.query(`
      DROP INDEX "public"."UQ_sizes_global_name"
    `);

    await queryRunner.query(`
      DROP INDEX "public"."UQ_sizes_shop_name"
    `);

    // Restore old unique constraint
    await queryRunner.query(`
      ALTER TABLE "sizes"
      ADD CONSTRAINT "UQ_sizes_name"
      UNIQUE ("name")
    `);

    // Remove shopId
    await queryRunner.query(`
      ALTER TABLE "sizes"
      DROP COLUMN "shopId"
    `);
  }
}


import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUnitConversionFactor1796130652651
  implements MigrationInterface
{
  name = 'AddUnitConversionFactor1796130652651';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "units"
      ADD COLUMN "conversion_factor"
      NUMERIC(18,8) NOT NULL DEFAULT 1
    `);

    await queryRunner.query(`
      ALTER TABLE "units"
      ADD CONSTRAINT "CHK_units_conversion_factor_positive"
      CHECK ("conversion_factor" > 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "units"
      DROP CONSTRAINT "CHK_units_conversion_factor_positive"
    `);

    await queryRunner.query(`
      ALTER TABLE "units"
      DROP COLUMN "conversion_factor"
    `);
  }
}

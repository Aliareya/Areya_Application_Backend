
import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductionDeliveryAddfeilds1797492183025
  implements MigrationInterface
{
  name = 'ProductionDeliveryAddfeilds1797492183025';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "production_deliveries"
      ADD "is_approved" boolean NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      ALTER TABLE "production_deliveries"
      ADD "approved_by" bigint
    `);

    await queryRunner.query(`
      ALTER TABLE "production_deliveries"
      ADD "approved_at" TIMESTAMP WITH TIME ZONE
    `);

    await queryRunner.query(`
      ALTER TABLE "production_deliveries"
      ADD CONSTRAINT "FK_production_deliveries_approved_by"
      FOREIGN KEY ("approved_by")
      REFERENCES "users"("id")
      ON DELETE NO ACTION
      ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "production_deliveries"
      DROP CONSTRAINT "FK_production_deliveries_approved_by"
    `);

    await queryRunner.query(`
      ALTER TABLE "production_deliveries"
      DROP COLUMN "approved_at"
    `);

    await queryRunner.query(`
      ALTER TABLE "production_deliveries"
      DROP COLUMN "approved_by"
    `);

    await queryRunner.query(`
      ALTER TABLE "production_deliveries"
      DROP COLUMN "is_approved"
    `);
  }
}

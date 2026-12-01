
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUnitsAndProductBaseUnit1796123653410
  implements MigrationInterface
{
  name = 'CreateUnitsAndProductBaseUnit1796123653410';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."units_category_enum"
      AS ENUM ('fabric', 'trim', 'measurement')
    `);

    await queryRunner.query(`
      CREATE TABLE "units" (
        "id" BIGSERIAL NOT NULL,
        "name" character varying(50) NOT NULL,
        "symbol" character varying(20) NOT NULL,
        "category" "public"."units_category_enum" NOT NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_units_category_symbol"
          UNIQUE ("category", "symbol"),
        CONSTRAINT "PK_units"
          PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "products"
      ADD "base_unit_id" bigint
    `);

    await queryRunner.query(`
      ALTER TABLE "products"
      ADD CONSTRAINT "FK_products_base_unit"
      FOREIGN KEY ("base_unit_id")
      REFERENCES "units"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "products"
      DROP CONSTRAINT "FK_products_base_unit"
    `);

    await queryRunner.query(`
      ALTER TABLE "products"
      DROP COLUMN "base_unit_id"
    `);

    await queryRunner.query(`
      DROP TABLE "units"
    `);

    await queryRunner.query(`
      DROP TYPE "public"."units_category_enum"
    `);
  }
}

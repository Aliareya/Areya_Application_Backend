
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCustomersTable1797672106712
  implements MigrationInterface
{
  name = 'CreateCustomersTable1797672106712';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "customers" (
        "id" BIGSERIAL NOT NULL,
        "shop_id" bigint NOT NULL,
        "name" character varying(150) NOT NULL,
        "phone" character varying(30) NOT NULL,
        "email" character varying(150),
        "address" text,
        "notes" text,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),

        CONSTRAINT "PK_customers"
          PRIMARY KEY ("id"),

        CONSTRAINT "UQ_customers_shop_phone"
          UNIQUE ("shop_id", "phone"),

        CONSTRAINT "FK_customers_shop"
          FOREIGN KEY ("shop_id")
          REFERENCES "shops"("id")
          ON DELETE RESTRICT
          ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_customers_shop"
      ON "customers" ("shop_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "customers"
    `);
  }
}

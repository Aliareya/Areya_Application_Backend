
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateWarehousesTable1796116351016
  implements MigrationInterface
{
  name = 'CreateWarehousesTable1796116351016';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."warehouses_warehouse_type_enum"
      AS ENUM ('fabric', 'trim', 'finished_clothing')
    `);

    await queryRunner.query(`
      CREATE TABLE "warehouses" (
        "id" BIGSERIAL NOT NULL,
        "shop_id" bigint NOT NULL,
        "warehouse_type" "public"."warehouses_warehouse_type_enum" NOT NULL,
        "name" character varying(150) NOT NULL,
        "code" character varying(50) NOT NULL,
        "address" text,
        "description" text,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),

        CONSTRAINT "UQ_warehouses_shop_code"
          UNIQUE ("shop_id", "code"),

        CONSTRAINT "UQ_warehouses_shop_name"
          UNIQUE ("shop_id", "name"),

        CONSTRAINT "PK_warehouses"
          PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "warehouses"
      ADD CONSTRAINT "FK_warehouses_shop"
      FOREIGN KEY ("shop_id")
      REFERENCES "shops"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "warehouses"
      DROP CONSTRAINT "FK_warehouses_shop"
    `);

    await queryRunner.query(`
      DROP TABLE "warehouses"
    `);

    await queryRunner.query(`
      DROP TYPE "public"."warehouses_warehouse_type_enum"
    `);
  }
}

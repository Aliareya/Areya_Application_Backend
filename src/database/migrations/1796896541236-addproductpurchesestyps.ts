
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPurchaseTypeToPurchases1796896541236
  implements MigrationInterface
{
  name = 'AddPurchaseTypeToPurchases1796896541236';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."purchases_purchase_type_enum"
      AS ENUM('fabric', 'trim')
    `);

    await queryRunner.query(`
      ALTER TABLE "purchases"
      ADD "purchase_type" "public"."purchases_purchase_type_enum" NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "purchases"
      DROP COLUMN "purchase_type"
    `);

    await queryRunner.query(`
      DROP TYPE "public"."purchases_purchase_type_enum"
    `);
  }
}


import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPurchaseChecks1796134048429
  implements MigrationInterface
{
  name = 'AddPurchaseChecks1796134048429';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "purchases"
      ADD CONSTRAINT "CHK_purchases_total_amount_non_negative"
      CHECK ("total_amount" >= 0)
    `);

    await queryRunner.query(`
      ALTER TABLE "purchase_payments"
      ADD CONSTRAINT "CHK_purchase_payments_amount_positive"
      CHECK ("amount" > 0)
    `);

    await queryRunner.query(`
      ALTER TABLE "purchase_items"
      ADD CONSTRAINT "CHK_purchase_items_total_price_non_negative"
      CHECK ("total_price" >= 0)
    `);

    await queryRunner.query(`
      ALTER TABLE "purchase_items"
      ADD CONSTRAINT "CHK_purchase_items_unit_price_non_negative"
      CHECK ("unit_price" >= 0)
    `);

    await queryRunner.query(`
      ALTER TABLE "purchase_items"
      ADD CONSTRAINT "CHK_purchase_items_quantity_positive"
      CHECK ("quantity" > 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "purchase_items"
      DROP CONSTRAINT "CHK_purchase_items_quantity_positive"
    `);

    await queryRunner.query(`
      ALTER TABLE "purchase_items"
      DROP CONSTRAINT "CHK_purchase_items_unit_price_non_negative"
    `);

    await queryRunner.query(`
      ALTER TABLE "purchase_items"
      DROP CONSTRAINT "CHK_purchase_items_total_price_non_negative"
    `);

    await queryRunner.query(`
      ALTER TABLE "purchase_payments"
      DROP CONSTRAINT "CHK_purchase_payments_amount_positive"
    `);

    await queryRunner.query(`
      ALTER TABLE "purchases"
      DROP CONSTRAINT "CHK_purchases_total_amount_non_negative"
    `);
  }
}

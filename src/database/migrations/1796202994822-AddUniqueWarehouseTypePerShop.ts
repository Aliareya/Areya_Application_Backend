
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUniqueWarehouseTypePerShop1796198137277
  implements MigrationInterface
{
  name = 'AddUniqueWarehouseTypePerShop1796198137277';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "warehouses"
      ADD CONSTRAINT "UQ_warehouses_shop_type"
      UNIQUE ("shop_id", "warehouse_type")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "warehouses"
      DROP CONSTRAINT "UQ_warehouses_shop_type"
    `);
  }
}

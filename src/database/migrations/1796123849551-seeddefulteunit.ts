
import { MigrationInterface, QueryRunner } from 'typeorm';

export class Seeddefulteunit1796123849551
  implements MigrationInterface
{
  name = 'Seeddefulteunit1796123849551';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "units" ("name", "symbol", "category")
      VALUES
        ('یارد', 'yard', 'fabric'),
        ('متر', 'm', 'fabric'),
        ('سانتی‌متر', 'cm', 'fabric'),
        ('متر', 'm', 'trim'),
        ('سانتی‌متر', 'cm', 'trim'),
        ('عدد', 'pcs', 'trim'),
        ('بسته', 'pack', 'trim'),
        ('عدد', 'pcs', 'measurement')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "units"
      WHERE
        ("category" = 'fabric' AND "symbol" IN ('yard', 'm', 'cm'))
        OR
        ("category" = 'trim' AND "symbol" IN ('m', 'cm', 'pcs', 'pack'))
        OR
        ("category" = 'measurement' AND "symbol" = 'pcs')
    `);
  }
}

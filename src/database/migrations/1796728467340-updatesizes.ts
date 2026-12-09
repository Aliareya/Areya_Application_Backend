
import { MigrationInterface, QueryRunner } from 'typeorm';

export class Updatesizes1796728467340 implements MigrationInterface {
  name = 'Updatesizes1796728467340';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "sizes"
      ALTER COLUMN "measurements"
      SET DEFAULT '{}'::jsonb
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "sizes"
      ALTER COLUMN "measurements"
      SET DEFAULT '{}'::jsonb
    `);
  }
}

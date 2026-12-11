import { MigrationInterface, QueryRunner } from 'typeorm';

export class RenameSupplierCategoryKharjkarToTrim1797023659371
  implements MigrationInterface
{
  name = 'RenameSupplierCategoryKharjkarToTrim1797023659371';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."supplier_category_enum"
      RENAME VALUE 'kharjkar' TO 'trim'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."supplier_category_enum"
      RENAME VALUE 'trim' TO 'kharjkar'
    `);
  }
}

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Check,
} from 'typeorm';

export enum UnitCategory {
  FABRIC = 'fabric',
  TRIM = 'trim',
  MEASUREMENT = 'measurement',
}

@Entity('units')
@Unique('UQ_units_category_symbol', ['category', 'symbol'])
@Check(
  'CHK_units_conversion_factor_positive',
  '"conversion_factor" > 0',
)
export class Unit {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ type: 'varchar', length: 50 })
  name!: string;

  @Column({ type: 'varchar', length: 20 })
  symbol!: string;

  @Column({
    type: 'enum',
    enum: UnitCategory,
  })
  category!: UnitCategory;

  @Column({
    name: 'conversion_factor',
    type: 'numeric',
    precision: 18,
    scale: 8,
    default: 1,
  })
  conversionFactor!: string;

  @Column({
    name: 'is_active',
    type: 'boolean',
    default: true,
  })
  isActive!: boolean;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
  })
  updatedAt!: Date;
}

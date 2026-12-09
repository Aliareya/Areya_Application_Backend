import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

import { Shop } from '../../shops/entities/shop.entity';

export interface SizeMeasurements {
  chestCm?: number;
  waistCm?: number;
  garmentLengthCm?: number;
  sleeveLengthCm?: number;
}

@Entity('sizes')
@Index('UQ_sizes_shop_name', ['shopId', 'name'], { unique: true })
export class Size {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'bigint' })
  shopId: string;

  @ManyToOne(() => Shop, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'shopId' })
  shop: Shop;

  @Column({ type: 'varchar', length: 30 })
  name: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  measurements: SizeMeasurements;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

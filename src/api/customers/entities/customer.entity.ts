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

@Entity('customers')
@Index('UQ_customers_shop_phone', ['shopId', 'phone'], {
  unique: true,
})
@Index('IDX_customers_shop', ['shopId'])
export class Customer {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  // Shop
  @Column({ type: 'bigint', name: 'shop_id' })
  shopId!: string;

  @ManyToOne(() => Shop, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'shop_id',
    foreignKeyConstraintName: 'FK_customers_shop',
  })
  shop!: Shop;

  // Customer name
  @Column({ type: 'varchar', length: 150 })
  name!: string;

  // Phone
  @Column({ type: 'varchar', length: 30 })
  phone!: string;

  // Email
  @Column({ type: 'varchar', length: 150, nullable: true })
  email!: string | null;

  // Address
  @Column({ type: 'text', nullable: true })
  address!: string | null;

  // Notes
  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  // Status
  @Column({
    name: 'is_active',
    type: 'boolean',
    default: true,
  })
  isActive!: boolean;

  // Timestamps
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

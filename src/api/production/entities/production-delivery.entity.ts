import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
  Index,
  Unique,
} from 'typeorm';

import { Shop } from '../../shops/entities/shop.entity';
import { ProductionDeliveryItem } from './production-delivery-item.entity';
import { User } from '../../../api/users/entities/user.entity';

@Entity('production_deliveries')
@Unique('UQ_production_delivery_shop_number', ['shopId', 'deliveryNumber'])
@Index('IDX_production_delivery_shop_date', ['shopId', 'deliveryDate'])
export class ProductionDelivery {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'shop_id', type: 'bigint' })
  shopId!: string;

  @ManyToOne(() => Shop, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'shop_id' })
  shop!: Shop;

  @Column({ name: 'delivery_number', type: 'varchar', length: 50 })
  deliveryNumber!: string;

  @Column({ name: 'delivery_date', type: 'date' })
  deliveryDate!: string;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @Column({ name: 'created_by', type: 'bigint' })
  createdBy!: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;

  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'created_by' })
  creator!: User;

  // لباس‌های تحویل‌شده
  @OneToMany(() => ProductionDeliveryItem, (item) => item.delivery)
  items!: ProductionDeliveryItem[];

  @Column({
    name: 'is_approved',
    type: 'boolean',
    default: false,
  })
  isApproved!: boolean;

  @Column({
    name: 'approved_by',
    type: 'bigint',
    nullable: true,
  })
  approvedBy!: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver!: User | null;

  @Column({
    name: 'approved_at',
    type: 'timestamptz',
    nullable: true,
  })
  approvedAt!: Date | null;
}

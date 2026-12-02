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
import { ProductionDeliveryMaterial } from './production-delivery-material.entity';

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

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @OneToMany(() => ProductionDeliveryItem, (item) => item.delivery)
  items!: ProductionDeliveryItem[];

  @OneToMany(() => ProductionDeliveryMaterial, (material) => material.delivery)
  materials!: ProductionDeliveryMaterial[];
}

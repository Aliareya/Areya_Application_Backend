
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
  Check,
} from 'typeorm';

import { ProductionDelivery } from './production-delivery.entity';
import { ProductionDeliveryMaterial } from './production-delivery-material.entity';
import { Product } from '../../products/entities/product.entity';
import { ProductVariant } from '../../products/entities/product-variant.entity';

@Entity('production_delivery_items')
@Unique(
  'UQ_production_delivery_item_variant',
  ['deliveryId', 'variantId'],
)
@Index('IDX_production_delivery_item_product', ['productId'])
@Check(
  'CHK_production_delivery_item_quantity_positive',
  '"quantity" > 0',
)
export class ProductionDeliveryItem {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  // تحویل تولید
  @Column({ name: 'delivery_id', type: 'bigint' })
  deliveryId!: string;

  @ManyToOne(
    () => ProductionDelivery,
    (delivery) => delivery.items,
    { nullable: false, onDelete: 'RESTRICT' },
  )
  @JoinColumn({
    name: 'delivery_id',
    foreignKeyConstraintName: 'FK_production_delivery_item_delivery',
  })
  delivery!: ProductionDelivery;

  // محصول لباس آماده
  @Column({ name: 'product_id', type: 'bigint' })
  productId!: string;

  @ManyToOne(() => Product, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'product_id',
    foreignKeyConstraintName: 'FK_production_delivery_item_product',
  })
  product!: Product;

  // مشخصات رنگ و سایز لباس
  @Column({ name: 'variant_id', type: 'bigint' })
  variantId!: string;

  @ManyToOne(() => ProductVariant, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'variant_id',
    foreignKeyConstraintName: 'FK_production_delivery_item_variant',
  })
  variant!: ProductVariant;

  // تعداد لباس تحویل‌شده
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 3,
  })
  quantity!: string;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  // مواد مصرف‌شده برای همین لباس
  @OneToMany(
    () => ProductionDeliveryMaterial,
    (material) => material.deliveryItem,
  )
  materials!: ProductionDeliveryMaterial[];

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;
}

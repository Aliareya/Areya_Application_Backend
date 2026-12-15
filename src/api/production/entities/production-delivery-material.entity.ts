
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
  Check,
} from 'typeorm';

import { ProductionDeliveryItem } from './production-delivery-item.entity';
import { Product } from '../../products/entities/product.entity';
import { ProductVariant } from '../../products/entities/product-variant.entity';
import { Unit } from '../../units/entities/unit.entity';

@Entity('production_delivery_materials')
@Index(
  'IDX_production_delivery_material_item',
  ['deliveryItemId'],
)
@Index(
  'IDX_production_delivery_material_product',
  ['productId'],
)
@Check(
  'CHK_production_delivery_material_quantity_positive',
  '"quantity" > 0',
)
export class ProductionDeliveryMaterial {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  // ردیف لباس مربوط به این ماده مصرفی
  @Column({ name: 'delivery_item_id', type: 'bigint' })
  deliveryItemId!: string;

  @ManyToOne(
    () => ProductionDeliveryItem,
    (item) => item.materials,
    { nullable: false, onDelete: 'RESTRICT' },
  )
  @JoinColumn({
    name: 'delivery_item_id',
    foreignKeyConstraintName: 'FK_production_delivery_material_item',
  })
  deliveryItem!: ProductionDeliveryItem;

  // محصول مصرف‌شده (پارچه یا خرج‌کار)
  @Column({ name: 'product_id', type: 'bigint' })
  productId!: string;

  @ManyToOne(() => Product, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'product_id',
    foreignKeyConstraintName: 'FK_production_delivery_material_product',
  })
  product!: Product;

  // مشخصات محصول در صورت داشتن Variant
  @Column({
    name: 'variant_id',
    type: 'bigint',
    nullable: true,
  })
  variantId!: string | null;

  @ManyToOne(() => ProductVariant, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'variant_id',
    foreignKeyConstraintName: 'FK_production_delivery_material_variant',
  })
  variant!: ProductVariant | null;

  // واحد مصرف‌شده
  @Column({ name: 'unit_id', type: 'bigint' })
  unitId!: string;

  @ManyToOne(() => Unit, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'unit_id',
    foreignKeyConstraintName: 'FK_production_delivery_material_unit',
  })
  unit!: Unit;

  // مقدار مصرف‌شده
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 3,
  })
  quantity!: string;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;
}

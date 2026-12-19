
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';

import { Sale } from './sale.entity';
import { Product } from '../../products/entities/product.entity';
import { ProductVariant } from '../../products/entities/product-variant.entity';
import { Unit } from '../../units/entities/unit.entity';

@Entity('sale_items')
@Index('IDX_sale_items_sale', ['saleId'])
@Index('IDX_sale_items_product', ['productId'])
export class SaleItem {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Column({ name: 'sale_id', type: 'bigint' })
  saleId!: string;

  @ManyToOne(() => Sale, (sale) => sale.items, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'sale_id' })
  sale!: Sale;

  @Column({ name: 'product_id', type: 'bigint' })
  productId!: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product!: Product;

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
  @JoinColumn({ name: 'variant_id' })
  variant!: ProductVariant | null;

  @Column({ name: 'unit_id', type: 'bigint' })
  unitId!: string;

  @ManyToOne(() => Unit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' })
  unit!: Unit;

  @Column({
    type: 'numeric',
    precision: 14,
    scale: 3,
  })
  quantity!: string;

  @Column({
    name: 'unit_price',
    type: 'numeric',
    precision: 14,
    scale: 2,
  })
  unitPrice!: string;

  @Column({
    name: 'line_total',
    type: 'numeric',
    precision: 14,
    scale: 2,
  })
  lineTotal!: string;
}

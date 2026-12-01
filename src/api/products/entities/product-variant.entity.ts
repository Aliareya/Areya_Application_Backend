import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';

import { Product } from './product.entity';
import { Color } from '../../colors/entities/color.entity';
import { Size } from '../../sizes/entities/size.entity';

@Entity('product_variants')
@Unique('UQ_product_variants_code', ['code'])
export class ProductVariant {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  // محصول اصلی
  @Column({ type: 'bigint', name: 'product_id' })
  productId!: string;

  @ManyToOne(() => Product, (product) => product.variants, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'product_id',
    foreignKeyConstraintName: 'FK_product_variants_product',
  })
  product!: Product;

  // نوع پارچه
  @Column({
    name: 'fabric_type',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  fabricType!: string | null;

  // رنگ
  @Column({
    name: 'color_id',
    type: 'bigint',
    nullable: true,
  })
  colorId!: string | null;

  @ManyToOne(() => Color, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'color_id',
    foreignKeyConstraintName: 'FK_product_variants_color',
  })
  color!: Color | null;

  // عرض پارچه به سانتی‌متر
  @Column({
    name: 'width_cm',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  widthCm!: string | null;

  // سایز لباس
  @Column({
    name: 'size_id',
    type: 'bigint',
    nullable: true,
  })
  sizeId!: string | null;

  @ManyToOne(() => Size, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'size_id',
    foreignKeyConstraintName: 'FK_product_variants_size',
  })
  size!: Size | null;

  // کد مشخصات محصول
  @Column({
    type: 'varchar',
    length: 50,
  })
  code!: string;

  // وضعیت
  @Column({
    name: 'is_active',
    type: 'boolean',
    default: true,
  })
  isActive!: boolean;

  // تاریخ ایجاد
  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;

  // تاریخ آخرین تغییر
  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
  })
  updatedAt!: Date;
}

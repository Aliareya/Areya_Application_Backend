import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';

import { Category } from '../../../api/categories/entities/category.entity';
import { ProductType } from '../enums/product-type.enum';
import { ProductVariant } from './product-variant.entity';
import { Shop } from '../../../api/shops/entities/shop.entity';
import { Unit } from '../../../api/units/entities/unit.entity';

@Entity('products')
@Unique('uq_products_shop_code', ['shopId', 'code'])
export class Product {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  // دکان مالک محصول
  @Column({ name: 'shop_id', type: 'bigint' })
  shopId!: string;

  @ManyToOne(() => Shop, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'shop_id',
    foreignKeyConstraintName: 'FK_products_shop',
  })
  shop!: Shop;

  // دسته‌بندی محصول
  @Column({ name: 'category_id', type: 'bigint' })
  categoryId!: string;

  @ManyToOne(() => Category, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'category_id',
    foreignKeyConstraintName: 'FK_products_category',
  })
  category!: Category;

  // واحد پایه محصول
  @Column({
    name: 'base_unit_id',
    type: 'bigint',
    nullable: true,
  })
  baseUnitId!: string | null;

  @ManyToOne(() => Unit, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'base_unit_id',
    foreignKeyConstraintName: 'FK_products_base_unit',
  })
  baseUnit!: Unit | null;

  // نوع محصول
  @Column({
    name: 'product_type',
    type: 'enum',
    enum: ProductType,
  })
  productType!: ProductType;

  // نام محصول
  @Column({
    type: 'varchar',
    length: 150,
  })
  name!: string;

  // کد محصول
  @Column({
    type: 'varchar',
    length: 50,
  })
  code!: string;

  // توضیحات
  @Column({
    type: 'text',
    nullable: true,
  })
  description!: string | null;

  // مشخصات اختصاصی محصول
  @OneToMany(() => ProductVariant, (variant) => variant.product)
  variants!: ProductVariant[];

  // وضعیت محصول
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

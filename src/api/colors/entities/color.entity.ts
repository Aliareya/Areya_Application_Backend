import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';

import { Shop } from '../../shops/entities/shop.entity';

@Entity('colors')
@Index('UQ_colors_global_name', ['name'], {
  unique: true,
  where: '"shopId" IS NULL',
})
@Index('UQ_colors_shop_name', ['shopId', 'name'], {
  unique: true,
  where: '"shopId" IS NOT NULL',
})
@Index('UQ_colors_global_code', ['code'], {
  unique: true,
  where: '"shopId" IS NULL',
})
@Index('UQ_colors_shop_code', ['shopId', 'code'], {
  unique: true,
  where: '"shopId" IS NOT NULL',
})
export class Color {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({
    type: 'bigint',
    nullable: true,
  })
  shopId!: string | null;

  @ManyToOne(() => Shop, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'shopId' })
  shop!: Shop | null;

  @Column({
    type: 'varchar',
    length: 50,
  })
  name!: string;

  @Column({
    type: 'varchar',
    length: 20,
  })
  code!: string;

  @Column({
    type: 'boolean',
    default: true,
  })
  isActive!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}

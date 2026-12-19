import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

import { Shop } from '../../shops/entities/shop.entity';
import { Customer } from '../../customers/entities/customer.entity';
import { User } from '../../users/entities/user.entity';

import { SaleStatus } from '../enums/sale-status.enum';
import { SaleItem } from './sale-item.entity';
import { SalePayment } from './sale-payment.entity';
import { SaleRefund } from './sale-refund.entity';

@Entity('sales')
@Index('UQ_sales_shop_invoice_number', ['shopId', 'invoiceNumber'], {
  unique: true,
})
@Index('IDX_sales_shop', ['shopId'])
@Index('IDX_sales_customer', ['customerId'])
@Index('IDX_sales_sale_date', ['saleDate'])
export class Sale {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Column({ name: 'shop_id', type: 'bigint' })
  shopId!: string;

  @ManyToOne(() => Shop, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'shop_id' })
  shop!: Shop;

  @Column({ name: 'customer_id', type: 'bigint', nullable: true })
  customerId!: string | null;

  @ManyToOne(() => Customer, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'customer_id' })
  customer!: Customer | null;

  @Column({
    name: 'invoice_number',
    type: 'varchar',
    length: 50,
  })
  invoiceNumber!: string;

  @Column({
    name: 'sale_date',
    type: 'date',
  })
  saleDate!: string;

  @Column({
    name: 'total_amount',
    type: 'numeric',
    precision: 14,
    scale: 2,
    default: 0,
  })
  totalAmount!: string;

  @Column({
    name: 'paid_amount',
    type: 'numeric',
    precision: 14,
    scale: 2,
    default: 0,
  })
  paidAmount!: string;

  @Column({
    name: 'due_amount',
    type: 'numeric',
    precision: 14,
    scale: 2,
    default: 0,
  })
  dueAmount!: string;

  @Column({
    type: 'enum',
    enum: SaleStatus,
    enumName: 'sales_status_enum',
    default: SaleStatus.COMPLETED,
  })
  status!: SaleStatus;

  @Column({
    type: 'text',
    nullable: true,
  })
  notes!: string | null;

  @Column({ name: 'created_by', type: 'bigint' })
  createdById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  createdBy!: User;

  @OneToMany(() => SaleItem, (item) => item.sale)
  items!: SaleItem[];

  @OneToMany(() => SalePayment, (payment) => payment.sale)
  payments!: SalePayment[];

  @OneToMany(() => SaleRefund, (refund) => refund.sale)
  refunds!: SaleRefund[];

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

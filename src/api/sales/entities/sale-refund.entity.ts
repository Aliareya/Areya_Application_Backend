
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

import { Sale } from './sale.entity';
import { User } from '../../users/entities/user.entity';
import { PaymentMethod } from '../enums/payment-method.enum';

@Entity('sale_refunds')
@Index('IDX_sale_refunds_sale_id', ['saleId'])
@Index('IDX_sale_refunds_refund_date', ['refundDate'])
export class SaleRefund {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Column({ name: 'sale_id', type: 'bigint' })
  saleId!: string;

  @ManyToOne(() => Sale, (sale) => sale.refunds, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'sale_id' })
  sale!: Sale;

  @Column({
    name: 'amount',
    type: 'numeric',
    precision: 14,
    scale: 2,
  })
  amount!: string;

  @Column({
    name: 'payment_method',
    type: 'enum',
    enum: PaymentMethod,
    enumName: 'sale_payment_method_enum',
  })
  paymentMethod!: PaymentMethod;

  @Column({
    name: 'refund_date',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  refundDate!: Date;

  @Column({
    name: 'notes',
    type: 'varchar',
    length: 1000,
    nullable: true,
  })
  notes!: string | null;

  @Column({ name: 'created_by_id', type: 'bigint' })
  createdById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy!: User;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

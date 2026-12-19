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

@Entity('sale_payments')
@Index('IDX_sale_payments_sale', ['saleId'])
@Index('IDX_sale_payments_payment_date', ['paymentDate'])
export class SalePayment {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Column({ name: 'sale_id', type: 'bigint' })
  saleId!: string;

  @ManyToOne(() => Sale, (sale) => sale.payments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'sale_id' })
  sale!: Sale;

  @Column({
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
    name: 'payment_date',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  paymentDate!: Date;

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

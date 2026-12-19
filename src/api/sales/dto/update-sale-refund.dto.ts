import { PartialType } from '@nestjs/mapped-types';
import { CreateSaleRefundDto } from './create-sale-refund.dto';

export class UpdateSaleRefundDto extends PartialType(
  CreateSaleRefundDto,
) {}
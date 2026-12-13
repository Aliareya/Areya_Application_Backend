
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class InventoryHistoryQueryDto {
  @IsOptional()
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه واریانت معتبر نیست.',
  })
  variantId?: string;

  @IsOptional()
  @Matches(/^(in|out)$/, {
    message: 'نوع تراکنش باید in یا out باشد.',
  })
  type?: 'in' | 'out';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;
}

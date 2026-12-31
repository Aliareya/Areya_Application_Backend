
import {
  IsEnum,
  IsOptional,
  Matches,
} from 'class-validator';

import { ProductType } from '../../products/enums/product-type.enum';

export class InventoryReportQueryDto {
  // تاریخ شروع گزارش
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'تاریخ شروع باید به شکل YYYY-MM-DD باشد.',
  })
  startDate?: string;

  // تاریخ پایان گزارش
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'تاریخ پایان باید به شکل YYYY-MM-DD باشد.',
  })
  endDate?: string;

  // فیلتر بر اساس انبار
  @IsOptional()
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه انبار معتبر نیست.',
  })
  warehouseId?: string;

  // فیلتر بر اساس نوع محصول
  @IsOptional()
  @IsEnum(ProductType, {
    message: 'نوع محصول معتبر نیست.',
  })
  productType?: ProductType;

  // فیلتر بر اساس محصول مشخص
  @IsOptional()
  @Matches(/^[1-9]\d*$/, {
    message: 'شناسه محصول معتبر نیست.',
  })
  productId?: string;
}

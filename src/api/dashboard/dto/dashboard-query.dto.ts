
import {
  IsDateString,
  IsEnum,
  IsOptional,
} from 'class-validator';

export enum DashboardPeriod {
  TODAY = 'today',
  WEEK = 'week',
  MONTH = 'month',
  YEAR = 'year',
  CUSTOM = 'custom',
}

export class DashboardQueryDto {
  @IsOptional()
  @IsEnum(DashboardPeriod, {
    message: 'بازه زمانی انتخاب‌شده معتبر نیست.',
  })
  period: DashboardPeriod = DashboardPeriod.TODAY;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'تاریخ شروع معتبر نیست.' },
  )
  startDate?: string;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'تاریخ پایان معتبر نیست.' },
  )
  endDate?: string;
}
 
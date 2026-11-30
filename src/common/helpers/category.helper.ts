import { randomInt } from 'crypto';
import { ProductType } from '../../api/products/enums/product-type.enum';

const CATEGORY_PREFIXES: Record<ProductType, string> = {
  [ProductType.FABRIC]: 'FAB',
  [ProductType.TRIM]: 'TRM',
  [ProductType.ESSENTIAL]: 'ESS',
  [ProductType.FINISHED_CLOTHING]: 'CLO',
};

export function generateCategoryCode(productType: ProductType): string {
  const prefix = CATEGORY_PREFIXES[productType];

  if (!prefix) {
    throw new Error('Invalid product type');
  }

  const randomCode = randomInt(100000, 1000000);

  return `${prefix}-CAT-${randomCode}`;
}

export function normalizeCategoryName(name: string): string {
  return name.trim();
}

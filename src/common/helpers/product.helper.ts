import { randomInt } from 'crypto';

export function generateProductCode(): string {
  const randomNumber = randomInt(100000, 1000000);

  return `PRO-${randomNumber}`;
}

export function generateProductVariantCode(): string {
  const randomNumber = randomInt(100000, 1000000);

  return `VAR-${randomNumber}`;
}

import { BadRequestException } from '@nestjs/common';

export function validateProductIds(
  userId: string,
  shopId: string,
  productId?: string,
): void {
  const ids = [userId, shopId, ...(productId ? [productId] : [])];

  for (const id of ids) {
    if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id)) {
      throw new BadRequestException('شناسه واردشده معتبر نیست.');
    }
  }
}

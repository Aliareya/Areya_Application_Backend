import { Injectable, NotFoundException } from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Supplier } from './entities/supplier.entity';
import { Shop } from '../shops/entities/shop.entity';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { AccessControlService } from '../../common/access-control/access-control.service';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { generateSupplierCode } from '../../common/helpers/supplier.helper';
import { SupplierCategory } from './enums/suppliers.enum';
import { SystemRole } from '../users/entities/user.entity';

@Injectable()
export class SuppliersService {
  constructor(
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,

    @InjectRepository(Shop)
    private readonly shopRepository: Repository<Shop>,

    private readonly accessControlService: AccessControlService,
  ) {}

  // Create supplier
  async create(
    userID: string,
    shopID: string,
    dto: CreateSupplierDto,
  ): Promise<Supplier> {
    await this.accessControlService.validateUserShopAccess(userID, shopID);
    let code: string;
    do {
      code = generateSupplierCode();
    } while (
      await this.supplierRepository.exists({
        where: {
          shopId: shopID,
          code,
        },
      })
    );

    // 4. Create supplier
    const supplier = this.supplierRepository.create({
      ...dto,
      shopId: shopID,
      code,
    });

    // 5. Save supplier
    return await this.supplierRepository.save(supplier);
  }

  async findAll(userID: string, userRole: string, shopID: string, category?: SupplierCategory) {
    await this.accessControlService.validateUserShopAccess(userID, shopID);

    return await this.supplierRepository.find({
      where: {
        shopId: shopID,
        isActive: userRole === SystemRole.OWNER || userRole === SystemRole.EMPLOYEE ? undefined : true,
        ...(category && { category }),
      },
      order: {
        id: 'DESC',
      },
    });
  }

  async findOne(userID: string, shopID: string, supplierID: string) {
    await this.accessControlService.validateUserShopAccess(userID, shopID);
    const supplier = await this.supplierRepository.findOne({
      where: {
        id: supplierID,
        shopId: shopID,
      },
      relations: {
        shop: true,
      },
    });

    if (!supplier) {
      throw new NotFoundException('این تامین کننده در این دکان وجود ندارد ');
    }
    return supplier;
  }

  async update(
    userID: string,
    shopID: string,
    supplierID: string,
    DTO: UpdateSupplierDto,
  ) {
    await this.accessControlService.validateUserShopAccess(userID, shopID);

    const supplier = await this.supplierRepository.findOne({
      where: {
        id: supplierID,
        shopId: shopID,
      },
    });

    if (!supplier) {
      throw new NotFoundException('تأمین‌کننده مورد نظر پیدا نشد.');
    }

    supplier.name = DTO.name ?? supplier.name;
    supplier.address = DTO.address ?? supplier.address;
    supplier.phone = DTO.phone ?? supplier.phone;
    supplier.description = DTO.description ?? supplier.description;

    return await this.supplierRepository.save(supplier);
  }

  async activate(
    userID: string,
    shopID: string,
    supplierID: string,
  ): Promise<Supplier> {
    await this.accessControlService.validateUserShopAccess(userID, shopID);

    const supplier = await this.supplierRepository.findOne({
      where: {
        id: supplierID,
        shopId: shopID,
      },
    });

    if (!supplier) {
      throw new NotFoundException('تأمین‌کننده مورد نظر پیدا نشد.');
    }

    if (supplier.isActive) {
      return supplier;
    }

    supplier.isActive = true;

    return await this.supplierRepository.save(supplier);
  }

  async deactivate(
    userID: string,
    shopID: string,
    supplierID: string,
  ): Promise<Supplier> {
    await this.accessControlService.validateUserShopAccess(userID, shopID);

    const supplier = await this.supplierRepository.findOne({
      where: {
        id: supplierID,
        shopId: shopID,
      },
    });

    if (!supplier) {
      throw new NotFoundException('تأمین‌کننده مورد نظر پیدا نشد.');
    }

    if (!supplier.isActive) {
      return supplier;
    }

    supplier.isActive = false;

    return await this.supplierRepository.save(supplier);
  }
}

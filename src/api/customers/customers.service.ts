import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Customer } from './entities/customer.entity';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

import { AccessControlService } from '../../common/access-control/access-control.service';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,

    private readonly accessControlService: AccessControlService,
  ) {}

  // Validate IDs
  private validateIds(...ids: string[]): void {
    for (const id of ids) {
      if (!/^[1-9]\d*$/.test(id)) {
        throw new BadRequestException('شناسه واردشده معتبر نیست.');
      }
    }
  }

  // Check shop access
  private async validateShopAccess(
    userId: string,
    shopId: string,
  ): Promise<void> {
    this.validateIds(userId, shopId);

    await this.accessControlService.validateUserShopAccess(userId, shopId);
  }

  // Check duplicate phone
  private async ensurePhoneIsUnique(
    shopId: string,
    phone: string,
    excludeCustomerId?: string,
  ): Promise<void> {
    const query = this.customerRepository
      .createQueryBuilder('customer')
      .where('customer.shopId = :shopId', { shopId })
      .andWhere('customer.phone = :phone', {
        phone: phone.trim(),
      });

    if (excludeCustomerId) {
      query.andWhere('customer.id != :excludeCustomerId', {
        excludeCustomerId,
      });
    }

    const existing = await query.getOne();

    if (existing) {
      throw new ConflictException(
        'این شماره تماس قبلاً برای مشتری دیگری در این فروشگاه ثبت شده است.',
      );
    }
  }

  // Create customer
  async create(
    userId: string,
    shopId: string,
    dto: CreateCustomerDto,
  ): Promise<Customer> {
    await this.validateShopAccess(userId, shopId);

    const phone = dto.phone.trim();

    await this.ensurePhoneIsUnique(shopId, phone);

    const customer = this.customerRepository.create({
      shopId,
      name: dto.name.trim(),
      phone,
      email: dto.email?.trim() || null,
      address: dto.address?.trim() || null,
      notes: dto.notes?.trim() || null,
      isActive: true,
    });

    try {
      return await this.customerRepository.save(customer);
    } catch (error: any) {
      if (error?.code === '23505') {
        throw new ConflictException(
          'این شماره تماس قبلاً برای مشتری دیگری در این فروشگاه ثبت شده است.',
        );
      }

      throw error;
    }
  }

  // Get all customers
  async findAll(
    userId: string,
    shopId: string,
    page = 1,
    limit = 10,
    search?: string,
    isActive?: boolean,
  ) {
    await this.validateShopAccess(userId, shopId);

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException(
        'شماره صفحه یا تعداد موارد درخواستی معتبر نیست.',
      );
    }

    const query = this.customerRepository
      .createQueryBuilder('customer')
      .where('customer.shopId = :shopId', { shopId });

    if (search?.trim()) {
      query.andWhere(
        `(
          customer.name ILIKE :search
          OR customer.phone ILIKE :search
          OR customer.email ILIKE :search
        )`,
        { search: `%${search.trim()}%` },
      );
    }

    if (isActive !== undefined) {
      query.andWhere('customer.isActive = :isActive', {
        isActive,
      });
    }

    const [data, total] = await query
      .orderBy('customer.createdAt', 'DESC')
      .addOrderBy('customer.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / limit);

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  // Get one customer
  async findOne(
    userId: string,
    shopId: string,
    customerId: string,
  ): Promise<Customer> {
    await this.validateShopAccess(userId, shopId);
    this.validateIds(customerId);

    const customer = await this.customerRepository.findOne({
      where: {
        id: customerId,
        shopId,
      },
    });

    if (!customer) {
      throw new NotFoundException('مشتری مورد نظر پیدا نشد.');
    }

    return customer;
  }

  // Update customer
  async update(
    userId: string,
    shopId: string,
    customerId: string,
    dto: UpdateCustomerDto,
  ): Promise<Customer> {
    const customer = await this.findOne(userId, shopId, customerId);

    if (dto.phone !== undefined) {
      const phone = dto.phone.trim();

      await this.ensurePhoneIsUnique(shopId, phone, customerId);

      customer.phone = phone;
    }

    if (dto.name !== undefined) {
      customer.name = dto.name.trim();
    }

    if (dto.email !== undefined) {
      customer.email = dto.email.trim() || null;
    }

    if (dto.address !== undefined) {
      customer.address = dto.address.trim() || null;
    }

    if (dto.notes !== undefined) {
      customer.notes = dto.notes.trim() || null;
    }

    try {
      return await this.customerRepository.save(customer);
    } catch (error: any) {
      if (error?.code === '23505') {
        throw new ConflictException(
          'این شماره تماس قبلاً برای مشتری دیگری در این فروشگاه ثبت شده است.',
        );
      }

      throw error;
    }
  }

  // Deactivate customer
  async deactivate(
    userId: string,
    shopId: string,
    customerId: string,
  ): Promise<{ message: string }> {
    const customer = await this.findOne(userId, shopId, customerId);

    if (!customer.isActive) {
      throw new BadRequestException('این مشتری قبلاً غیرفعال شده است.');
    }

    customer.isActive = false;

    await this.customerRepository.save(customer);

    return {
      message: 'مشتری با موفقیت غیرفعال شد.',
    };
  }

  // Activate customer
  async activate(
    userId: string,
    shopId: string,
    customerId: string,
  ): Promise<{ message: string }> {
    const customer = await this.findOne(userId, shopId, customerId);

    if (customer.isActive) {
      throw new BadRequestException('این مشتری از قبل فعال است.');
    }

    customer.isActive = true;

    await this.customerRepository.save(customer);

    return {
      message: 'مشتری با موفقیت فعال شد.',
    };
  }
}

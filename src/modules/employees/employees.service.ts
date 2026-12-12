import { Injectable, NotFoundException } from '@nestjs/common';
import { Employee, EmployeeStatus, TransactionType } from '@prisma/client';
import { toArabicRole } from '../../common/constants/roles.constant';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import { generateUniqueVoucherNumber, toMoney } from '../../common/utils/number.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { mapTransaction } from '../transactions/transactions.service';
import { CreateEmployeeDto, PaySalaryDto, UpdateEmployeeDto } from './dto/employee.dto';

export function mapEmployee(emp: Employee) {
  return {
    id: emp.id,
    employeeCode: emp.employeeCode,
    name: emp.name,
    department: emp.department,
    position: emp.position,
    phone: emp.phone,
    email: emp.email,
    salary: toMoney(emp.salary),
    joinDate: emp.joinDate,
    status: emp.status,
  };
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll() {
    const list = await this.prisma.employee.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return list.map(mapEmployee);
  }

  async create(dto: CreateEmployeeDto) {
    const created = await this.prisma.employee.create({
      data: {
        employeeCode: dto.employeeCode.trim(),
        name: dto.name.trim(),
        department: dto.department.trim(),
        position: dto.position.trim(),
        phone: dto.phone.trim(),
        email: dto.email.trim(),
        salary: toMoney(dto.salary),
        joinDate: dto.joinDate,
        status: dto.status ?? EmployeeStatus.Active,
      },
    });
    return mapEmployee(created);
  }

  async update(id: string, dto: UpdateEmployeeDto) {
    const existing = await this.prisma.employee.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('سجل الموظف المطلوب غير موجود.');
    }

    const updated = await this.prisma.employee.update({
      where: { id },
      data: {
        ...(dto.employeeCode !== undefined ? { employeeCode: dto.employeeCode.trim() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.department !== undefined ? { department: dto.department.trim() } : {}),
        ...(dto.position !== undefined ? { position: dto.position.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim() } : {}),
        ...(dto.salary !== undefined ? { salary: toMoney(dto.salary) } : {}),
        ...(dto.joinDate !== undefined ? { joinDate: dto.joinDate } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
    return mapEmployee(updated);
  }

  async paySalary(id: string, dto: PaySalaryDto, actor: AuthUserPayload) {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      throw new NotFoundException('سجل الموظف المطلوب غير موجود.');
    }

    const voucher = await this.prisma.$transaction(async (tx) => {
      const voucherNumber = await generateUniqueVoucherNumber(tx, 'SAL-2026-');
      const created = await tx.financialTransaction.create({
        data: {
          voucherNumber,
          type: TransactionType.Expense,
          category: 'رواتب وأجور',
          amount: toMoney(employee.salary),
          date: new Date().toISOString().slice(0, 10),
          paymentMethod: dto.paymentMethod ?? 'تحويل بنكي',
          partyName: employee.name,
          reference: employee.employeeCode,
          description: `صرف الراتب الشهري للموظف ${employee.name} (${employee.position})`,
        },
      });

      await this.auditService.log(
        {
          userId: actor.userId,
          username: actor.username,
          role: toArabicRole(actor.role),
          action: 'PAY_SALARY',
          entity: 'Employee',
          entityId: employee.id,
          details: `صرف راتب الموظف ${employee.name} بمبلغ ${toMoney(employee.salary)}`,
        },
        tx,
      );

      return created;
    });

    return mapTransaction(voucher);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.employee.delete({ where: { id } });
  }
}

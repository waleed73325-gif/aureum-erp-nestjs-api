import { RoleCode } from '@prisma/client';

export type ArabicUserRole = 'مدير النظام' | 'محاسب مالي' | 'مسؤول مبيعات' | 'أمين مخزن';

export const ROLE_TO_ARABIC: Record<RoleCode, ArabicUserRole> = {
  [RoleCode.ADMIN]: 'مدير النظام',
  [RoleCode.ACCOUNTANT]: 'محاسب مالي',
  [RoleCode.SALES]: 'مسؤول مبيعات',
  [RoleCode.WAREHOUSE]: 'أمين مخزن',
};

export const ARABIC_TO_ROLE: Record<string, RoleCode> = {
  'مدير النظام': RoleCode.ADMIN,
  'محاسب مالي': RoleCode.ACCOUNTANT,
  'مسؤول مبيعات': RoleCode.SALES,
  'أمين مخزن': RoleCode.WAREHOUSE,
  ADMIN: RoleCode.ADMIN,
  ACCOUNTANT: RoleCode.ACCOUNTANT,
  SALES: RoleCode.SALES,
  WAREHOUSE: RoleCode.WAREHOUSE,
};

export const MAX_INVOICE_DISCOUNT_PERCENT_BY_ROLE: Record<RoleCode, number> = {
  [RoleCode.ADMIN]: 50,
  [RoleCode.SALES]: 5,
  [RoleCode.ACCOUNTANT]: 0,
  [RoleCode.WAREHOUSE]: 0,
};

export function toRoleCode(roleInput: string): RoleCode | null {
  return ARABIC_TO_ROLE[roleInput?.trim()] ?? null;
}

export function toArabicRole(role: RoleCode): ArabicUserRole {
  return ROLE_TO_ARABIC[role];
}

export const VALID_PAYMENT_METHODS = ['نقداً', 'تحويل بنكي', 'بطاقة / شبكة', 'شيك'] as const;

export type PaymentMethod = (typeof VALID_PAYMENT_METHODS)[number];

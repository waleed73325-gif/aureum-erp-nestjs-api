import {
  EntityStatus,
  EmployeeStatus,
  InvoiceStatus,
  PrismaClient,
  PurchaseStatus,
  RoleCode,
  StockMovementType,
  TransactionType,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

const FORBIDDEN_WEAK_PASSWORDS = new Set([
  '123456',
  '12345678',
  'password',
  'admin',
  'admin123',
  'qwerty',
]);

function generateStrongInitialPassword(): string {
  return `Aur#${crypto.randomBytes(12).toString('base64url')}`;
}

function resolveInitialPassword(envKey: string): { password: string; generated: boolean } {
  const fromEnv = process.env[envKey]?.trim();
  if (fromEnv) {
    if (fromEnv.length < 8 || FORBIDDEN_WEAK_PASSWORDS.has(fromEnv.toLowerCase())) {
      throw new Error(
        `[SECURITY] ${envKey} is too weak or uses a forbidden default password. Provide at least 8 strong characters.`,
      );
    }
    return { password: fromEnv, generated: false };
  }
  return { password: generateStrongInitialPassword(), generated: true };
}

async function main(): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';
  console.log(
    `Seeding Aureum Mini-ERP MySQL database (mode: ${isProduction ? 'production' : 'development'})...`,
  );

  // 1. Company Settings Singleton
  await prisma.companySettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      companyName: 'مجموعة أوريوم التجارية',
      companyTagline: 'حلول الأعمال والتوريدات المتكاملة',
      taxNumber: '310485920100003',
      crNumber: '1010849320',
      currency: 'ر.س',
      vatRate: 15,
      phone: '920014580',
      email: 'info@aureum-erp.com',
      address: 'الرياض - طريق الملك فهد - برج الأعمال الذهبي',
      invoicePrefix: 'INV-2026-',
      purchasePrefix: 'PO-2026-',
    },
  });

  // 2. Bootstrap Admin Account (never uses hardcoded 123456, never resets existing password on re-seed)
  const existingAdmin = await prisma.user.findUnique({ where: { username: 'admin' } });
  if (!existingAdmin) {
    const adminCred = resolveInitialPassword('SEED_ADMIN_PASSWORD');
    const adminHash = await bcrypt.hash(adminCred.password, 12);

    await prisma.user.create({
      data: {
        id: '1',
        username: 'admin',
        passwordHash: adminHash,
        fullName: 'وليد الشرعبي',
        role: RoleCode.ADMIN,
        email: 'admin@aureum-erp.com',
        phone: '770000001',
        status: EntityStatus.Active,
        mustChangePassword: true,
      },
    });

    if (adminCred.generated) {
      console.log('==============================================================');
      console.log('[ONE-TIME BOOTSTRAP] Generated initial ADMIN password:');
      console.log(`  username: admin`);
      console.log(`  password: ${adminCred.password}`);
      console.log('  (Admin MUST change this password on first login.)');
      console.log('==============================================================');
    } else {
      console.log('Created admin account from SEED_ADMIN_PASSWORD (mustChangePassword=true).');
    }
  } else {
    console.log('Admin account already exists — preserving existing password unchanged.');
  }

  // In production, do NOT create demo accounts or sample business data automatically
  if (isProduction) {
    console.log('Production mode detected: skipped demo users & sample records.');
    return;
  }

  // 3. Development-only Demo Users (created only if missing; never resets existing passwords)
  if (process.env.SEED_DEMO_USERS !== 'false') {
    const demoCred = resolveInitialPassword('SEED_DEMO_PASSWORD');
    const demoHash = await bcrypt.hash(demoCred.password, 10);
    let createdAnyDemo = false;

    const demoUsers = [
      {
        id: '2',
        username: 'accountant',
        fullName: 'خالد المنصور',
        role: RoleCode.ACCOUNTANT,
        email: 'finance@aureum-erp.com',
        phone: '770000015',
      },
      {
        id: '3',
        username: 'sales',
        fullName: 'سارة العتيبي',
        role: RoleCode.SALES,
        email: 'sales@aureum-erp.com',
        phone: '770000022',
      },
      {
        id: '4',
        username: 'warehouse',
        fullName: 'ياسر القحطاني',
        role: RoleCode.WAREHOUSE,
        email: 'warehouse@aureum-erp.com',
        phone: '770000039',
      },
    ];

    for (const demo of demoUsers) {
      const exists = await prisma.user.findUnique({ where: { username: demo.username } });
      if (!exists) {
        await prisma.user.create({
          data: {
            ...demo,
            passwordHash: demoHash,
            status: EntityStatus.Active,
            mustChangePassword: true,
          },
        });
        createdAnyDemo = true;
      }
    }

    if (createdAnyDemo && demoCred.generated) {
      console.log('==============================================================');
      console.log(
        '[DEV ONLY] Generated initial password for demo accounts (accountant/sales/warehouse):',
      );
      console.log(`  password: ${demoCred.password}`);
      console.log('==============================================================');
    }
  }

  // 4. Customers
  const seedCustomers = [
    {
      id: '1',
      code: 'CUS-001',
      name: 'أحمد محمد',
      email: 'ahmed@alnoor.com',
      phone: '770000044',
      company: 'شركة النور للتجارة',
      city: 'الرياض',
      taxNumber: '300192837400003',
      balance: 0,
      status: EntityStatus.Active,
      createdAt: '2026-01-15',
      notes: 'عميل مميز - سداد فوري',
    },
    {
      id: '2',
      code: 'CUS-002',
      name: 'علي عبدالله',
      email: 'ali@futuretech.com',
      phone: '770000002',
      company: 'تقنيات المستقبل',
      city: 'جدة',
      taxNumber: '300485719200003',
      balance: 3910,
      status: EntityStatus.Active,
      createdAt: '2026-02-10',
      notes: 'عقود توريد أجهزة مكتبية',
    },
    {
      id: '3',
      code: 'CUS-003',
      name: 'عمر صالح',
      email: 'omar@modernoffice.com',
      phone: '770000003',
      company: 'المكتب الحديث للتجهيزات',
      city: 'الدمام',
      taxNumber: '300884120500003',
      balance: 1495,
      status: EntityStatus.Inactive,
      createdAt: '2026-03-04',
      notes: 'بانتظار تجديد العقد السنوي',
    },
    {
      id: '4',
      code: 'CUS-004',
      name: 'وليد الشرعبي',
      email: 'waleed@transdata.com',
      phone: '771001001',
      company: 'ترانس داتا للأنظمة',
      city: 'صنعاء',
      taxNumber: '300991234500003',
      balance: 0,
      status: EntityStatus.Active,
      createdAt: '2026-04-01',
      notes: 'شريك استراتيجي',
    },
  ];

  for (const customer of seedCustomers) {
    await prisma.customer.upsert({
      where: { code: customer.code },
      update: {},
      create: customer,
    });
  }

  // 5. Suppliers
  const seedSuppliers = [
    {
      id: '1',
      code: 'SUP-001',
      name: 'مؤسسة الأفق التقني',
      contactPerson: 'م. طارق الحربي',
      email: 'supply@horizon-tech.com',
      phone: '0504412390',
      company: 'الأفق التقني للحاسبات',
      category: 'أجهزة وحواسيب',
      city: 'الرياض',
      balance: 4500,
      status: EntityStatus.Active,
    },
    {
      id: '2',
      code: 'SUP-002',
      name: 'شركة النخبة للشبكات',
      contactPerson: 'أ. مازن القحطاني',
      email: 'orders@elite-net.com',
      phone: '0558823104',
      company: 'النخبة للحلول الشبكية',
      category: 'معدات شبكات وسيرفرات',
      city: 'جدة',
      balance: 0,
      status: EntityStatus.Active,
    },
    {
      id: '3',
      code: 'SUP-003',
      name: 'دار التجهيزات المكتبية',
      contactPerson: 'أ. سامي الدوسري',
      email: 'sales@officehouse.com',
      phone: '0531194820',
      company: 'دار التجهيزات',
      category: 'أثاث ومستلزمات مكتبية',
      city: 'الدمام',
      balance: 1800,
      status: EntityStatus.Active,
    },
  ];

  for (const supplier of seedSuppliers) {
    await prisma.supplier.upsert({
      where: { code: supplier.code },
      update: {},
      create: supplier,
    });
  }

  // 6. Categories
  const seedCategories = [
    { id: '1', name: 'أجهزة حاسوب محمولة', description: 'حواسيب محمولة للأعمال والشركات' },
    { id: '2', name: 'شاشات وملحقات عرض', description: 'شاشات احترافية وأجهزة عرض ضوئي' },
    { id: '3', name: 'شبكات وخوادم', description: 'مقويات شبكة، سويتشات، ووحدات تخزين' },
    { id: '4', name: 'طابعات ومستلزمات مكتبية', description: 'طابعات ليزر وماسحات ضوئية وأحبار' },
  ];

  for (const category of seedCategories) {
    await prisma.category.upsert({
      where: { name: category.name },
      update: {},
      create: category,
    });
  }

  // 7. Products + Documented Opening Stock Movements
  const seedProducts = [
    {
      id: '1',
      sku: 'PRD-1001',
      name: 'لابتوب Dell Latitude 5540 للأعمال',
      categoryId: '1',
      categoryName: 'أجهزة حاسوب محمولة',
      unit: 'جهاز',
      costPrice: 3100,
      sellingPrice: 3850,
      stock: 18,
      minStock: 5,
      status: EntityStatus.Active,
    },
    {
      id: '2',
      sku: 'PRD-1002',
      name: 'شاشة احترافية UltraSharp 27 بوصة 4K',
      categoryId: '2',
      categoryName: 'شاشات وملحقات عرض',
      unit: 'قطعة',
      costPrice: 1250,
      sellingPrice: 1650,
      stock: 24,
      minStock: 6,
      status: EntityStatus.Active,
    },
    {
      id: '3',
      sku: 'PRD-1003',
      name: 'سويتش شبكات Cisco Catalyst 24-Port',
      categoryId: '3',
      categoryName: 'شبكات وخوادم',
      unit: 'جهاز',
      costPrice: 2100,
      sellingPrice: 2750,
      stock: 3,
      minStock: 5,
      status: EntityStatus.Active,
    },
    {
      id: '4',
      sku: 'PRD-1004',
      name: 'طابعة ليزر HP LaserJet Pro متعددة المهام',
      categoryId: '4',
      categoryName: 'طابعات ومستلزمات مكتبية',
      unit: 'جهاز',
      costPrice: 980,
      sellingPrice: 1350,
      stock: 4,
      minStock: 5,
      status: EntityStatus.Active,
    },
    {
      id: '5',
      sku: 'PRD-1005',
      name: 'وحدة تخزين شبكي Synology NAS DS923+',
      categoryId: '3',
      categoryName: 'شبكات وخوادم',
      unit: 'وحدة',
      costPrice: 2450,
      sellingPrice: 3200,
      stock: 9,
      minStock: 3,
      status: EntityStatus.Active,
    },
  ];

  for (const product of seedProducts) {
    const existing = await prisma.product.findUnique({ where: { sku: product.sku } });
    if (!existing) {
      await prisma.product.create({
        data: {
          ...product,
          stockMovements: {
            create: {
              productName: product.name,
              sku: product.sku,
              type: StockMovementType.OPENING,
              quantityDelta: product.stock,
              previousStock: 0,
              newStock: product.stock,
              warehouse: 'المستودع الرئيسي',
              reason: 'رصيد افتتاحي أولي للنظام',
              reference: 'INIT-SEED',
              username: 'system-seed',
            },
          },
        },
      });
    }
  }

  // 8. Invoices + Items
  const seedInvoices = [
    {
      id: '1',
      invoiceNumber: 'INV-2026-001',
      customerId: '1',
      customerName: 'أحمد محمد',
      date: '2026-11-18',
      dueDate: '2026-12-18',
      subtotal: 11000,
      discount: 500,
      taxRate: 15,
      taxAmount: 1575,
      totalAmount: 12075,
      paidAmount: 12075,
      status: InvoiceStatus.Paid,
      notes: 'تم التسليم والتركيب في مقر العميل',
      items: [
        {
          productId: '1',
          productName: 'لابتوب Dell Latitude 5540 للأعمال',
          sku: 'PRD-1001',
          quantity: 2,
          unitPrice: 3850,
          total: 7700,
        },
        {
          productId: '2',
          productName: 'شاشة احترافية UltraSharp 27 بوصة 4K',
          sku: 'PRD-1002',
          quantity: 2,
          unitPrice: 1650,
          total: 3300,
        },
      ],
    },
    {
      id: '2',
      invoiceNumber: 'INV-2026-002',
      customerId: '2',
      customerName: 'علي عبدالله',
      date: '2026-11-26',
      dueDate: '2026-12-26',
      subtotal: 6400,
      discount: 0,
      taxRate: 15,
      taxAmount: 960,
      totalAmount: 7360,
      paidAmount: 3450,
      status: InvoiceStatus.Partial,
      notes: 'دفعة أولى 3450 والمتبقي خلال 30 يوماً',
      items: [
        {
          productId: '5',
          productName: 'وحدة تخزين شبكي Synology NAS DS923+',
          sku: 'PRD-1005',
          quantity: 2,
          unitPrice: 3200,
          total: 6400,
        },
      ],
    },
    {
      id: '3',
      invoiceNumber: 'INV-2026-003',
      customerId: '4',
      customerName: 'وليد الشرعبي',
      date: '2026-12-03',
      dueDate: '2026-12-30',
      subtotal: 8250,
      discount: 250,
      taxRate: 15,
      taxAmount: 1200,
      totalAmount: 9200,
      paidAmount: 9200,
      status: InvoiceStatus.Paid,
      notes: 'توريد مشروع البنية التحتية',
      items: [
        {
          productId: '3',
          productName: 'سويتش شبكات Cisco Catalyst 24-Port',
          sku: 'PRD-1003',
          quantity: 3,
          unitPrice: 2750,
          total: 8250,
        },
      ],
    },
    {
      id: '4',
      invoiceNumber: 'INV-2026-004',
      customerId: '3',
      customerName: 'عمر صالح',
      date: '2026-12-07',
      dueDate: '2026-12-25',
      subtotal: 1350,
      discount: 50,
      taxRate: 15,
      taxAmount: 195,
      totalAmount: 1495,
      paidAmount: 0,
      status: InvoiceStatus.Pending,
      notes: 'فاتورة آجلة',
      items: [
        {
          productId: '4',
          productName: 'طابعة ليزر HP LaserJet Pro متعددة المهام',
          sku: 'PRD-1004',
          quantity: 1,
          unitPrice: 1350,
          total: 1350,
        },
      ],
    },
  ];

  for (const inv of seedInvoices) {
    const existing = await prisma.invoice.findUnique({
      where: { invoiceNumber: inv.invoiceNumber },
    });
    if (!existing) {
      const { items, ...invoiceData } = inv;
      await prisma.invoice.create({
        data: { ...invoiceData, items: { create: items } },
      });
    }
  }

  // 9. Purchases + Items
  const seedPurchases = [
    {
      id: '1',
      purchaseNumber: 'PO-2026-001',
      supplierId: '1',
      supplierName: 'مؤسسة الأفق التقني',
      date: '2026-11-10',
      subtotal: 31000,
      taxAmount: 4650,
      totalAmount: 35650,
      paidAmount: 31150,
      status: PurchaseStatus.Received,
      notes: 'تم استلام الدفعة بالكامل في المستودع الرئيسي',
      items: [
        {
          productId: '1',
          productName: 'لابتوب Dell Latitude 5540 للأعمال',
          sku: 'PRD-1001',
          quantity: 10,
          unitCost: 3100,
          total: 31000,
        },
      ],
    },
    {
      id: '2',
      purchaseNumber: 'PO-2026-002',
      supplierId: '2',
      supplierName: 'شركة النخبة للشبكات',
      date: '2026-12-02',
      subtotal: 12250,
      taxAmount: 1837.5,
      totalAmount: 14087.5,
      paidAmount: 14087.5,
      status: PurchaseStatus.Received,
      notes: 'توريد وحدات تخزين سحابية',
      items: [
        {
          productId: '5',
          productName: 'وحدة تخزين شبكي Synology NAS DS923+',
          sku: 'PRD-1005',
          quantity: 5,
          unitCost: 2450,
          total: 12250,
        },
      ],
    },
  ];

  for (const po of seedPurchases) {
    const existing = await prisma.purchase.findUnique({
      where: { purchaseNumber: po.purchaseNumber },
    });
    if (!existing) {
      const { items, ...purchaseData } = po;
      await prisma.purchase.create({
        data: { ...purchaseData, items: { create: items } },
      });
    }
  }

  // 10. Financial Transactions
  const seedTransactions = [
    {
      id: '1',
      voucherNumber: 'VCH-2026-101',
      type: TransactionType.Income,
      category: 'تحصيل فواتير مبيعات',
      amount: 12075,
      date: '2026-11-18',
      paymentMethod: 'تحويل بنكي',
      partyName: 'شركة النور للتجارة',
      reference: 'INV-2026-001',
      description: 'سداد كامل قيمة الفاتورة INV-2026-001',
    },
    {
      id: '2',
      voucherNumber: 'VCH-2026-102',
      type: TransactionType.Expense,
      category: 'إيجارات ومقرات',
      amount: 6500,
      date: '2026-12-01',
      paymentMethod: 'تحويل بنكي',
      partyName: 'إدارة برج الأعمال',
      reference: 'RENT-DEC',
      description: 'إيجار المقر الإداري والمستودع لشهر ديسمبر',
    },
    {
      id: '3',
      voucherNumber: 'VCH-2026-103',
      type: TransactionType.Income,
      category: 'تحصيل فواتير مبيعات',
      amount: 9200,
      date: '2026-12-03',
      paymentMethod: 'تحويل بنكي',
      partyName: 'ترانس داتا للأنظمة',
      reference: 'INV-2026-003',
      description: 'تحصيل فاتورة مشروع الشبكات INV-2026-003',
    },
    {
      id: '4',
      voucherNumber: 'VCH-2026-104',
      type: TransactionType.Expense,
      category: 'تشغيل وخدمات لوجستية',
      amount: 1850,
      date: '2026-12-05',
      paymentMethod: 'بطاقة / شبكة',
      partyName: 'شركة الشحن السريع',
      reference: 'SHP-994',
      description: 'مصاريف نقل وشحن بضائع العملاء',
    },
  ];

  for (const trx of seedTransactions) {
    await prisma.financialTransaction.upsert({
      where: { voucherNumber: trx.voucherNumber },
      update: {},
      create: trx,
    });
  }

  // 11. Employees
  const seedEmployees = [
    {
      id: '1',
      employeeCode: 'EMP-001',
      name: 'وليد الشرعبي',
      department: 'الإدارة العليا',
      position: 'المدير التنفيذي',
      phone: '770000001',
      email: 'waleed@aureum-erp.com',
      salary: 14500,
      joinDate: '2024-01-01',
      status: EmployeeStatus.Active,
    },
    {
      id: '2',
      employeeCode: 'EMP-002',
      name: 'خالد المنصور',
      department: 'الإدارة المالية',
      position: 'رئيس الحسابات',
      phone: '770000015',
      email: 'khaled@aureum-erp.com',
      salary: 9800,
      joinDate: '2024-06-15',
      status: EmployeeStatus.Active,
    },
    {
      id: '3',
      employeeCode: 'EMP-003',
      name: 'سارة العتيبي',
      department: 'المبيعات وتطوير الأعمال',
      position: 'مدير مبيعات الشركات',
      phone: '770000022',
      email: 'sara@aureum-erp.com',
      salary: 8500,
      joinDate: '2025-02-01',
      status: EmployeeStatus.Active,
    },
    {
      id: '4',
      employeeCode: 'EMP-004',
      name: 'ياسر القحطاني',
      department: 'المستودعات والإمداد',
      position: 'مشرف المخزون',
      phone: '770000039',
      email: 'yasser@aureum-erp.com',
      salary: 6800,
      joinDate: '2025-05-10',
      status: EmployeeStatus.OnLeave,
    },
  ];

  for (const emp of seedEmployees) {
    await prisma.employee.upsert({
      where: { employeeCode: emp.employeeCode },
      update: {},
      create: emp,
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

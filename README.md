# Aureum Mini-ERP API — الواجهة البرمجية الخلفية (NestJS + Prisma + MySQL)

![NestJS](https://img.shields.io/badge/NestJS-11-e0234e?logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2d3748?logo=prisma&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL%20%2F%20MariaDB-InnoDB-4479a1?logo=mysql&logoColor=white)
![Security](https://img.shields.io/badge/Auth-JWT%20%2B%20RBAC-b8860b)

الواجهة البرمجية الخلفية الاحترافية لنظام **Aureum Mini-ERP**، مبنية بمنهجية حديثة عبر **NestJS (TypeScript)** و**Prisma ORM** وقاعدة بيانات **MySQL / MariaDB**، ومتكاملة بالكامل مع الواجهة الأمامية:

* **مستودع الواجهة الأمامية (Angular 21):** https://github.com/waleed73325-gif/aureum-erp-angular

---

## المزايا المعمارية والأمنية

* **مصادقة حقيقية بـ `JWT` + تشفير كلمات المرور بـ `bcryptjs`** (دون إرجاع أي كلمة مرور مشفرة في الاستجابات).
* **تحكم صارم في الصلاحيات (`RBAC`) على مستوى الخادم** عبر `JwtAuthGuard` و`RolesGuard` للأدوار الأربعة:
  * `مدير النظام` (`ADMIN`)
  * `محاسب مالي` (`ACCOUNTANT`)
  * `مسؤول مبيعات` (`SALES`) — مع إخفاء `costPrice` برمجياً من الخادم
  * `أمين مخزن` (`WAREHOUSE`)
* **معاملات ذرية (`ACID Transactions`) عبر `prisma.$transaction`**:
  * **إصدار فاتورة مبيعات**: التحقق من توفر المخزون + خصم الكميات + تحديث ذمة العميل + إصدار سند قبض في الخزينة ككتلة واحدة.
  * **حذف فاتورة أو أمر شراء**: عكس كامل لأرصدة المخزون والذمم والسندات المرتبطة.
  * **أوامر الشراء والاستلام**: تغذية المخزون وتحديث سعر التكلفة وإثبات ذمة المورد وسند الصرف تلقائياً.
* **دقة مالية كاملة**: استخدام النوع `DECIMAL(18, 2)` لجميع الأرصدة والضرائب والمبالغ مع ترميز `utf8mb4_unicode_ci`.
* **حماية شاملة وتوثيق تفاعلي**: سجل مراقبة (`AuditLog`)، فلتر موحّد لأخطاء Prisma، `Helmet`، `CORS`، `Rate Limiting`، وتوثيق **Swagger UI** على `/api/docs`.

---

## هيكلة المشروع

```text
prisma/
├── migrations/                 # ترحيلات قاعدة البيانات (MySQL InnoDB)
├── schema.prisma               # مخطط الجداول الـ 13 والعلاقات
└── seed.ts                     # بذر البيانات الأولية والحسابات التجريبية
src/
├── main.ts                     # الإقلاع، Global Prefix (/api)، CORS، Helmet، Swagger
├── app.module.ts               # الوحدة الجذرية والحراس العامون (Throttler, JWT, Roles)
├── prisma/                     # خدمة Prisma العامة
├── common/                     # Constants, Decorators, Guards, Filters, Utils
└── modules/                    # 12 وحدة: auth, audit, settings, users, customers, suppliers,
                                # categories, products, invoices, purchases, transactions, employees
```

---

## التشغيل السريع (XAMPP / MySQL)

1. تأكد من تشغيل خدمة **MySQL** (مثلاً عبر **XAMPP** على المنفذ `3306`) وإنشاء القاعدة:
   ```sql
   CREATE DATABASE IF NOT EXISTS aureum_erp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. انسخ ملف البيئة `.env.example` إلى `.env` وعدّل بيانات الاتصال عند الحاجة:
   ```env
   DATABASE_URL="mysql://root:@127.0.0.1:3306/aureum_erp"
   PORT=3000
   JWT_SECRET="change-this-secret-in-production"
   JWT_EXPIRES_IN="12h"
   CORS_ORIGIN="http://localhost:4200"
   ```
3. تثبيت الحزم وبناء الجداول وبذر البيانات الأولية:
   ```bash
   npm install
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
4. تشغيل الخادم في وضع التطوير:
   ```bash
   npm run start:dev
   ```
5. روابط الفحص والتوثيق:
   * **Swagger UI:** `http://localhost:3000/api/docs`
   * **Health Check:** `http://localhost:3000/api/health`

---

## الحسابات الافتراضية للتجربة (`123456`)

| اسم المستخدم | الدور الوظيفي |
| :--- | :--- |
| `admin` | مدير النظام |
| `accountant` | محاسب مالي |
| `sales` | مسؤول مبيعات |
| `warehouse` | أمين مخزن |

---

## أوامر الصيانة والاختبار

| الأمر | الوظيفة |
| :--- | :--- |
| `npm run lint` | فحص الأنواع (`tsc --noEmit`) |
| `npm run build` | بناء النسخة الإنتاجية (`dist/`) |
| `npm test` | تشغيل اختبارات الوحدة (`Jest`) |
| `npm run format` | تنسيق الكود بواسطة `Prettier` |
| `npm run db:seed` | بذر البيانات المرجعية في MySQL |

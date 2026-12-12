# Aureum Mini-ERP API (NestJS + Prisma + MySQL)

الواجهة البرمجية الخلفية الاحترافية لنظام **Aureum Mini-ERP**، مبنية بمنهجية حديثة عبر **NestJS (TypeScript)** و**Prisma ORM** وقاعدة بيانات **MySQL / MariaDB (XAMPP)**.

---

## المزايا المعمارية والأمنية

* **مصادقة حقيقية بـ `JWT` + تشفير كلمات المرور بـ `bcryptjs`**.
* **تحكم صارم في الصلاحيات (`RBAC`) على مستوى الخادم** عبر `JwtAuthGuard` و`RolesGuard` للأدوار الأربعة:
  * `مدير النظام` (`ADMIN`)
  * `محاسب مالي` (`ACCOUNTANT`)
  * `مسؤول مبيعات` (`SALES`) — مع إخفاء `costPrice` برمجياً من الخادم
  * `أمين مخزن` (`WAREHOUSE`)
* **معاملات ذرية (`ACID Transactions`) عبر `prisma.\$transaction`**:
  * **إصدار فاتورة مبيعات**: التحقق من توفر المخزون + خصم الكميات + تحديث ذمة العميل + إصدار سند قبض في الخزينة كعملية واحدة ذرية.
  * **حذف فاتورة أو أمر شراء**: عكس كامل لأرصدة المخزون والذمم والسندات المرتبطة.
  * **أوامر الشراء والاستلام**: تغذية المخزون وتحديث متوسط/سعر التكلفة وإثبات ذمة المورد وسند الصرف تلقائياً.
* **دقة مالية كاملة**: استخدام النوع `DECIMAL(18, 2)` لجميع الأرصدة والضرائب والمبالغ مع ترميز `utf8mb4_unicode_ci`.
* **سجل مراقبة (`AuditLog`)**، وفلتر موحّد لأخطاء Prisma، وحماية `Helmet` و`CORS` و`Rate Limiting`، وتوثيق `Swagger UI` على `/api/docs`.

---

## التشغيل السريع مع XAMPP MySQL

1. تأكد من تشغيل خدمة **MySQL** في لوحة تحكم **XAMPP** (على المنفذ `3306`).
2. أنشئ قاعدة البيانات (أو نفّذ من الطرفية):
   ```sql
   CREATE DATABASE IF NOT EXISTS aureum_erp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. اضبط ملف `.env` (جاهز للعمل افتراضياً مع XAMPP `root` بدون كلمة مرور):
   ```env
   DATABASE_URL="mysql://root:@127.0.0.1:3306/aureum_erp"
   PORT=3000
   JWT_SECRET="aureum-erp-super-secret-change-in-production-2026"
   JWT_EXPIRES_IN="12h"
   CORS_ORIGIN="http://localhost:4200"
   ```
4. تثبيت الحزم وبناء الجداول وبذر البيانات الأولية:
   ```bash
   npm install
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
5. تشغيل الخادم في وضع التطوير:
   ```bash
   npm run start:dev
   ```
6. تصفح التوثيق التفاعلي (Swagger):
   * `http://localhost:3000/api/docs`
   * فحص الحالة: `http://localhost:3000/api/health`

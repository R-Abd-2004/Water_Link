# WaterLink - Full Stack Local

نموذج محلي لمتابعة نقاط ومواعيد توزيع المياه، مبني على نسخة WaterLink v9 الأصلية.
جميع السجلات الـ60 افتراضية، ولا تمثل نقاط توزيع مؤكدة. لا تدخل بيانات شخصية حقيقية.

## الملفات

- `public/`: Frontend (HTML, CSS, JavaScript, Service Worker).
- `server.js`: Backend (Node.js + Express، REST API، تسجيل الدخول والجلسات).
- `db.js`: الاتصال بقاعدة بيانات PostgreSQL.
- `validation.js`: التحقق من البيانات.
- `database/`: جداول SQL وتهيئة قاعدة البيانات والبيانات التجريبية.
- `test/`: اختبارات محلية.
- `package.json` و`package-lock.json`: المكتبات والأوامر.
- `.env.example`: نموذج إعدادات محلية.

## التشغيل المحلي

1. ثبّت Node.js (الإصدار 22 أو 24) مع npm وPostgreSQL (يفضل 16–18).
2. شغّل PostgreSQL وأنشئ قاعدة بيانات فارغة باسم waterlink (مثلاً باستخدام pgAdmin أو SQL: CREATE DATABASE waterlink;).
3. افتح terminal داخل مجلد المشروع ثم نفذ:
   ```sh
   npm ci
   ```
4. انسخ .env.example إلى .env:
   - Windows PowerShell: `Copy-Item .env.example .env`
   - macOS/Linux: `cp .env.example .env`
5. افتح .env وعدّل DATABASE_URL ليتوافق مع اسم المستخدم وكلمة مرور PostgreSQL. إذا كانت كلمة المرور تحتوي على رموز خاصة، استخدم ترميز URL لها.
6. أنشئ قيمة SESSION_SECRET عشوائية بالأمر:
   ```sh
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
   ألصق الناتج في SESSION_SECRET داخل .env.
7. اختر ADMIN_PASSWORD قوية لا تقل عن 12 حرفًا ولا تتجاوز 72 بايت UTF-8. اترك NODE_ENV=development وPORT=3000.
8. ابدأ الخادم:
   ```sh
   npm start
   ```
   ينشئ الخادم الجداول وحساب المشرف والبيانات التجريبية تلقائيًا عند أول تشغيل.
9. افتح http://localhost:3000 في المتصفح. سجل دخول المشرف باستخدام ADMIN_PASSWORD التي اخترتها.
10. للتحقق من اتصال الخادم بقاعدة البيانات، افتح http://localhost:3000/api/health.

لا تفتح index.html مباشرة ولا تستخدم Live Server؛ Express يقدم الواجهة والـAPI معًا.
لا تشارك .env أو كلمات المرور. بعد التهيئة الأولى، تغيير ADMIN_PASSWORD داخل .env لا يغير كلمة مرور المشرف المحفوظة، استخدم إعدادات لوحة المشرف.

## REST API

| Method | Path | Access |
|---|---|---|
| GET | /api/points | Public |
| POST | /api/points | Admin |
| PUT | /api/points/:id | Admin |
| DELETE | /api/points/:id | Admin |
| POST | /api/login | Public (rate limited) |
| POST | /api/logout | Session |
| GET | /api/me | Admin |
| POST | /api/change-password | Admin |
| GET | /api/health | Public |

## الاختبار

`npm test` يشغّل اختبارات التحقق؛ اختبار PostgreSQL يتطلب TEST_DATABASE_URL يشير إلى قاعدة اختبار جديدة وفارغة منفصلة، مثل waterlink_test. لا تستخدم قاعدة تشغيل الموقع في الاختبارات.

## النطاق

هذه نسخة تشغيل محلي فقط. حذفت ملفات النشر على Render وGitHub Actions وفحص الميزانية المرتبط بالنشر، وعدلت النصوص التي تشير للسحابة. بقيت قاعدة PostgreSQL وعمليات CRUD والمصادقة والتخزين المؤقت والواجهة الأصلية. لا تتضمن هذه النسخة نشرًا سحابيًا أو HTTPS عامًا أو مراقبة سحابية فعلية. يعتمد التشغيل الأول على توفر Node.js وPostgreSQL وإمكانية تثبيت المكتبات.

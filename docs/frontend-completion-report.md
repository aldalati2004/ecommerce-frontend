# تقرير ربط واجهة المتجر

مرجع البداية للفرونت `4c60bcc656d4fafe4ce35cb4f2ddc76ecc5ddf63`. مرجع عقود Laravel `3bc8698cd7db837bff0499f719ee503c805132d5`. فرع العمل `codex/frontend-completion-f1-f7`.

## البنية

استدعاءات Laravel من سيرفر Next.js عبر `src/shared/api/laravel.ts`. يرسل العميل ترويسات السياق واللغة والعملة عند توفرها، ويطلب بيانات المستخدم من دون تخزين مشترك. التوكن في كوكي HTTP-only ومسارها حسب مساحة العمل. افتراض الاحتفاظ بالكوكي 24 ساعة للزبون و12 ساعة للموظفين، ويتحقق Laravel من مدة صلاحية التوكن الفعلية عند كل طلب. يحافظ تسجيل الدخول على `Token` ومساحة العمل التي يختارها Laravel.

عند `401` من طلب محمي، ينقل Next.js الطلب إلى معالج تنظيف ضمن مسار الكوكي نفسها. يحمل الرابط إثباتاً قصير العمر مرتبطاً بالكوكي والوجهة الآمنة. أخطاء `403` تبقي الجلسة، وتأكيد البريد له تدفقه الخاص. `Retry-After` يوقف أزرار المصادقة للفترة التي يعيدها السيرفر. تغييرات كلمة المرور والصلاحيات تُخضع الجلسات لإعادة تسجيل الدخول عندما يرفض Laravel التوكن السابق.

الأسماء والبريد والهاتف والعناوين في مساحة الزبون الحالية. الفاتورة والدفعات والإشعارات تبقى ضمن الفرع المختار. تستخدم السلة إجماليات Laravel بعد كل تعديل، ويستخدم الشراء قيمة عشرية من عرض السعر. عند غموض نتيجة إنشاء الطلب تعرض الواجهة روابط مراجعة الطلبات والسلة. تستعمل لوحة الإدارة دليل الوحدات الحالي ونطاقات الحساب الفعلية. يعتمد التحصيل اليدوي على المبلغ والعملة اللذين يدخلهما الموظف المخوّل.

| المرحلة | الملفات الأساسية | التحقق |
| --- | --- | --- |
| F0 | `scripts/api-coverage.mjs`، `docs/frontend-api-coverage.md` | جرد 159 عملية من العقود المعتمدة ودليل الربط، مع تمييز دليل التشغيل لكل عملية |
| F1 | `src/shared/api/`، `src/features/auth/`، معالجات `session-expired`، قارئات جلسات اللوحة | ترويسات الطلب، الأخطاء، مدة الكوكي، انتهاء التوكن ومسار حذفه، دخول الأدوار والتحقق والاسترداد |
| F2 | `src/features/account/`، صفحات حساب الزبون والمالك | البيانات الشخصية وكلمات المرور والعناوين وإغلاق حساب الزبون |
| F3 | `src/features/cart/`، صفحة السلة و`src/features/checkout/actions.ts` | معرّفات العنصر والصنف، إعادة تحميل الإجمالي، عرض السعر والتعارض عند تغيره |
| F4 | `src/features/checkout/order-*.tsx` و`order-actions.ts` | إلغاء طلب مؤهّل، الشحن، عنوان الطلب، المرتجع وتسجيل الاسترداد |
| F5 | `src/features/account/ledger.tsx`، التفاصيل والإشعارات ومسار الفاتورة | كاش وشام كاش ودفعة يدوية قديمة، سجل الدفع، فاتورة مؤكدة، وإشعارات الفرع |
| F6 | `src/features/panel/operations-*` و`operation-detail.ts` | مسارات الأدوار، حدود المتجر والفرع، تفاصيل السلة والتحصيل وفق صلاحيات Laravel |
| F7 | `tests/`، `playwright.config.ts`، `.github/workflows/frontend.yml` | Vitest وChromium وبناء Next.js وتوثيق تشغيل بيئة Laravel المعزولة |

إجراءات إعادة الاختبارات في [دليل الاختبار](frontend-testing.md). حالات الـAPI الفعلية في [مصفوفة تغطية الفرونت](frontend-api-coverage.md).

## التغطية التشغيلية

تضم المصفوفة 159 عملية. فيها 47 عملية لها دليل تشغيل، و94 لها ربط معروف من فحص الكود وتحتاج تغطية تشغيلية أوسع، و18 لا تحتاج واجهة مستقلة. اكتمل ربط تسع عمليات غائبة سابقاً وست عمليات كانت مرتبطة جزئياً. مسارات الأصناف العامة البديلة تغطيها شاشة تفاصيل المنتج الحالية.

شمل اختبار الأدوار دخول المالك ومدير المتجر ومدير الفرع والكاشير والمحاسب والزبون. اختُبرت حدود متجر المدير وفرع الموظف عبر ردود Laravel، وإبطال جلسة موظف بعد نقله، وتفاصيل السلة للمالك، والتحصيل وفواتيره. فتح المالك دليل المتاجر وفروع متجر ثانٍ والموظفين والمستخدمين. ظهرت بيانات المنتج والمخزون للمدير، والفاتورة الفعلية للمحاسب مع رفض محاولة تأكيده للدفع. اختُبر الشحن بواسطة مدير الفرع، وتسجيل الاسترداد في طلب مؤهّل، ورفض زبون يحاول قراءة طلب حساب آخر.

الشيفرة المضافة تعمل على PostgreSQL المعزول بالبيانات الاصطناعية. تأكيد البريد واسترداده استخدما بريد Laravel المعزول. إرسال SMS وتشغيل الخدمات الخارجية وتجربة كل توليفة للفلترة والصلاحيات ليست ضمن الأدلة التشغيلية الحالية. لم يظهر في المسارات الناجحة خلل يتطلب تعديل Laravel.

## نتائج التحقق المحلي

Node.js 26.13.1 وnpm 11.20.0 وPHP 8.5.12 وPostgreSQL 18.7. الباك نسخة مؤقتة من المرجع المعتمد، والسيرفر وقاعدة البيانات على loopback. تفاصيل التهيئة في دليل الاختبار.

| الفحص | النتيجة |
| --- | --- |
| `npm ci` | نجح ونشر npm نتيجة صفر ثغرات. ظهرت تحذيرات توافق peer dependencies الخاصة بـ ESLint التي كانت موجودة قبل التعديل |
| `npm run lint -- --max-warnings 0` | نجح بصفر تحذيرات من ESLint |
| `npm run typecheck` | نجح |
| `npm run build` | نجح بناء الإنتاج على Next.js 16.5.0 |
| `npm run test:unit` | نجح 23 اختبار وحدة و6 اختبارات تكامل لعميل HTTP مع fetch محاكى. صفر فشل أو تخطٍ |
| `npm run test:e2e -- --output test-results/handoff-final` | نجح 16 اختبار Chromium في 2.4 دقيقة باستخدام بناء الإنتاج. منها 10 مع Laravel وقاعدة PostgreSQL 18.7 معزولة، و3 لأخطاء الشبكة والخدمة، و3 للمقاسات 360 و768 و1440 بكسل. صفر فشل أو تخطٍ |
| `git -c core.safecrlf=false diff --check` | نجح |

تحقق اختبار المهلة من أن Laravel أنشأ الطلب مرة واحدة مع بقاء نتيجة الإرسال غامضة للواجهة. اختُبرت استجابة `503` من دون إظهار تفاصيل داخلية، واستجابة `429` مع `Retry-After`.

## مراجعة لقطتي الفاتورة والكاشير قبل التسليم

- **الفاتورة.** `GET /api/invoices/{id}` يعيد معرّف الطلب وتفاصيله الأساسية من `InvoiceController::show`. تستعمل صفحة الفاتورة هذا المعرّف لطلب `GET /api/my-orders/{id}`، حيث يحمّل `SaleOrdersController::show` السطور في `sale_order_items`. يخزّن Laravel `unit_price` بالعملة الأساسية و`unit_price_local` بالعملة المحلية للقطعة الواحدة. أكد اختبار المتصفح أن الـAPI يعيد الكمية `2` وسعر القطعة `12.50 USD` والشحن `5.00 USD` والإجمالي `30.00 USD`. يعرض `OrderReceipt` سعر القطعة وتسميته والمجموع الفرعي `25.00 USD` من ضرب عشري دقيق. يستخدم إجمالي الطلب والشحن القيم المحفوظة من Laravel. على الطلبات بعملة أخرى، قد يختلف تجميع السطور المحوّلة قليلاً بسبب تقريب سعر القطعة قبل الضرب في حين يحوّل Laravel إجمالي الطلب دفعة واحدة.
- **الكاشير.** التقط الاختبار السابق الصورة عند ظهور عنصر `main`، بينما كان `Suspense` في `operations.tsx` يعرض `Loading section…`. انتظر الاختبار المحدّث على `/panel/staff` حتى ظهر جدول `GET /api/payments` وفيه سجل الطلب التجريبي ومبلغه `30.00 USD`، وتحقق من اختفاء عبارة التحميل قبل التصوير. فتح السجل من الجدول ونجح تأكيد التحصيل وتحقّق صدور الفاتورة. حالة التحميل كانت مؤقتة ضمن بيئة الاختبار، لذلك اقتصر تغيير مسار الكاشير على الاختبار واللقطة.
- **الاختبار المركّز.** نجح `npm run test:e2e -- --grep 'real cash, Sham Cash and permitted legacy collection' --output test-results/handoff-focused` باختبار واحد. تحقق `tests/unit/commerce.test.ts` أيضاً من ضرب الكمية مع الكسور العشرية. لقطتا [فاتورة الهاتف](../test-results/handoff-final/laravel-real-cash-Sham-Cas-ace82-pose-authoritative-invoices/invoice-mobile.png) و[دفعات الكاشير بعد التحميل](../test-results/handoff-final/laravel-real-cash-Sham-Cas-ace82-pose-authoritative-invoices/cashier-payments-loaded.png) من التشغيل النهائي على بناء الإنتاج مع PostgreSQL المعزول.
- **حد محاولات الدخول أثناء الاختبار.** نجحت ملاحظتا التسليم في تشغيلَي الانحدار الأولين. أعاد Laravel `429` في الفحص الأخير فيهما قبل الوصول إلى تحقق الصلاحية، فكانت النتيجة `15 passed / 1 failed` في كل تشغيل. يستخدم فحص منع الزبون من تعديل كلمة مرور حساب آخر الآن توكن Sanctum صادراً من تجهيزات حساب الاختبار الحالية. تبقى محاولات الدخول الفعلية واختبارات `429` منفصلة في المجموعة نفسها. صلاحيات Laravel وحد المحاولات كما هما.

## متابعة PR #1

- سجّل تشغيل الدفع وتشغيل طلب الدمج للـcommit `5e615f4` الخطأ `TS2304` على `RouteContext` في مسار QR، وتوقّف `npm run typecheck` عند رمز الخروج 2. كانت أنواع مسارات Next.js موجودة بعد البناء المحلي في التحقق السابق. تظهر التفاصيل في [تعليقات فحص الـPR](https://github.com/aldalati2004/ecommerce-frontend/pull/1/checks) و[تشغيل الدفع](https://github.com/aldalati2004/ecommerce-frontend/actions/runs/48870955930) و[تشغيل طلب الدمج](https://github.com/aldalati2004/ecommerce-frontend/actions/runs/48871863006). السجل الكامل يطلب تسجيل الدخول.
- أصبح `npm run typecheck` ينفّذ `next typegen && tsc --noEmit`. يستدعي CI السكربت نفسه قبل البناء. يستخدم زر فلاتر الدفعات في لوحة الموظفين ترجمة اللوحة الحالية، ويغطي اختبار Playwright تسمية الزر بالإنجليزية والعربية بعد تغيير اللغة من القائمة.
- أُعيد إنتاج `TS2304` عبر `npm run typecheck -- --incremental false` على نسخة مؤقتة من `5e615f4` بعد `npm ci` وقبل توليد `.next/types`. بعد نسخ الإصلاح إلى النسخة نفسها نجح `npm run lint -- --max-warnings 0` ونجح `npm run typecheck` قبل أي بناء مع توليد أنواع المسارات. نجح `npm run test:unit` بنتيجة 29 اختباراً ونجح `npm run build` على Next.js 16.5.0.
- نجح `npm run test:e2e:smoke -- --output test-results/pr1-smoke` بنتيجة 3 اختبارات. نجح `npm run test:e2e -- --grep 'real staff Payments filter button follows the selected language' --output test-results/pr1-payments-locale` بنتيجة اختبار واحد مع Laravel وPostgreSQL المعزولين. تحقق الاختبار من ظهور `Apply filters` بالإنجليزية و`تطبيق الفلاتر` بعد اختيار العربية. يعتمد هذا الاختبار المركّز على Laravel، وتستمر فحوص CI العامة بالعمل بدون باك.
- بقي تحذير GitHub Actions الخاص بإصدارات `actions/checkout@v4` و`actions/setup-node@v4` منفصلاً عن فشل TypeScript. الإصلاح محلي ولم يُشغّل GitHub Actions عليه بعد.

## حدود التحقق قبل الإنتاج

تسليم البريد وSMS عبر الخدمات الخارجية وإعدادات HTTPS والخدمات المالية الحقيقية تحتاج تحققاً مستقلاً في بيئة staging. تستدعي بعض الفروع اختبارات متصفح إضافية، منها الاستدعاء المباشر لكل Server Action محمي، وحالات فشل حذف العنوان والحساب، وتعارض المخزون عملياً، وإرسال نموذج شام كاش والدفعات القديمة من لوحة الموظف؛ اختُبر تأكيدها عبر مسار Laravel المعزول وشوهد أثره على شاشة الزبون. تحقق الدفع اليدوي وحالاته في الاختبار عبر Laravel ببيانات اصطناعية. تشغيل تجربة Laravel على CI يحتاج إتاحة مرجعه المعتمد وقاعدة اختبار منفصلة.

## الملفات المعدلة والمضافة

- `.github/workflows/frontend.yml`
- `.gitignore`
- `docs/frontend-api-coverage.md`
- `docs/frontend-api-verified.json`
- `docs/frontend-completion-report.md`
- `docs/frontend-testing.md`
- `next.config.ts`
- `package-lock.json`
- `package.json`
- `playwright.config.ts`
- `scripts/api-coverage.mjs`
- `src/app/checkout.css`
- `src/app/customer-account.css`
- `src/app/panel/owner/account/page.tsx`
- `src/app/panel/owner/session-expired/route.ts`
- `src/app/panel/session-expired/route.ts`
- `src/app/panel/staff/session-expired/route.ts`
- `src/app/shop-commerce.css`
- `src/app/shop/[storeSlug]/account/page.tsx`
- `src/app/shop/[storeSlug]/cart/page.tsx`
- `src/app/shop/[storeSlug]/checkout/page.tsx`
- `src/app/shop/[storeSlug]/invoices/[invoiceId]/page.tsx`
- `src/app/shop/[storeSlug]/orders/[orderId]/page.tsx`
- `src/app/shop/[storeSlug]/orders/page.tsx`
- `src/app/shop/session-expired/route.ts`
- `src/features/account/actions.ts`
- `src/features/account/data.ts`
- `src/features/account/forms.tsx`
- `src/features/account/ledger.tsx`
- `src/features/account/navigation.ts`
- `src/features/account/notification-controls.tsx`
- `src/features/auth/actions.ts`
- `src/features/auth/auth-form.tsx`
- `src/features/auth/auth-screen.tsx`
- `src/features/auth/password-reset-actions.ts`
- `src/features/auth/session-expired.ts`
- `src/features/auth/session.ts`
- `src/features/auth/use-retry-delay.ts`
- `src/features/cart/actions.ts`
- `src/features/cart/api.ts`
- `src/features/cart/cart-controls.tsx`
- `src/features/cart/mutations.ts`
- `src/features/checkout/actions.ts`
- `src/features/checkout/checkout-form.tsx`
- `src/features/checkout/copy.ts`
- `src/features/checkout/decimal.ts`
- `src/features/checkout/order-actions.ts`
- `src/features/checkout/order-controls.tsx`
- `src/features/checkout/order-eligibility.ts`
- `src/features/checkout/order-receipt.tsx`
- `src/features/checkout/order-types.ts`
- `src/features/checkout/types.ts`
- `src/features/panel/actions.ts`
- `src/features/panel/commerce-overview.tsx`
- `src/features/panel/operation-detail.ts`
- `src/features/panel/operations-actions.ts`
- `src/features/panel/operations-context.ts`
- `src/features/panel/operations-registry.ts`
- `src/features/panel/operations.tsx`
- `src/features/panel/owner-actions.ts`
- `src/features/panel/owner-forms.tsx`
- `src/features/panel/owner-session.ts`
- `src/features/panel/product-specifications.tsx`
- `src/features/panel/session.ts`
- `src/features/store-context/navigation.ts`
- `src/shared/api/http-error.ts`
- `src/shared/api/laravel.ts`
- `src/shared/layout/customer-account-drawer.tsx`
- `src/shared/layout/shop-header.tsx`
- `tests/e2e/faults.spec.ts`
- `tests/e2e/laravel.spec.ts`
- `tests/e2e/smoke.spec.ts`
- `tests/fixtures/laravel-fault-proxy.mjs`
- `tests/fixtures/laravel.php`
- `tests/fixtures/start-backend.ps1`
- `tests/unit/api.test.ts`
- `tests/unit/commerce.test.ts`
- `tests/unit/server-only.ts`
- `vitest.config.mts`

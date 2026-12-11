# تحویل کار پیکو برای ادامه از سیستم خانه

به‌روزرسانی ۱۱ دسامبر ۲۰۲۶، اصلاح نسخهٔ کاندید ۱.۱.۱ و تست مانیتورینگ محلی.

## مخزن‌ها و برنچ‌ها

| بخش | مخزن و برنچ | نقطهٔ ادامه |
|---|---|---|
| افزونه | [price-finder-extension](https://github.com/hossienkordipour-cmd/price-finder-extension/tree/codex/week-1-stable) · `codex/week-1-stable` | آخرین کامیت همان برنچ که این گزارش را هم دارد. نسخهٔ کاندید ۱.۱.۱ است. |
| بک‌اند و پنل ادمین | [piqo-api](https://github.com/hossienkordipour-cmd/piqo-api/tree/codex/week-1-stable) · `codex/week-1-stable` | کامیت `4767e11` |
| سایت پیکو | [piqo-landing](https://github.com/hossienkordipour-cmd/piqo-landing/tree/codex/landing-design-system-preview) · `codex/landing-design-system-preview` | کامیت `ff4d424`، شامل متن به‌روز حریم خصوصی |

اگر مخزن‌ها از قبل روی سیستم خانه هستند، روی برنچ‌های جدول `git pull --ff-only` بزن. برای نصب از ابتدا، این سه دستور را در پوشهٔ والد دلخواه اجرا کن. پوشه‌های موجود با همین نام را دوباره کلون نکن.

```powershell
git clone -b codex/week-1-stable https://github.com/hossienkordipour-cmd/price-finder-extension.git
git clone -b codex/week-1-stable https://github.com/hossienkordipour-cmd/piqo-api.git
git clone -b codex/landing-design-system-preview https://github.com/hossienkordipour-cmd/piqo-landing.git
```

## چه کارهایی تکمیل شده‌اند

- نظرسنجی از جست‌وجوی سوم و پس از کلیک روی پیشنهاد یا ۸ ثانیه نمایش نتیجه، با احتمال ۲۵٪ و سقف یک نمایش در ۷ روز وارد جریان می‌شود. نتیجهٔ خالی هم در نمونه‌گیری لحاظ می‌شود. رأی مثبت مستقیم ثبت می‌شود و دلیل رأی منفی اختیاری است.
- لودینگ و رسیدن تدریجی پیشنهادها روی دسکتاپ و باتم‌شیت موبایل بررسی شدند. حالت خالی، خطا، تغییر سریع محصول و نمایش ثابت در تنظیم کاهش حرکت تست شدند.
- گزارش «از نمایش نتیجه تا کلیک» در نمای کلی و «نرخ پاسخ نظرسنجی» در بخش نظر کاربران اضافه شد. بک‌اند و پنل روی [دامنهٔ اصلی مانیتورینگ](https://monitor.piqoo.ir/) با انتشار `20261209-analytics-04` بالا هستند. پاسخ API و بیلد پنل از بیرون سرور تأیید شدند.
- در [هفتهٔ سوم Notion](https://app.notion.com/p/411ed2c7973781bca7d9dbcfa29f2553)، T11، T12 و T13 وضعیت **Done** دارند. در آزمون زنده، قیمت پایه در دیجی‌کالا، تکنولایف و دیوار با صفحهٔ محصول هم‌خوان بود. مقصد گوشی‌شاپ قیمت و مدل پیشنهادی را تأیید کرد. دو مقصد باسلام HTTP 403 دادند و قیمت آن دو پیشنهاد قابل تأیید نبود.
- نسخهٔ کاندید ۱.۱.۱ در پروفایل تمیز Chrome روی دسکتاپ و موبایل تست شد. تست‌ها قیمت منتخب، تغییر رنگ روی همان صفحه، نبود قیمت، کالای ناموجود، نمایش پیشنهاد و ثبت رویداد کلیک را پوشش دادند. دادهٔ آزمایشی به محیط اصلی فرستاده نشد.

- قیمت محصول دیجی‌کالا در کارت اصلی از صفحهٔ محصول خوانده می‌شود، عکس کارت‌های گرید کامل نمایش داده می‌شود و لینک افیلیت هر پیشنهاد دیجی‌کالا با شناسهٔ همان محصول تطبیق داده می‌شود. [ZIP کاندید ۱.۱.۱](../exports/piqo-1.1.1.zip) برای ادامهٔ QA در دسترس است. ارسال برای گوگل هنوز باقی مانده.
- در تست زنده با PIQO DEV ۱.۱.۱ روی GS7، شروع و پایان جست‌وجو، نمایش نتایج و کلیک روی پیشنهاد ترب با شناسهٔ `fe42ec10` در مانیتورینگ محلی ثبت شدند.

## اجرای محلی و بازسازی بسته

Node.js 22 یا بالاتر و Chrome لازم‌اند. برای نصب وابستگی‌ها در هر مخزن `npm ci` اجرا کن. پنل در پوشهٔ `admin` بک‌اند وابستگی‌های جداگانه دارد و آنجا هم `npm ci` لازم است.

- از ریشهٔ بک‌اند، `npm run dev:monitoring` را اجرا کن. API محلی روی پورت ۳۰۰۰ و پنل محلی روی پورت ۵۱۷۳ است. اجرای محلی فایل رمز مالک را در مسیر `.local/owner-password.txt` همان مخزن نگه می‌دارد.
- برای تست افزونه با پنل محلی، از ریشهٔ افزونه `npm run build:dev` را اجرا و `dist/dev` را با **Load unpacked** در Chrome بارگذاری کن. ارسال مانیتورینگ این بیلد به API محلی است.
- برای تست مرورگری نظرسنجی، اگر سه مخزن را کنار هم کلون کرده‌ای، از ریشهٔ افزونه در PowerShell اجرا کن:

```powershell
$env:PIQO_BACKEND_DIR = (Resolve-Path ../piqo-api).Path
npm run test:monitoring
npm run test:price-reports
npm run test:survey-ui
```

- بستهٔ انتشار و خروجی‌های `dist` را روی هر سیستم از روی سورس بساز. برای ZIP با فایل `manifest.json` در ریشه و آزمون همان بسته، از ریشهٔ افزونه اجرا کن:

```powershell
npm run build:release
$releaseFiles = Get-ChildItem dist/release -Name
tar -a -cf dist/piqo-1.1.1.zip -C dist/release @releaseFiles
node scripts/test-price-extension-e2e.mjs --archive=dist/piqo-1.1.1.zip
node scripts/test-price-extension-e2e.mjs --archive=dist/piqo-1.1.1.zip --mobile
```

## موارد باز

1. **T09 · Contact Page.** دکمهٔ پشتیبانی به `/contact` وصل است. تکمیل و انتشار خود صفحه باقی مانده و در آخرین بررسی مسیر عمومی صفحهٔ اصلی را برمی‌گرداند.
2. **T14 · Store Preparation.** متن به‌روز حریم خصوصی در برنچ سایت آماده است و بیلد محلی آن با `npm run build -- --webpack` پاس شد. متن عمومی و اظهارنامهٔ **Privacy practices** باید قبل از ارسال نسخهٔ جدید به‌روز و تطبیق داده شوند.
3. **T15 · Final QA & Submission.** QA نسخهٔ کاندید انجام شد. بعد از هر تغییر در کد اجرایی، ZIP نهایی را دوباره بساز و تست کن. به درخواست مالک محصول، ارسال نسخهٔ افزونه برای بررسی گوگل بعد از اتمام سایکل‌ها و به‌صورت یکجا انجام می‌شود. نسخهٔ عمومی Chrome Web Store تا این بررسی ۱.۱.۰ بود.

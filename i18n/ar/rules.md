# Rules for Modern Standard Arabic

The readers are engineers and IT operations teams.

## Style

- Write clear, direct technical Arabic. Address the reader with the masculine singular imperative: "انقر", "افتح", "عيّن".
- A heading is a verbal noun or a noun phrase: "Run it" is "تشغيل سير العمل", "Requirements" is "المتطلبات".
- Use the digits 0-9 and the punctuation ، ؛ ؟. End a sentence with a period.
- Keep product names, commands, and file names in Latin letters.
- Leave a space between Arabic words and code or Latin words, also after the prefixes of a noun: "باستخدام `dagu start`".

## Terms

- workflow: سير العمل, plural سير العمل or مسارات العمل. step: خطوة. run (noun): تشغيل, plural عمليات التشغيل. run history: سجل التشغيل. worker: عامل, plural عمّال.
- run (verb): شغّل. scheduler: المجدول. schedule: جدول, جدولة. queue: قائمة انتظار. trigger: مشغّل, تشغيل.
- retry: إعادة المحاولة. approval: موافقة. approve: الموافقة على. reject: رفض. human task: مهمة بشرية.
- secret: سر, plural أسرار. status: حالة. exit code: رمز الخروج. log: سجل. output: مخرجات. artifact: ملف ناتج.
- server: خادم. container: حاوية. user: مستخدم. parameter: معلمة. default: افتراضي. directory: دليل. folder: مجلد. environment variable: متغير بيئة. binary: ملف تنفيذي.
- alert: تنبيه. notification: إشعار. plan (what a customer buys): خطة. license: ترخيص.
- coding agent: وكيل برمجة. model: نموذج. prompt: موجّه.

## Examples

- "`depends` makes `step_2` start only after `hello` succeeds. Steps without `depends` start at the same time."
  "مع `depends` لا تبدأ `step_2` إلا بعد نجاح `hello`. وتبدأ الخطوات التي لا تحتوي على `depends` في الوقت نفسه."
- "Click **Retry** at the top and confirm."
  "انقر **Retry** في الأعلى ثم أكّد."
- "See [Installation](L1) for versions and custom directories."
  "راجع [التثبيت](L1) لمعرفة الإصدارات والأدلة المخصصة."
- "Open the run to read the log of each step."
  "افتح التشغيل لقراءة سجل كل خطوة."

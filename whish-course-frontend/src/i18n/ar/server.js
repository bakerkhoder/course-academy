// Arabic translations: server. Key = the exact English text the API sends (errors, field messages).
// Keys with {placeholders} are matched as patterns by tServer(); more specific keys must come first.
export default {
  // app.js
  'Cross-site request blocked': 'تم حظر الطلب لأنه صادر من موقع آخر',
  'Not found': 'غير موجود',
  'That file is too large': 'هذا الملف كبير جدًا',
  'Invalid JSON': 'بيانات الطلب غير صالحة',
  'Something went wrong on our side. Please try again.': 'حدث خطأ من جهتنا. يُرجى المحاولة مرة أخرى.',
  'Too many requests, please try again later.': 'طلبات كثيرة جدًا، يُرجى المحاولة لاحقًا.',

  // lib/errors.js defaults
  'Please sign in': 'يُرجى تسجيل الدخول',
  'You do not have access to this': 'ليست لديك صلاحية الوصول إلى هذا',

  // lib/validate.js
  'Please check the highlighted fields': 'يُرجى مراجعة الحقول المحددة',
  'Enter a valid email': 'أدخل بريدًا إلكترونيًا صحيحًا',
  'Use at least 8 characters': 'استخدم 8 أحرف على الأقل',

  // lib/whish.js
  'The payment provider is not available right now. Please try again shortly.': 'خدمة الدفع غير متاحة حاليًا. يُرجى المحاولة بعد قليل.',
  'Payment provider did not return a checkout link': 'لم تُرسل خدمة الدفع رابط الدفع',

  // lib/youtube.js
  'That does not look like a YouTube link': 'لا يبدو هذا رابط يوتيوب',
  'Invalid YouTube link': 'رابط يوتيوب غير صالح',
  'Google did not return a refresh token. Remove the app from your Google account permissions and connect again.': 'لم تُرسل Google رمز التحديث. أزِل التطبيق من أذونات حساب Google ثم اربط القناة مرة أخرى.',
  'Connect your YouTube channel first (Studio → Settings).': 'اربط قناة يوتيوب أولًا (الاستوديو ← الإعدادات).',
  'Google rejected the request: {reason}': 'رفضت Google الطلب: {reason}',
  'YouTube refused the upload ({status}): {details}': 'رفض يوتيوب رفع الفيديو ({status}): {details}',
  'YouTube upload failed ({status}): {details}': 'فشل رفع الفيديو إلى يوتيوب ({status}): {details}',
  'YouTube upload failed ({status}): ': 'فشل رفع الفيديو إلى يوتيوب ({status})',

  // routes/admin.js
  'You cannot remove your own admin access': 'لا يمكنك إزالة صلاحية المدير الخاصة بك',
  'This user already has the course': 'هذا المستخدم يملك الدورة بالفعل',
  'Course not found': 'الدورة غير موجودة',
  'This code was already used. Remove the enrollment from the user page instead.': 'تم استخدام هذا الرمز بالفعل. أزِل التسجيل من صفحة المستخدم بدلًا من ذلك.',

  // routes/auth.js
  'Too many attempts. Please wait a few minutes and try again.': 'محاولات كثيرة جدًا. يُرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.',
  'Enter your name': 'أدخل اسمك',
  'An account with this email already exists': 'يوجد حساب بهذا البريد الإلكتروني بالفعل',
  'Too many wrong passwords for this account. Please wait 15 minutes and try again.': 'تم إدخال كلمة مرور خاطئة مرات كثيرة لهذا الحساب. يُرجى الانتظار 15 دقيقة ثم المحاولة مرة أخرى.',
  'Wrong email or password': 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
  'This account is disabled. Contact support.': 'هذا الحساب معطّل. يُرجى التواصل مع الدعم.',
  'Current password is incorrect': 'كلمة المرور الحالية غير صحيحة',

  // routes/courses.js
  'Only students of this course can leave a review': 'يمكن لطلاب هذه الدورة فقط إضافة تقييم',
  'This course is not free': 'هذه الدورة ليست مجانية',

  // routes/learn.js
  'Lesson not found': 'الدرس غير موجود',
  'Sign in to watch this lesson': 'سجّل الدخول لمشاهدة هذا الدرس',
  'Get this course to unlock this lesson': 'احصل على هذه الدورة لفتح هذا الدرس',

  // routes/payments.js
  'Online payment is not available yet. Pay by Whish transfer or cash, then redeem the access code you receive.': 'الدفع الإلكتروني غير متاح بعد. ادفع عبر تحويل Whish أو نقدًا، ثم استخدم رمز الوصول الذي تحصل عليه.',
  'This course is free': 'هذه الدورة مجانية',
  'You already own this course': 'أنت تملك هذه الدورة بالفعل',
  'Payment not found': 'عملية الدفع غير موجودة',
  'Too many attempts. Please wait 15 minutes.': 'محاولات كثيرة جدًا. يُرجى الانتظار 15 دقيقة.',
  'This code is not valid': 'هذا الرمز غير صالح',
  'You already used this code': 'لقد استخدمت هذا الرمز من قبل',
  'This code has already been used': 'تم استخدام هذا الرمز بالفعل',
  'This code has expired': 'انتهت صلاحية هذا الرمز',
  'This code is for “{title}”, which you already own. The code was not used. Keep it for someone else.': 'هذا الرمز خاص بدورة «{title}» التي تملكها بالفعل. لم يُستخدم الرمز، احتفظ به لشخص آخر.',

  // routes/studio.js
  'You can only edit your own courses': 'يمكنك تعديل دوراتك فقط',
  'Title is too short': 'العنوان قصير جدًا',
  'Only an admin can publish or archive. Set it to "review" to request publishing.': 'المدير فقط يمكنه النشر أو الأرشفة. اختر "review" (مراجعة) لطلب النشر.',
  '{n} student(s) own this course. Archive it instead of deleting.': 'عدد الطلاب الذين يملكون هذه الدورة: {n}. أرشِفها بدلًا من حذفها.',
  'Add a title': 'أضف عنوانًا',
  'Paste a YouTube link': 'الصق رابط يوتيوب',
  "Enter the person's name": 'أدخل اسم الشخص',
  'Date must be YYYY-MM-DD': 'يجب أن يكون التاريخ بالصيغة YYYY-MM-DD',
  'Review not found': 'التقييم غير موجود',
  'Reviews written by customers cannot be edited, only removed': 'لا يمكن تعديل التقييمات التي كتبها العملاء، يمكن حذفها فقط',
  'YouTube upload is not set up on the server. Paste a YouTube link instead.': 'رفع الفيديو إلى يوتيوب غير مُعدّ على الخادم. الصق رابط يوتيوب بدلًا من ذلك.',
  'Choose a video file': 'اختر ملف فيديو',
  'Use a JPG, PNG or WebP image under 5 MB': 'استخدم صورة JPG أو PNG أو WebP بحجم أقل من 5 ميغابايت',
  'That file is not a real JPG, PNG or WebP image': 'هذا الملف ليس صورة JPG أو PNG أو WebP حقيقية',
  'Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET on the server first': 'اضبط YOUTUBE_CLIENT_ID و YOUTUBE_CLIENT_SECRET على الخادم أولًا',

  // zod 4 default messages (field errors without a custom message) — exact forms first
  'Invalid input: expected string, received undefined': 'هذا الحقل مطلوب',
  'Invalid input: expected number, received undefined': 'هذا الحقل مطلوب',
  'Invalid input: expected boolean, received undefined': 'هذا الحقل مطلوب',
  'Invalid input: expected array, received undefined': 'هذا الحقل مطلوب',
  'Invalid input: expected object, received undefined': 'هذا الحقل مطلوب',
  'Invalid input: expected int, received number': 'أدخل رقمًا صحيحًا بدون كسور',
  'Invalid input: expected number, received NaN': 'أدخل رقمًا صحيحًا',
  'Invalid input: expected number, received string': 'أدخل رقمًا',
  'Invalid input: expected string, received number': 'أدخل نصًا',
  'Invalid email address': 'عنوان البريد الإلكتروني غير صالح',
  'Invalid input': 'قيمة غير صالحة',
  'Too small: expected string to have >={min} characters': 'قصير جدًا: يجب ألا يقل عن {min} أحرف',
  'Too big: expected string to have <={max} characters': 'طويل جدًا: يجب ألا يزيد عن {max} حرفًا',
  'Too small: expected number to be >={min}': 'القيمة صغيرة جدًا: يجب أن تكون {min} أو أكثر',
  'Too big: expected number to be <={max}': 'القيمة كبيرة جدًا: يجب أن تكون {max} أو أقل',
  'Too small: expected array to have >={min} items': 'عدد العناصر قليل جدًا: الحد الأدنى {min}',
  'Too big: expected array to have <={max} items': 'عدد العناصر كبير جدًا: الحد الأقصى {max}',
  'Invalid option: expected one of {options}': 'خيار غير صالح: يجب أن يكون أحد الخيارات {options}',
  'Invalid string: must match pattern {pattern}': 'الصيغة غير صحيحة',
  'Invalid input: expected {expected}, received {received}': 'قيمة غير صالحة: المتوقع {expected}',
  'Invalid input: expected {value}': 'قيمة غير صالحة: المتوقع {value}',
  "This email already has an account. Please sign in with your password.": "هذا البريد الإلكتروني مرتبط بحساب. يرجى تسجيل الدخول بكلمة المرور.",
  "This email was already used to buy a course. Continue on the device you used then, or ask us to send you a password.": "سبق استخدام هذا البريد الإلكتروني لشراء دورة. تابع من الجهاز الذي استخدمته حينها، أو اطلب منا إرسال كلمة مرور لك.",
  "This account has no password yet. Continue on the device you bought on and set one in Account, or ask us to send you a password.": "لا توجد كلمة مرور لهذا الحساب بعد. تابع من الجهاز الذي اشتريت منه وعيّن كلمة مرور من صفحة الحساب، أو اطلب منا إرسال كلمة مرور لك.",
  "Device not found": "الجهاز غير موجود",
};

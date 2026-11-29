-- Additional date-palm pest, root/fruit disease and physiological-disorder drafts.
-- Historical FAO descriptions are evidence for differential diagnosis, not proof of local occurrence.
BEGIN;

INSERT INTO public.sarina_agri_knowledge_entries
(topic_id,entry_slug,entry_type,crop_code,risk_level,answer_mode,applicability)
SELECT t.id,x.entry_slug,x.entry_type,'date_palm',x.risk_level,x.answer_mode,x.applicability
FROM (VALUES
 ('bou_faroua_date_mite','pest','medium','answer_with_caution','{"plant_parts":["young_fruits","calyx","fruit_stalks"],"scope_note":"Old World date mite; seasonal timing varies by region."}'::jsonb,'date_palm.pests'),
 ('carob_moth_date_damage','pest','medium','answer_with_caution','{"plant_parts":["fruits","bunches","stored_dates"],"scope_note":"Can occur in orchard and post-harvest storage."}'::jsonb,'date_palm.pests'),
 ('omphalia_root_rot','disease','high','must_escalate','{"plant_parts":["roots","fronds","whole_tree"],"scope_note":"Historical reports in California and Mauritania; local occurrence must be confirmed."}'::jsonb,'date_palm.diseases'),
 ('al_wijam_unfruitfulness','disease','medium','answer_with_caution','{"plant_parts":["terminal_bud","new_fronds","spathes","bunches"],"scope_note":"Historical report from Al Hassa, Saudi Arabia; etiology remains uncertain."}'::jsonb,'date_palm.diseases'),
 ('brittle_leaves_disorder','physiological_disorder','high','must_escalate','{"plant_parts":["pinnae","fronds","terminal_bud"],"scope_note":"Historical reports in Tunisia and Algeria; cause not confirmed."}'::jsonb,'date_palm.diseases'),
 ('date_fruit_rot','disease','medium','answer_with_caution','{"plant_parts":["fruits","bunches"],"growth_stage":["khalal","rutab"],"scope_note":"Humidity and rain timing strongly influence risk."}'::jsonb,'date_palm.diseases'),
 ('barhee_crown_bending_disorder','physiological_disorder','medium','answer_with_caution','{"variety_scope":"barhi","plant_parts":["crown","trunk","bunches"],"scope_note":"Reported in Barhee; cause and validated control remain unknown."}'::jsonb,'date_palm.management'),
 ('crosscuts_fruit_stalk_disorder','physiological_disorder','medium','answer_with_caution','{"plant_parts":["fruit_stalk_base","fronds"],"scope_note":"Reported in several date-growing countries; variety and age susceptibility differ."}'::jsonb,'date_palm.flowering_fruiting'),
 ('blacknose_fruit_disorder','physiological_disorder','medium','answer_with_caution','{"plant_parts":["fruit_tip"],"growth_stage":["khalal"],"scope_note":"Humidity-related historical disorder; cultivar susceptibility differs."}'::jsonb,'date_palm.flowering_fruiting')
) AS x(entry_slug,entry_type,risk_level,answer_mode,applicability,topic_slug)
JOIN public.sarina_agri_knowledge_topics t ON t.topic_slug=x.topic_slug
ON CONFLICT (topic_id,entry_slug) DO NOTHING;

INSERT INTO public.sarina_agri_knowledge_versions
(entry_id,version_no,language_code,canonical_name,scientific_name,common_names,synonyms,summary,
 symptoms,differential_diagnosis,causal_factors,favorable_conditions,diagnostic_protocol,
 management_prevention,management_cultural,management_biological,management_chemical,
 safety_and_regulatory_notes,yield_impact,confidence,evidence_grade,status)
SELECT e.id,1,'fa',x.canonical_name,x.scientific_name,x.common_names,x.synonyms,x.summary,
 x.symptoms,x.differential_diagnosis,x.causes,x.favorable_conditions,x.diagnostics,
 x.prevention,'[]'::jsonb,'[]'::jsonb,'[]'::jsonb,x.safety_notes,x.yield_impact,0.500,'unknown','draft'
FROM (VALUES
 ('bou_faroua_date_mite','کنه میوه خرما (بو فاروا)','Oligonychus afrasiaticus',
  ARRAY['بو فاروا','گوبار','کنه خرما']::text[],ARRAY['Bou Faroua','Old World date mite']::text[],
  'کنه‌ای که پس از تشکیل میوه و در مرحله حبابوک می‌تواند روی میوه تغذیه کند و تار ابریشمی حاوی ذرات شن ایجاد کند. در آلودگی شدید ریزش میوه و افت بازارپسندی گزارش شده است.',
  '[{"signs":["تارهای ظریف ابریشمی اطراف میوه و خوشه","گیرکردن ذرات شن در تارها","تجمع کنه و تخم نزدیک کاسبرگ میوه و روی دم‌خوشه","ریزش میوه یا افت کیفیت و بازارپسندی"]}]'::jsonb,
  '[{"condition":"گردوغبار یا بقایای ابریشمی بدون کنه","distinction":"برای تأیید باید کنه یا تخم با ذره‌بین بررسی شود."},{"condition":"آسیب آفتاب یا ترک میوه","distinction":"الگوی تار و ذرات شن اطراف میوه به نفع کنه است، اما تشخیص گونه لازم است."}]'::jsonb,
  '[{"factor":"Oligonychus afrasiaticus و در برخی منابع O. pratensis","role":"کنه تغذیه‌کننده از میوه"}]'::jsonb,
  '[{"factor":"مرحله پس از تشکیل میوه و گرمای فصل","evidence":"چرخه و اوج جمعیت وابسته به دما و منطقه است."}]'::jsonb,
  '[{"step":1,"action":"بازرسی میوه‌های تازه‌بسته‌شده در مرحله حبابوک و اطراف کاسبرگ"},{"step":2,"action":"ثبت وجود تار، ذرات شن، تخم و ریزش میوه"},{"step":3,"action":"تأیید کنه توسط متخصص و ثبت زمان ظهور در همان منطقه"}]'::jsonb,
  '[{"action":"پایش خوشه‌ها از زمان تشکیل میوه و ثبت روند جمعیت"},{"action":"مدیریت بهداشت باغ و جلوگیری از غفلت در پایش خوشه‌ها"}]'::jsonb,
  'زمان‌بندی و روش کنترل شیمیایی قدیمی FAO در این مدخل بازنشر نمی‌شود؛ هر اقدام باید بر اساس شناسایی کنه، پایش محلی و برچسب ثبت‌شده جاری باشد.',
  '{"impact_level":"high_during_outbreaks","yield_effect":"ریزش میوه و غیرقابل‌فروش‌شدن میوه‌های آلوده؛ درصد افت باید با شمارش خوشه و میوه مزرعه محاسبه شود."}'::jsonb),
 ('carob_moth_date_damage','آسیب بید خرما / بید خرنوب','Ectomyelois ceratoniae',
  ARRAY['بید خرما','بید خرنوب']::text[],ARRAY['Carob moth','Ver de la Datte']::text[],
  'لارو بید خرنوب می‌تواند خرما را در باغ و پس از برداشت در بسته‌بندی یا انبار آلوده کند. این مدخل باید همراه با بررسی آلودگی انبار و میوه‌های افتاده استفاده شود.',
  '[{"signs":["وجود لارو یا فضولات در میوه","سوراخ ورود و تغذیه در خرما","آلودگی میوه‌های افتاده و خرمای انبارشده","تداوم آلودگی از باغ تا انبار"]}]'::jsonb,
  '[{"condition":"آسیب سایر بیدهای انباری","distinction":"گونه لارو باید توسط متخصص یا روش آزمایشگاهی شناسایی شود."},{"condition":"پوسیدگی قارچی ثانویه","distinction":"وجود کپک ممکن است پیامد آلودگی حشره‌ای یا رطوبت باشد و به‌تنهایی علت اولیه را نشان نمی‌دهد."}]'::jsonb,
  '[{"factor":"Ectomyelois ceratoniae","role":"لارو میوه‌خوار"}]'::jsonb,
  '[{"factor":"میوه‌های افتاده و شرایط نامناسب انبار","evidence":"منبع FAO وجود آفت را در باغ، بسته‌بندی و انبار گزارش می‌کند."}]'::jsonb,
  '[{"step":1,"action":"بازرسی خرمای روی خوشه، میوه افتاده و نمونه‌های انبار"},{"step":2,"action":"ثبت سوراخ، فضولات، لارو و درصد میوه آلوده"},{"step":3,"action":"در صورت تکرار، شناسایی گونه و پایش پرواز با روش مورد تأیید متخصص"}]'::jsonb,
  '[{"action":"جمع‌آوری منظم میوه‌های افتاده و مدیریت بهداشت باغ"},{"action":"بازرسی و جداسازی محموله‌های آلوده و نگهداری بهداشتی خرمای برداشت‌شده"},{"action":"استفاده از تله‌های پایش فقط طبق برنامه تخصصی منطقه"}]'::jsonb,
  'هرگونه تدخین یا تیمار انبار باید توسط واحد مجاز و مطابق مقررات ایمنی غذایی انجام شود؛ هیچ ماده یا دوزی در این مدخل توصیه نمی‌شود.',
  '{"impact_level":"moderate_to_high","yield_effect":"کاهش محصول قابل فروش و افزایش ضایعات پس از برداشت؛ باید در باغ و انبار جداگانه اندازه‌گیری شود."}'::jsonb),
 ('omphalia_root_rot','پوسیدگی ریشه اومفالیا','Omphalia tralucida / Omphalia pigmentata',
  ARRAY['پوسیدگی ریشه','بیماری زوال نخل']::text[],ARRAY['Omphalia root rot','Decline disease']::text[],
  'بیماری ریشه گزارش‌شده در برخی نواحی کشت خرما که با مرگ زودرس برگ‌ها، کندشدن یا توقف رشد و تخریب ریشه همراه است. گزارش تاریخی FAO به کالیفرنیا و موریتانی اشاره دارد؛ حضور آن در نخلستان مشخص نیازمند تشخیص آزمایشگاهی است.',
  '[{"signs":["مرگ زودرس برگ‌ها","کندشدن یا توقف رشد نخل","نکروز و تخریب ریشه","افت شدید تولید و در مراحل پیشرفته غیرمولدشدن نخل"]}]'::jsonb,
  '[{"condition":"ماندابی‌شدن و خفگی ریشه","distinction":"هر دو می‌توانند زوال و خشکیدگی ایجاد کنند؛ بررسی ریشه و وضعیت زهکشی و آزمایشگاه لازم است."},{"condition":"شوری و سایر پوسیدگی‌های ریشه","distinction":"الگوی قطعه‌ای و نتایج آزمایش آب/خاک/ریشه برای افتراق ضروری است."}]'::jsonb,
  '[{"factor":"Omphalia tralucida و O. pigmentata","role":"عوامل قارچی گزارش‌شده در منابع تاریخی"}]'::jsonb,
  '[{"factor":"خاک و بقایای آلوده در مناطق گزارش‌شده","evidence":"منبع تاریخی حضور بیماری را در برخی مناطق مشخص گزارش می‌کند؛ دامنه جغرافیایی جهانی نیست."}]'::jsonb,
  '[{"step":1,"action":"بررسی ریشه‌های ظریف و اصلی در چند نقطه از قطعه توسط متخصص"},{"step":2,"action":"ثبت الگوی پراکنش نخل‌های ضعیف و ارتباط آن با زهکش و نقاط گود"},{"step":3,"action":"ارسال نمونه ریشه و خاک به آزمایشگاه برای شناسایی عامل"}]'::jsonb,
  '[{"action":"پایش نخل‌های در حال زوال و جلوگیری از جابه‌جایی خاک/مواد گیاهی مشکوک"},{"action":"ارزیابی و نگهداری زهکش‌ها و ثبت وضعیت رطوبت و شوری ناحیه ریشه"}]'::jsonb,
  'این بیماری فقط در مناطق مشخصی در منابع تاریخی گزارش شده است؛ نشانه ضعف و مرگ نخل به‌تنهایی اثبات Omphalia نیست. توصیه شیمیایی تاریخی در این مدخل ارائه نمی‌شود.',
  '{"impact_level":"potentially_severe","yield_effect":"کاهش شدید عملکرد و در مراحل پیشرفته توقف تولید؛ برآورد فقط پس از تأیید علت ممکن است."}'::jsonb),
 ('al_wijam_unfruitfulness','بیماری الوجام و کاهش باردهی','Unconfirmed phytoplasma-like agent',
  ARRAY['الوجام','نخل کم‌بار و نامولد']::text[],ARRAY['Al Wijam','Poor or unfruitful date palm']::text[],
  'اختلال گزارش‌شده در نخلستان‌های الاحساء عربستان که با کندی رشد جوانه انتهایی، برگ‌های کوچک و رزتی، کاهش اندازه و تعداد خوشه‌ها و افت تدریجی باردهی همراه است. عامل بیماری در منبع تاریخی قطعی نشده است.',
  '[{"signs":["کندی رشد جوانه انتهایی","رزتی‌شدن تاج و کوچک‌شدن برگ‌های تازه","خط زرد باریک روی محور برگ‌های جدید","کوچک‌شدن اسپات و کاهش تعداد و اندازه خوشه‌ها در سال‌های متوالی"]}]'::jsonb,
  '[{"condition":"کمبود تغذیه، شوری یا تنش ریشه","distinction":"می‌تواند رشد و اندازه برگ را کاهش دهد؛ آزمایش خاک/آب/برگ و بررسی ریشه لازم است."},{"condition":"آلودگی جوانه انتهایی یا سایر بیماری‌های سیستمیک","distinction":"برای تشخیص عامل نیاز به آزمایش تخصصی است."}]'::jsonb,
  '[{"factor":"عامل شبه‌فیتوپلاسمایی احتمالی","role":"فرضیه تاریخی؛ عامل قطعی نشده است."}]'::jsonb,
  '[{"factor":"نامشخص","evidence":"منبع اولیه از نخلستان‌های الاحساء گزارش کرده و شواهد PCR را مقدماتی توصیف کرده است."}]'::jsonb,
  '[{"step":1,"action":"ثبت اندازه برگ‌های جدید، شکل تاج و روند تعداد خوشه‌ها در چند فصل"},{"step":2,"action":"آزمایش آب، خاک و برگ و بررسی ریشه برای افتراق تنش‌های غیرزیستی"},{"step":3,"action":"ارجاع به متخصص گیاه‌پزشکی برای بررسی عامل سیستمیک"}]'::jsonb,
  '[{"action":"ثبت عملکرد و رشد سالانه و بررسی عوامل تغذیه‌ای و آبیاری پیش از نتیجه‌گیری بیماری"},{"action":"مواد تکثیری از درختان مشکوک بدون تأیید سلامت جابه‌جا نشود"}]'::jsonb,
  'سبب‌شناسی در مرجع تاریخی قطعی نیست؛ این مدخل نباید برای تشخیص خودکار یا توصیه درمان استفاده شود.',
  '{"impact_level":"high_if_confirmed","yield_effect":"تعداد و اندازه خوشه‌ها ممکن است سال‌به‌سال کاهش یابد و در نهایت درخت نامولد شود."}'::jsonb),
 ('brittle_leaves_disorder','بیماری برگ‌های شکننده خرما','Unknown; historical phytoplasma-like hypothesis',
  ARRAY['برگ‌شکنندگی','مالادی د فوي كاسانت']::text[],ARRAY['Brittle leaves disease']::text[],
  'اختلال گزارش‌شده در برخی نخلستان‌های تونس و الجزایر که با نوارهای کلروتیک پهن در برگچه‌ها و خشکیدگی نوک برگ همراه است. عامل قطعی مشخص نشده و منابع تاریخی ارتباط‌هایی با کاهش منگنز و شوری خاک مطرح کرده‌اند؛ این یافته‌ها تشخیص قطعی نیستند.',
  '[{"signs":["نوارهای کلروتیک پهن در برگچه‌ها","خشک‌شدن نوک برگ","کوتاه‌شدن و نامنظم‌شدن برگ‌های جدید","کاهش رشد جوانه انتهایی و افت باردهی در موارد پیشرفته"]}]'::jsonb,
  '[{"condition":"کمبود منگنز یا سایر اختلالات تغذیه‌ای","distinction":"باید با آزمایش برگ و خاک بررسی شود؛ وجود نوار کلروتیک به‌تنهایی بیماری را ثابت نمی‌کند."},{"condition":"شوری و اختلال ریشه","distinction":"EC و pH خاک و کیفیت آب باید در چند عمق بررسی شود."}]'::jsonb,
  '[{"factor":"علت ناشناخته؛ فرضیه عامل شبه‌فیتوپلاسمایی","role":"عامل قطعی در منبع تاریخی شناسایی نشده است."}]'::jsonb,
  '[{"factor":"شوری و pH بالای خاک همراه با کاهش منگنز قابل جذب","evidence":"در مطالعه تاریخی همبستگی گزارش شده، نه اثبات علت قطعی."}]'::jsonb,
  '[{"step":1,"action":"ثبت الگوی نوارهای کلروتیک و سن برگ‌های درگیر"},{"step":2,"action":"اندازه‌گیری EC و pH خاک و بررسی منگنز برگ"},{"step":3,"action":"بررسی سایر عناصر و وضعیت ریشه و تأیید متخصص"}]'::jsonb,
  '[{"action":"پایش شوری و زهکشی و توازن تغذیه‌ای بر اساس آزمایش"},{"action":"از افزودن منگنز بدون نتیجه آزمایش خودداری شود"}]'::jsonb,
  'منبع FAO علت را ناشناخته می‌داند؛ ارتباط با منگنز و شوری نباید به‌صورت تشخیص قطعی یا نسخه کوددهی تفسیر شود.',
  '{"impact_level":"potentially_high","yield_effect":"با افزایش برگ‌های درگیر، افت عملکرد و کندی رشد جوانه انتهایی گزارش شده است؛ مقدار عددی محلی موجود نیست."}'::jsonb),
 ('date_fruit_rot','پوسیدگی قارچی میوه خرما','Aspergillus niger / Alternaria spp.',
  ARRAY['پوسیدگی انتهای کاسبرگ','لکه‌پوسیدگی جانبی میوه']::text[],ARRAY['Date fruit rot','Calyx-end rot','Side spot decay']::text[],
  'پوسیدگی میوه خرما که با رطوبت و بارندگی از مرحله خلال تا رسیدن مرتبط است. در منبع FAO، Aspergillus niger برای پوسیدگی انتهای کاسبرگ و Alternaria spp. برای لکه‌پوسیدگی جانبی ذکر شده‌اند.',
  '[{"signs":["پوسیدگی از انتهای کاسبرگ یا لکه‌های جانبی میوه","نرم‌شدن و تغییر رنگ بافت میوه","افزایش آلودگی در خوشه‌های مرطوب یا کم‌تهویه","ریزش یا غیرقابل‌فروش‌شدن میوه‌های آلوده"]}]'::jsonb,
  '[{"condition":"آسیب حشرات و پوسیدگی ثانویه","distinction":"سوراخ ورود، فضولات و وجود لارو باید بررسی شود."},{"condition":"ترک‌خوردگی یا blacknose","distinction":"ترک‌های سطحی و سیاهی نوک میوه با پوسیدگی نرم قارچی متفاوت‌اند؛ آزمایش لازم است."}]'::jsonb,
  '[{"factor":"Aspergillus niger","role":"عامل گزارش‌شده در پوسیدگی انتهای کاسبرگ"},{"factor":"Alternaria spp.","role":"عامل گزارش‌شده در لکه‌پوسیدگی جانبی"}]'::jsonb,
  '[{"factor":"رطوبت و بارندگی از مرحله خلال تا رسیدن","evidence":"منبع FAO تغییر خسارت را وابسته به زمان و شدت رطوبت گزارش می‌کند."}]'::jsonb,
  '[{"step":1,"action":"ثبت مرحله رشد میوه، بارندگی/رطوبت و محل شروع پوسیدگی"},{"step":2,"action":"بررسی تهویه خوشه و تراکم رشته‌ها"},{"step":3,"action":"ارسال نمونه برای تعیین عامل در موارد تکراری یا شدید"}]'::jsonb,
  '[{"action":"مدیریت تهویه خوشه و حذف محدود رشته‌های مرکزی فقط با توصیه متخصص"},{"action":"پایش رطوبت و محافظت فیزیکی خوشه در صورت تأیید تناسب محلی"},{"action":"جداسازی میوه‌های آلوده در برداشت و پس از برداشت"}]'::jsonb,
  'در منبع تاریخی FAO دامنه خسارت 10 تا 50 درصد در کشورها و ارقام مختلف گزارش شده؛ این دامنه تاریخی و ناهمگون است و نباید به مزرعه یا رقم برحی تعمیم داده شود. هیچ قارچ‌کش یا دوزی توصیه نمی‌شود.',
  '{"impact_level":"moderate_to_high_in_wet_seasons","yield_effect":"کاهش محصول قابل فروش و افزایش ضایعات؛ اندازه‌گیری درصد میوه آلوده در هر خوشه و فصل لازم است."}'::jsonb),
 ('barhee_crown_bending_disorder','اختلال خمیدگی تاج رقم برحی','Unknown',
  ARRAY['خمیدگی تاج برحی','اختلال کج‌شدن نخل برحی']::text[],ARRAY['Barhee disorder','Bending crown of Barhee']::text[],
  'اختلالی گزارش‌شده در رقم برحی که در آن تاج نخل به‌طور غیرعادی به یک سمت خم می‌شود. منبع FAO علت و کنترل معتبر را نامشخص می‌داند؛ این مدخل برای ثبت و افتراق است، نه توصیه اصلاح مکانیکی.',
  '[{"signs":["خمیدگی تدریجی تاج به یک سمت","تغییر زاویه تنه یا تاج در طول زمان","در برخی گزارش‌ها خمیدگی شدید تا نزدیک ۹۰ درجه"]}]'::jsonb,
  '[{"condition":"باد غالب یا عدم تعادل وزن خوشه‌ها","distinction":"باید با ثبت جهت باد، بار خوشه و وضعیت ریشه/تنه بررسی شود."},{"condition":"آسیب ریشه یا ناپایداری خاک","distinction":"بررسی استقرار ریشه و وضعیت خاک ضروری است."}]'::jsonb,
  '[{"factor":"علت ناشناخته","role":"عامل قطعی در منابع تاریخی مشخص نشده است."}]'::jsonb,
  '[{"factor":"رقم برحی","evidence":"گزارش‌های تاریخی از California، Basra و Israel وجود دارد."}]'::jsonb,
  '[{"step":1,"action":"ثبت زاویه و جهت خمیدگی و عکس ثابت از چند زاویه"},{"step":2,"action":"بررسی سلامت تنه، ریشه، زهکشی و تعادل بار خوشه"},{"step":3,"action":"ارزیابی خطر سقوط توسط متخصص قبل از هرگونه مهار"}]'::jsonb,
  '[{"action":"پایش زاویه خمیدگی و ایمنی کارگران و بازدیدکنندگان"},{"action":"از نصب وزنه یا میله و مهار مکانیکی بدون طراحی متخصص خودداری شود"}]'::jsonb,
  'منبع FAO می‌گوید علت و کنترل ناشناخته است؛ روش‌های اصلاحی گزارش‌شده تاریخی نباید بدون ارزیابی مهندسی و ایمنی اجرا شوند.',
  '{"impact_level":"variable","yield_effect":"اثر مستقیم بر عملکرد مشخص نیست؛ خطر شکست تنه یا محدودیت عملیات باغ باید جداگانه ارزیابی شود."}'::jsonb),
 ('crosscuts_fruit_stalk_disorder','اختلال بریدگی عرضی دم‌خوشه و برگ','Unknown anatomical/physiological disorder',
  ARRAY['کراس‌کات','شکست V شکل دم‌خوشه']::text[],ARRAY['Crosscuts','V-cuts']::text[],
  'اختلال فیزیولوژیک/ساختاری که به شکل شکاف یا شکست تمیز V مانند در پایه دم‌خوشه یا برگ دیده می‌شود. در برخی ارقام و نخل‌های مسن‌تر بیشتر گزارش شده و می‌تواند میوه‌های روی رشته‌های هم‌راستا با شکست را خشک کند.',
  '[{"signs":["شکاف تمیز V شکل در پایه دم‌خوشه یا محور برگ","خشک‌شدن میوه‌های روی رشته‌های هم‌راستا با شکست","افزایش بروز در نخل‌های مسن در برخی ارقام"]}]'::jsonb,
  '[{"condition":"شکست مکانیکی ناشی از باد یا کار باغی","distinction":"سطح شکست و سابقه رخداد باید بررسی شود."},{"condition":"آسیب آفت یا بیماری دم‌خوشه","distinction":"وجود ضایعه و عامل زیستی باید رد شود."}]'::jsonb,
  '[{"factor":"نقص آناتومیک با حفره‌های داخلی استریل","role":"توضیح پیشنهادی در منبع تاریخی؛ علت دقیق نیازمند بررسی است."}]'::jsonb,
  '[{"factor":"افزایش سن و حساسیت رقم","evidence":"در برخی ارقام مانند Sayer و Khadrawy بیشتر گزارش شده است."}]'::jsonb,
  '[{"step":1,"action":"ثبت محل و شکل شکست و عکس از مقطع سالم/آسیب‌دیده"},{"step":2,"action":"بررسی باد، عملیات هرس و آفت/بیماری"},{"step":3,"action":"ثبت درصد خوشه‌های درگیر و رقم نخل"}]'::jsonb,
  '[{"action":"پایش خوشه‌های دارای ترک و ثبت اثر بر محصول"},{"action":"در ارقام حساس، هرگونه تغییر بار خوشه یا عملیات اصلاحی فقط با نظر متخصص انجام شود"}]'::jsonb,
  'منبع FAO برای برخی ارقام کاهش تعداد دم‌خوشه را مطرح کرده، اما این توصیه به رقم و شرایط خاص وابسته است و نسخه عمومی نیست.',
  '{"impact_level":"moderate","yield_effect":"خشک‌شدن میوه‌های روی رشته‌های هم‌راستا با شکست و افت بخشی از محصول خوشه."}'::jsonb),
 ('blacknose_fruit_disorder','اختلال بلک‌نوز یا سیاه‌شدن نوک خرما','Physiological disorder',
  ARRAY['بلک‌نوز','سیاه‌شدن و چروک نوک میوه']::text[],ARRAY['Blacknose','Fruit checking']::text[],
  'اختلال فیزیولوژیک میوه که با چروکیدگی و تیره‌شدن نوک میوه و ترک‌های عرضی ریز در سطح پوست همراه است. منبع تاریخی آن را با رطوبت بالا و بارندگی در مرحله خلال مرتبط می‌داند؛ حساسیت رقم‌ها متفاوت است.',
  '[{"signs":["تیره و چروک‌شدن نوک میوه","ترک‌های عرضی کوچک در پوست در انتهای گلگاه","افزایش بروز در هوای مرطوب در مرحله خلال"]}]'::jsonb,
  '[{"condition":"پوسیدگی انتهای کاسبرگ","distinction":"بلک‌نوز ترک‌های سطحی و چروک نوک میوه است؛ پوسیدگی قارچی بافت نرم و تجزیه‌شده دارد."},{"condition":"آفتاب‌سوختگی یا آسیب مکانیکی","distinction":"محل و الگوی ترک و ارتباط با رطوبت/بارندگی باید بررسی شود."}]'::jsonb,
  '[{"factor":"ترک‌خوردگی پوست میوه در رطوبت بالا","role":"عامل فیزیولوژیک گزارش‌شده"}]'::jsonb,
  '[{"factor":"رطوبت بالا و بارندگی در مرحله خلال","evidence":"منبع FAO ارتباط مستقیم با زمان رطوبت را گزارش می‌کند."},{"factor":"رطوبت زیاد خاک و علف‌های هرز/کشت همراه","evidence":"در منبع تاریخی به‌عنوان شرایط تشدیدکننده ذکر شده‌اند."}]'::jsonb,
  '[{"step":1,"action":"ثبت مرحله رشد میوه و زمان بارندگی/رطوبت"},{"step":2,"action":"بررسی ترک سطحی و نبود پوسیدگی نرم"},{"step":3,"action":"مقایسه درصد میوه‌های درگیر بین خوشه‌ها و بخش‌های باغ"}]'::jsonb,
  '[{"action":"مدیریت رطوبت و تهویه باغ در چارچوب توصیه منطقه‌ای"},{"action":"پرهیز از تنش آبی و آبیاری بیش از نیاز در مرحله حساس؛ تصمیم با داده خاک و هوا"}]'::jsonb,
  'این اختلال در منابع قدیمی برای Deglet Nour و Hayani حساس‌تر توصیف شده است؛ این موضوع را نباید به رقم برحی تعمیم داد.',
  '{"impact_level":"variable","yield_effect":"کاهش کیفیت و بازارپسندی میوه؛ میزان خسارت باید برای رقم و فصل محاسبه شود."}'::jsonb)
) AS x(entry_slug,canonical_name,scientific_name,common_names,synonyms,summary,symptoms,differential_diagnosis,causes,favorable_conditions,diagnostics,prevention,safety_notes,yield_impact)
JOIN public.sarina_agri_knowledge_entries e ON e.entry_slug=x.entry_slug
ON CONFLICT (entry_id,version_no,language_code) DO NOTHING;

INSERT INTO public.sarina_agri_knowledge_evidence
(knowledge_version_id,source_type,source_title,source_uri,publisher,citation_locator,evidence_grade)
SELECT v.id,'official','Chapter XII: Diseases and Pests of Date Palm',
 'https://www.fao.org/4/Y4360E/y4360e0g.htm','FAO',x.locator,'unknown'
FROM (VALUES
 ('bou_faroua_date_mite','Section 6.3: Bou Faroua'),
 ('carob_moth_date_damage','Section 6.4: Carob moth'),
 ('omphalia_root_rot','Section 2.7: Omphalia root rot'),
 ('al_wijam_unfruitfulness','Section 3.2: Al Wijam'),
 ('brittle_leaves_disorder','Section 3.3: Brittle leaves disease'),
 ('date_fruit_rot','Section 2.9: Fruit rot'),
 ('barhee_crown_bending_disorder','Section 5.4: Barhee disorder'),
 ('crosscuts_fruit_stalk_disorder','Section 5.2: Crosscuts'),
 ('blacknose_fruit_disorder','Section 5.1: Blacknose')
) AS x(entry_slug,locator)
JOIN public.sarina_agri_knowledge_entries e ON e.entry_slug=x.entry_slug
JOIN public.sarina_agri_knowledge_versions v ON v.entry_id=e.id AND v.version_no=1 AND v.language_code='fa'
WHERE NOT EXISTS (
 SELECT 1 FROM public.sarina_agri_knowledge_evidence s
 WHERE s.knowledge_version_id=v.id AND s.source_uri='https://www.fao.org/4/Y4360E/y4360e0g.htm'
 AND s.citation_locator=x.locator
);

COMMIT;

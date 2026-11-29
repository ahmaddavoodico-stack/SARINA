-- Additional date-palm nutrient and water/soil knowledge drafts.
-- Palm-extension sources are applicability-limited; no fertilizer dose is prescribed.
BEGIN;

INSERT INTO public.sarina_agri_knowledge_entries
(topic_id,entry_slug,entry_type,crop_code,risk_level,answer_mode,applicability)
SELECT t.id,x.entry_slug,x.entry_type,'date_palm','medium','answer_with_caution',x.applicability
FROM (VALUES
 ('potassium_deficiency','nutrient_deficiency','{"plant_parts":["oldest_fronds","leaflets"],"scope_note":"Palm-wide extension guidance; verify Phoenix dactylifera-specific pattern and local tests."}'::jsonb),
 ('magnesium_deficiency','nutrient_deficiency','{"plant_parts":["older_fronds","mid_canopy"],"scope_note":"UF/IFAS specifically discusses Phoenix spp.; coexisting potassium deficiency can alter symptoms."}'::jsonb),
 ('iron_deficiency_root_aeration','nutrient_deficiency','{"plant_parts":["newest_fronds","root_zone"],"scope_note":"Palm-wide guidance; poor aeration and root injury are key differentials."}'::jsonb),
 ('boron_deficiency','nutrient_deficiency','{"plant_parts":["spear_leaf","new_fronds","inflorescence"],"scope_note":"Symptoms vary across palm species; Phoenix roebelenii examples are not automatically equivalent to P. dactylifera."}'::jsonb),
 ('salinity_drainage_stress','abiotic_disorder','{"plant_parts":["root_zone","whole_tree"],"scope_note":"Date-palm-specific FAO reference; thresholds require current local water/soil tests and drainage context."}'::jsonb),
 ('prolonged_water_stress','abiotic_disorder','{"plant_parts":["whole_tree","fronds","fruit"],"scope_note":"Date-palm-specific reference; actual requirement varies by climate, soil, tree age and production system."}'::jsonb)
) AS x(entry_slug,entry_type,applicability)
JOIN public.sarina_agri_knowledge_topics t ON t.topic_slug =
 CASE WHEN x.entry_type='nutrient_deficiency' THEN 'date_palm.nutrition' ELSE 'date_palm.soil_water' END
ON CONFLICT (topic_id,entry_slug) DO NOTHING;

INSERT INTO public.sarina_agri_knowledge_versions
(entry_id,version_no,language_code,canonical_name,scientific_name,common_names,synonyms,summary,
 symptoms,differential_diagnosis,causal_factors,favorable_conditions,diagnostic_protocol,
 management_prevention,management_cultural,management_biological,management_chemical,
 safety_and_regulatory_notes,yield_impact,confidence,evidence_grade,status)
SELECT e.id,1,'fa',x.canonical_name,x.scientific_name,x.common_names,x.synonyms,x.summary,
 x.symptoms,x.differential_diagnosis,x.causes,'[]'::jsonb,x.diagnostics,
 x.prevention,'[]'::jsonb,'[]'::jsonb,'[]'::jsonb,x.safety_notes,x.yield_impact,0.500,'unknown','draft'
FROM (VALUES
 ('potassium_deficiency','کمبود پتاسیم در نخل خرما',NULL::text,
  ARRAY['کمبود K','زردی و سوختگی برگ‌های پیر']::text[],ARRAY['Potassium deficiency','K deficiency']::text[],
  'کمبود پتاسیم در نخل‌ها معمولاً ابتدا در برگ‌های مسن‌تر دیده می‌شود. الگوی لکه‌های زرد، نکروز حاشیه یا نوک برگچه‌ها و خشکیدگی زودرس ممکن است دیده شود؛ علائم در گونه‌ها متفاوت‌اند و تشخیص فقط از روی زردی ممکن نیست.',
  '[{"signs":["شروع علائم در برگ‌های قدیمی‌تر","لکه‌های زرد یا نارنجی و در برخی گونه‌ها نکروز حاشیه یا نوک برگچه","خشکیدگی و کاهش ماندگاری برگ‌های مسن در کمبود شدید"]}]'::jsonb,
  '[{"condition":"کمبود منیزیم","distinction":"کمبود Mg معمولاً نوار زرد پهن در حاشیه برگ‌های مسن با بخش مرکزی سبز ایجاد می‌کند؛ K می‌تواند با نکروز نوک برگچه همراه باشد."},{"condition":"شوری، بیماری برگ یا آسیب ریشه","distinction":"نیازمند بررسی الگوی پراکنش و آزمایش آب/خاک/برگ است."}]'::jsonb,
  '[{"factor":"دسترسی ناکافی به پتاسیم یا محدودیت جذب","role":"علت احتمالی؛ باید با نمونه‌برداری و سابقه کوددهی بررسی شود."}]'::jsonb,
  '[{"step":1,"action":"ثبت سن برگ‌های درگیر و الگوی لکه/نکروز"},{"step":2,"action":"بررسی همزمان علائم Mg و وضعیت آبیاری و ریشه"},{"step":3,"action":"تأیید با ارزیابی متخصص و نمونه‌برداری برگ مناسب"}]'::jsonb,
  '[{"action":"حفظ تعادل تغذیه‌ای و پرهیز از هرس برگ‌های نیمه‌سبز بدون ضرورت"},{"action":"بررسی زهکشی، شوری و شرایط ریشه پیش از نسبت‌دادن علائم به کمبود"}]'::jsonb,
  'منابع UF/IFAS و UC IPM عمدتاً راهنمای عمومی نخل‌ها هستند؛ الگوی رقم و شرایط محلی خرمای خوراکی باید توسط متخصص تأیید شود. هیچ مقدار کود در این مدخل توصیه نمی‌شود.',
  '{"impact_level":"moderate_to_high_if_severe","yield_effect":"کاهش سطح برگ فعال و رشد می‌تواند عملکرد را محدود کند؛ اثر عددی برای رقم و منطقه باید جداگانه اندازه‌گیری شود."}'::jsonb),
 ('magnesium_deficiency','کمبود منیزیم در نخل خرما',NULL::text,
  ARRAY['کمبود Mg','زردی حاشیه برگ‌های پیر']::text[],ARRAY['Magnesium deficiency','Mg deficiency']::text[],
  'کمبود منیزیم در برگ‌های مسن به‌صورت نوارهای زرد پهن در حاشیه برگچه‌ها همراه با سبز ماندن بخش مرکزی دیده می‌شود. منبع UF/IFAS به Phoenix spp. اشاره می‌کند و هشدار می‌دهد که نکروز نوک برگ در خرما ممکن است از کمبود همزمان پتاسیم باشد.',
  '[{"signs":["نوار زرد پهن در حاشیه برگ‌های مسن","سبز ماندن بخش مرکزی برگچه‌ها","در موارد شدید کاهش بخش سبز به محور و قسمت‌های مجاور برگچه"]}]'::jsonb,
  '[{"condition":"کمبود پتاسیم همزمان","distinction":"در Phoenix spp. نکروز نوک برگچه‌ها ممکن است از K همزمان باشد؛ Mg و K می‌توانند در تاج‌های مختلف یک درخت همزمان دیده شوند."},{"condition":"شوری یا پیری طبیعی برگ","distinction":"توزیع علائم در برگ‌های پیر و نتایج آزمایش باید بررسی شود."}]'::jsonb,
  '[{"factor":"کمبود منیزیم یا عدم تعادل جذب عناصر","role":"نیازمند تأیید با سابقه تغذیه و ارزیابی برگ"}]'::jsonb,
  '[{"step":1,"action":"مقایسه برگ‌های مسن، میانی و جوان؛ الگوی حاشیه زرد را ثبت کنید"},{"step":2,"action":"به‌دنبال نشانه‌های همزمان کمبود K باشید"},{"step":3,"action":"نمونه‌برداری برگ از برگ کاملاً توسعه‌یافته طبق دستور آزمایشگاه/متخصص"}]'::jsonb,
  '[{"action":"بررسی توازن عناصر در برنامه تغذیه و کیفیت آب"},{"action":"از اصلاح تک‌عنصری بدون تشخیص و بررسی نسبت عناصر پرهیز شود"}]'::jsonb,
  'UF/IFAS توضیح می‌دهد که در Phoenix spp. نکروز نوک برگچه می‌تواند به کمبود K همزمان مربوط باشد. نتایج باید برای رقم و شرایط محلی خرما تطبیق داده شود؛ دوز کود ارائه نمی‌شود.',
  '{"impact_level":"moderate","yield_effect":"کمبود شدید می‌تواند سلامت برگ‌های پیر و رشد عمومی را تضعیف کند؛ اثر مستقیم بر عملکرد باید با داده مزرعه سنجیده شود."}'::jsonb),
 ('iron_deficiency_root_aeration','کلروز آهن و اختلال جذب آهن در نخل',NULL::text,
  ARRAY['کمبود آهن','کلروز برگ‌های جوان']::text[],ARRAY['Iron deficiency','Fe chlorosis']::text[],
  'کمبود آهن در نخل‌ها معمولاً روی برگ‌های تازه به‌صورت زردی یکنواخت یا بین‌رگبرگی ظاهر می‌شود در حالی که برگ‌های قدیمی‌تر سبز می‌مانند. در نخل‌ها ضعف تهویه خاک و آسیب ریشه از علل مهم اختلال جذب آهن هستند؛ زردی به‌تنهایی اثبات کمبود آهن نیست.',
  '[{"signs":["کلروز یکنواخت یا بین‌رگبرگی برگ‌های تازه","سبز ماندن برگ‌های قدیمی در مراحل اولیه","در موارد شدید رشد کند و نکروز نوک برگچه‌های جوان"]}]'::jsonb,
  '[{"condition":"کمبود منگنز یا گوگرد","distinction":"الگوی رگه‌ها، نکروز و موقعیت علائم در برگ جوان باید بررسی شود."},{"condition":"ماندابی‌شدن و پوسیدگی ریشه","distinction":"می‌تواند جذب آهن را مختل کند و علائم مشابه ایجاد کند."}]'::jsonb,
  '[{"factor":"کمبود تهویه و تنفس ریشه","role":"عامل مهم محدودکننده جذب آهن در نخل‌ها"},{"factor":"آسیب ریشه یا پوسیدگی ریشه","role":"سطح جذب مؤثر را کاهش می‌دهد."}]'::jsonb,
  '[{"step":1,"action":"مشخص‌کردن اینکه علائم در برگ‌های جدید است یا قدیمی"},{"step":2,"action":"بررسی ماندابی‌شدن، فشردگی خاک، عمق کاشت و سلامت ریشه"},{"step":3,"action":"ارزیابی آب و خاک و نمونه‌برداری هدفمند با راهنمایی متخصص"}]'::jsonb,
  '[{"action":"اصلاح علت ضعف تهویه و زهکشی پیش از اقدام تغذیه‌ای"},{"action":"بررسی آسیب ریشه و جلوگیری از آبیاری ماندابی"}]'::jsonb,
  'منبع UF/IFAS بیان می‌کند که در نخل‌ها کمبود آهن اغلب ناشی از ضعف تهویه یا آسیب ریشه است، نه صرفاً کمبود آهن کل خاک. کودهای کلاته می‌توانند در دوز بالا گیاه‌سوز باشند؛ هیچ دوزی در این مدخل ارائه نمی‌شود.',
  '{"impact_level":"moderate_to_severe_if_chronic","yield_effect":"کلروز شدید و ضعف مریستم می‌تواند رشد و باردهی را محدود کند؛ عدد عملکرد بدون تشخیص علت قابل برآورد نیست."}'::jsonb),
 ('boron_deficiency','کمبود بور در نخل خرما',NULL::text,
  ARRAY['کمبود B','بدشکلی برگ‌های مرکزی']::text[],ARRAY['Boron deficiency','B deficiency']::text[],
  'کمبود بور در نخل‌ها می‌تواند در برگ‌های تازه و در حال تشکیل بروز کند؛ خمیدگی نوک برگچه، کوتاه‌شدگی یا بازنشدن برگ نیز گزارش شده است. نشانه‌ها بین گونه‌های نخل تفاوت دارند و نمونه‌های Phoenix roebelenii را نباید بی‌واسطه معادل خرمای خوراکی دانست.',
  '[{"signs":["خمیدگی غیرعادی نوک برگچه‌های تازه در برخی گونه‌ها","بریدگی یا نکروز نوک برگچه‌ها به شکل V در برخی الگوها","بازنشدن برگ نیزه‌ای یا بدشکلی رشد مرکزی در کمبود مزمن","در برخی نخل‌ها نکروز گل‌آذین یا ریزش زودرس میوه"]}]'::jsonb,
  '[{"condition":"کمبود منگنز یا آسیب جوانه انتهایی","distinction":"محل شروع علائم و الگوی برگ‌های جدید و بررسی متخصص لازم است."},{"condition":"آسیب فیزیکی برگ‌های مرکزی","distinction":"باید سابقه آسیب و وضعیت جوانه انتهایی بررسی شود."}]'::jsonb,
  '[{"factor":"کمبود بور قابل جذب","role":"ممکن است با خشکی خاک، pH بالا یا آبشویی شدید ارتباط داشته باشد."}]'::jsonb,
  '[{"step":1,"action":"ثبت شکل برگ‌های تازه و وضعیت بازشدن برگ نیزه‌ای"},{"step":2,"action":"بررسی سابقه خشکی، بارندگی/آبشویی و کیفیت آب"},{"step":3,"action":"تأیید متخصص؛ علائم گونه‌های مختلف نخل را به خرمای خوراکی تعمیم ندهید."}]'::jsonb,
  '[{"action":"پایش رشد برگ‌های جدید و بررسی تعادل تغذیه و آب"},{"action":"از مصرف خودسرانه بور خودداری شود."}]'::jsonb,
  'فاصله بین کمبود و سمیت بور کم است و مصرف بیش از حد می‌تواند به نخل آسیب بزند. توصیه‌های UF/IFAS برای گونه‌ها و اقلیم‌های دیگر نسخه اجرایی برای رقم برحی ایران نیست؛ هیچ دوزی ارائه نمی‌شود.',
  '{"impact_level":"variable","yield_effect":"کمبود شدید ممکن است رشد جوانه و تشکیل گل‌آذین/میوه را مختل کند؛ اثر رقم‌ویژه نیازمند داده محلی است."}'::jsonb),
 ('salinity_drainage_stress','تنش شوری و زهکشی نامناسب در نخلستان',NULL::text,
  ARRAY['تجمع نمک','ماندابی‌شدن','اختلال زهکشی']::text[],ARRAY['Soil salinity','Poor drainage','Waterlogging']::text[],
  'نخل خرما می‌تواند در خاک‌های متنوع رشد کند، اما در خاک شور یا آب شور، زهکشی و امکان آبشویی نمک تعیین‌کننده‌اند. سطح ایستابی بالا، زهکشی ضعیف و تبخیر زیاد می‌توانند نمک را در ناحیه ریشه متمرکز کنند؛ آبیاری باید همراه با زهکشی ارزیابی شود.',
  '[{"signs":["ضعف عمومی یا افت رشد در بخش‌هایی از باغ","تجمع نمک یا شوره سطحی در نقاط کم‌زهکش","زردی و خشکیدگی برگ همراه با علائم تنش ریشه","تفاوت رشد در نقاط مرتفع و گود مزرعه"]}]'::jsonb,
  '[{"condition":"خشکی یا کم‌آبی","distinction":"خشکی و شوری می‌توانند همزمان باشند؛ EC آب و عصاره اشباع خاک و رطوبت ناحیه ریشه باید اندازه‌گیری شود."},{"condition":"کمبود تغذیه‌ای","distinction":"شوری می‌تواند جذب عناصر را مختل کند؛ زردی برگ به‌تنهایی علت را مشخص نمی‌کند."}]'::jsonb,
  '[{"factor":"تجمع نمک در ناحیه ریشه","role":"کاهش جذب آب و اختلال فیزیولوژیک"},{"factor":"سطح ایستابی بالا و زهکشی ضعیف","role":"تسهیل تجمع نمک و کاهش تهویه ریشه"}]'::jsonb,
  '[{"step":1,"action":"اندازه‌گیری EC و ترکیب یونی آب آبیاری"},{"step":2,"action":"نمونه‌برداری خاک در چند عمق و نقاط مختلف قطعه برای EC، pH و سدیم"},{"step":3,"action":"بررسی عمق سطح ایستابی و پیوستگی زهکش‌ها"},{"step":4,"action":"تعیین امکان آبشویی فقط پس از ارزیابی زهکشی و کیفیت آب"}]'::jsonb,
  '[{"action":"ارزیابی و نگهداری زهکش‌های اصلی و فرعی"},{"action":"هماهنگ‌کردن آبیاری و زهکشی بر اساس نتایج آزمایش و بافت خاک"},{"action":"ثبت تغییرات EC آب و خاک در طول فصل"}]'::jsonb,
  'آستانه‌های عددی منابع تاریخی FAO نباید بدون آزمایش محلی، عمق نمونه‌برداری، نوع خاک و ظرفیت زهکشی به‌عنوان نسخه اجرایی استفاده شوند. آبشویی بدون خروج آب می‌تواند مشکل را تشدید کند.',
  '{"impact_level":"high_if_persistent","yield_effect":"شوری و ماندابی‌شدن پایدار می‌تواند رشد و عملکرد را کاهش دهد؛ افت محصول باید با اندازه‌گیری قطعه‌ای سنجیده شود."}'::jsonb),
 ('prolonged_water_stress','تنش کم‌آبی طولانی‌مدت نخل خرما',NULL::text,
  ARRAY['کم‌آبی مزمن','تنش خشکی']::text[],ARRAY['Prolonged water stress','Drought stress']::text[],
  'نیاز آبی نخل به اقلیم، تبخیر، سن درخت، خاک، تراکم و مرحله رشد وابسته است. منبع FAO گزارش می‌کند که تنش آبی طولانی رشد و عملکرد را کاهش می‌دهد و تداوم چندساله آن می‌تواند به خشکیدگی و مرگ نخل منجر شود.',
  '[{"signs":["کاهش رشد برگ و تاج","خشکیدگی زودرس برگچه‌ها","افت تشکیل یا وزن خوشه در کنار سایر عوامل","تفاوت علائم بین ابتدا و انتهای مسیر آبیاری"]}]'::jsonb,
  '[{"condition":"شوری و گرفتگی/نارسایی شبکه آبیاری","distinction":"ممکن است آب موجود باشد اما جذب به علت شوری، توزیع نامتوازن یا آسیب ریشه محدود شود."},{"condition":"بیماری ریشه یا تنه","distinction":"خشکیدگی برگ به‌تنهایی تنش خشکی را ثابت نمی‌کند."}]'::jsonb,
  '[{"factor":"کمبود آب قابل جذب در ناحیه ریشه","role":"محدودکردن رشد و فرایندهای تولیدی"}]'::jsonb,
  '[{"step":1,"action":"ثبت حجم و زمان‌بندی آب ورودی و نقاط انتهایی آبیاری"},{"step":2,"action":"بررسی رطوبت خاک در چند عمق و نقاط مختلف قطعه"},{"step":3,"action":"بررسی EC آب/خاک و عملکرد زهکش‌ها"},{"step":4,"action":"مقایسه تغییرات رشد و عملکرد در چند فصل"}]'::jsonb,
  '[{"action":"تنظیم آبیاری بر اساس داده خاک، آب و هوا و مرحله رشد"},{"action":"بررسی یکنواختی توزیع آب در کل قطعه"},{"action":"جلوگیری از تنش مزمن و همزمان بررسی زهکشی"}]'::jsonb,
  'عدد عمومی آب مصرفی یا برنامه آبیاری برای همه نخلستان‌ها توصیه نمی‌شود. مقدار باید با اقلیم، بافت خاک، سن درخت، تراکم و زهکشی همان مزرعه محاسبه شود.',
  '{"impact_level":"high_if_prolonged","yield_effect":"افت رشد و عملکرد و در تنش چندساله احتمال خشکیدگی و مرگ نخل؛ برآورد عددی نیازمند داده مزرعه است."}'::jsonb)
) AS x(entry_slug,canonical_name,scientific_name,common_names,synonyms,summary,symptoms,differential_diagnosis,causes,diagnostics,prevention,safety_notes,yield_impact)
JOIN public.sarina_agri_knowledge_entries e ON e.entry_slug=x.entry_slug
ON CONFLICT (entry_id,version_no,language_code) DO NOTHING;

INSERT INTO public.sarina_agri_knowledge_evidence
(knowledge_version_id,source_type,source_title,source_uri,publisher,citation_locator,evidence_grade)
SELECT v.id,x.source_type,x.source_title,x.source_uri,x.publisher,x.locator,'unknown'
FROM (VALUES
 ('potassium_deficiency','extension_service','Potassium Deficiency in Palms','https://ask.ifas.ufl.edu/publication/ep269','University of Florida IFAS Extension','Symptoms and diagnosis; species-specific transfer requires review'),
 ('potassium_deficiency','extension_service','Mineral Deficiencies and Toxicities in Palms','https://ipm.ucanr.edu/home-and-landscape/mineral-deficiencies-and-toxicities-in-palms/','UC Statewide IPM Program','Common palm nutrient deficiency patterns and laboratory verification'),
 ('magnesium_deficiency','extension_service','Magnesium Deficiency in Palms','https://ask.ifas.ufl.edu/publication/ep266','University of Florida IFAS Extension','Phoenix spp. leaf symptom pattern and K/Mg overlap'),
 ('magnesium_deficiency','extension_service','Common Nutrient Deficiency Symptoms','https://ipm.ucanr.edu/home-and-landscape/common-nutrient-deficiency-symptoms/','UC Statewide IPM Program','Magnesium deficiency in palms, especially date palms'),
 ('iron_deficiency_root_aeration','extension_service','Iron Deficiency in Palms','https://ask.ifas.ufl.edu/publication/ep265','University of Florida IFAS Extension','Symptoms, root aeration and differential diagnosis'),
 ('boron_deficiency','extension_service','Boron Deficiency in Palms','https://ask.ifas.ufl.edu/publication/ep264','University of Florida IFAS Extension','New leaf symptoms, species variation and toxicity caution'),
 ('salinity_drainage_stress','official','Chapter VI: Land Preparation, Planting Operation and Fertilisation Requirements','https://www.fao.org/4/Y4360E/y4360e0a.htm','FAO','Soil quality, salinity, drainage and leaching'),
 ('salinity_drainage_stress','official','Chapter XII: Diseases and Pests of Date Palm','https://www.fao.org/4/Y4360E/y4360e0g.htm','FAO','Water stress, salinity and drainage discussion'),
 ('prolonged_water_stress','official','Chapter XII: Diseases and Pests of Date Palm','https://www.fao.org/4/Y4360E/y4360e0g.htm','FAO','Water stress and growth/yield decline')
) AS x(entry_slug,source_type,source_title,source_uri,publisher,locator)
JOIN public.sarina_agri_knowledge_entries e ON e.entry_slug=x.entry_slug
JOIN public.sarina_agri_knowledge_versions v ON v.entry_id=e.id AND v.version_no=1 AND v.language_code='fa'
WHERE NOT EXISTS (
 SELECT 1 FROM public.sarina_agri_knowledge_evidence s
 WHERE s.knowledge_version_id=v.id AND s.source_uri=x.source_uri
 AND s.citation_locator=x.locator
);

COMMIT;

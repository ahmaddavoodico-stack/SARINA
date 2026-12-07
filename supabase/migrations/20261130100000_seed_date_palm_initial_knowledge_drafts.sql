-- Initial source-attributed date-palm knowledge pack.
-- These are DRAFT records only. Retrieval returns published versions only.
BEGIN;

INSERT INTO public.sarina_agri_knowledge_entries
(topic_id,entry_slug,entry_type,crop_code,risk_level,answer_mode,applicability)
SELECT t.id,x.entry_slug,x.entry_type,'date_palm',x.risk_level,x.answer_mode,x.applicability
FROM (VALUES
 ('red_palm_weevil','pest','high','must_escalate','{"plant_parts":["trunk","offshoot_base","leaf_bases"],"scope_note":"Regional presence must be verified."}'::jsonb),
 ('white_scale','pest','medium','answer_with_caution','{"plant_parts":["leaflets","rachis","fruit"],"scope_note":"Severity and local importance vary."}'::jsonb),
 ('bayoud_disease','disease','high','must_escalate','{"plant_parts":["fronds","vascular_system","roots","terminal_bud"],"scope_note":"Do not infer local presence from a global reference."}'::jsonb),
 ('black_scorch','disease','high','must_escalate','{"plant_parts":["fronds","inflorescences","heart","trunk","terminal_bud"]}'::jsonb),
 ('graphiola_leaf_spot','disease','medium','answer_with_caution','{"plant_parts":["pinnae","rachis","leaf_base"],"environment":["humid_conditions"]}'::jsonb),
 ('khamedj_inflorescence_rot','disease','medium','answer_with_caution','{"plant_parts":["spathe","inflorescence","flowers"],"environment":["warm_humid","prolonged_rain"]}'::jsonb)
) AS x(entry_slug,entry_type,risk_level,answer_mode,applicability)
JOIN public.sarina_agri_knowledge_topics t ON t.topic_slug =
 CASE WHEN x.entry_type='pest' THEN 'date_palm.pests' ELSE 'date_palm.diseases' END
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
 ('red_palm_weevil','سرخرطومی حنایی خرما','Rhynchophorus ferrugineus',
  ARRAY['سرخرطومی قرمز نخل']::text[],ARRAY['Red palm weevil','RPW']::text[],
  'آفت حفار ساقه و پایه نخل؛ لاروها در بافت داخلی تونل ایجاد می‌کنند. این مدخل فقط برای غربالگری اولیه است و تشخیص باید با بازدید متخصص انجام شود.',
  '[{"signs":["ترشح مایع قهوه‌ای از سوراخ‌ها یا زخم تنه","الیاف جویده‌شده و بقایای مرطوب","بوی تخمیر یا پوسیدگی","سوراخ در محل پایه پاجوش یا زخم هرس","در آلودگی شدید ضعف برگ‌های مرکزی و تخریب تنه"]}]'::jsonb,
  '[{"condition":"آسیب مکانیکی یا سایر آفات حفار","distinction":"نشانه‌ها همپوشانی دارند؛ وجود سوراخ به‌تنهایی گونه آفت را ثابت نمی‌کند."}]'::jsonb,
  '[{"factor":"لارو Rhynchophorus ferrugineus","role":"عامل تخریب بافت داخلی نخل"}]'::jsonb,
  '[{"step":1,"action":"بازرسی پایه تنه، محل اتصال پاجوش، زخم‌ها و قاعده برگ‌ها"},{"step":2,"action":"ثبت عکس ترشحات، الیاف و وضعیت تاج؛ تنه را بدون متخصص باز نکنید."},{"step":3,"action":"ارجاع فوری مورد مشکوک به کارشناس حفظ نباتات و رعایت مقررات قرنطینه"}]'::jsonb,
  '[{"action":"پایش منظم، بهداشت باغ، بازرسی پاجوش ورودی و رعایت محدودیت جابه‌جایی مواد گیاهی"}]'::jsonb,
  'هر اقدام کنترلی باید بر اساس تشخیص و دستورالعمل رسمی جاری منطقه باشد؛ هیچ سم یا دوزی در این مدخل توصیه نمی‌شود.',
  '{"impact_level":"potentially_severe","yield_effect":"کاهش عملکرد و در آلودگی شدید از دست رفتن کامل درخت؛ مقدار عددی نیازمند داده محلی است. "}'::jsonb),
 ('white_scale','شپشک سفید خرما','Parlatoria blanchardii',
  ARRAY['شپشک سفید نخل']::text[],ARRAY['White scale','Parlatoria scale']::text[],
  'آفت مکنده روی برگچه‌ها، محور برگ و گاهی میوه؛ در آلودگی شدید پوشش فلس‌مانند و لکه‌های رنگ‌پریده دیده می‌شود.',
  '[{"signs":["پوشش‌های فلس‌مانند روی برگچه و محور برگ","لکه‌های رنگ‌پریده زیر محل تغذیه","زردی برگچه در آلودگی شدید"]}]'::jsonb,
  '[{"condition":"شوری یا کمبود عناصر","distinction":"زردی به‌تنهایی کافی نیست؛ خود آفت یا آثار تغذیه باید دیده شود."}]'::jsonb,
  '[{"factor":"Parlatoria blanchardii","role":"آفت مکنده"}]'::jsonb,
  '[{"step":1,"action":"بازرسی زیر برگچه‌ها، محور برگ و میوه با ذره‌بین"},{"step":2,"action":"ثبت درصد برگ‌ها و خوشه‌های درگیر"},{"step":3,"action":"تأیید گونه توسط متخصص در صورت نیاز به کنترل"}]'::jsonb,
  '[{"action":"پایش جمعیت و حفظ دشمنان طبیعی؛ از اقدام شیمیایی بدون تشخیص پرهیز شود."}]'::jsonb,
  'هیچ سم یا دوزی توصیه نمی‌شود؛ فرآورده باید برای آفت و محصول در همان کشور ثبت شده باشد.',
  '{"impact_level":"moderate_to_high_in_severe_infestation","yield_effect":"آلودگی شدید می‌تواند سلامت برگ و کیفیت میوه را کاهش دهد؛ افت محصول باید اندازه‌گیری شود."}'::jsonb),
 ('bayoud_disease','بیماری بیوض خرما','Fusarium oxysporum f. sp. albedinis',
  ARRAY['بیوض']::text[],ARRAY['Bayoud','Fusarium wilt of date palm']::text[],
  'بیماری آوندی قارچی گزارش‌شده در برخی مناطق شمال آفریقا؛ نشانه‌های شاخص شامل خاکستری‌شدن برگ در تاج میانی و خشکیدگی نامتقارن برگچه‌هاست. تأیید آزمایشگاهی ضروری است.',
  '[{"signs":["خاکستری‌شدن برگ در تاج میانی","خشکیدگی برگچه‌ها از یک سمت و سپس سمت دیگر","نوار قهوه‌ای طولی روی محور برگ","پیشرفت علائم به برگ‌های مجاور و احتمال آسیب جوانه انتهایی"]}]'::jsonb,
  '[{"condition":"تنش شوری، اختلال تغذیه‌ای یا سایر پژمردگی‌ها","distinction":"الگوی علائم می‌تواند همپوشانی داشته باشد؛ تشخیص قطعی آزمایشگاهی لازم است."}]'::jsonb,
  '[{"factor":"Fusarium oxysporum f. sp. albedinis","role":"عامل بیماری‌زا"}]'::jsonb,
  '[{"step":1,"action":"ثبت محل شروع علائم و ترتیب خشکیدگی برگچه‌ها"},{"step":2,"action":"بررسی سابقه ورود پاجوش یا خاک از مناطق دیگر"},{"step":3,"action":"نمونه‌برداری و تأیید آزمایشگاهی؛ مواد گیاهی مشکوک جابه‌جا نشود."}]'::jsonb,
  '[{"action":"رعایت قرنطینه و جلوگیری از جابه‌جایی پاجوش، خاک و بقایای مشکوک"},{"action":"گزارش سریع مورد مشکوک به مرجع حفظ نباتات منطقه"}]'::jsonb,
  'منبع FAO تشخیص قطعی را وابسته به آزمایش تخصصی می‌داند و حضور بیماری در مزرعه یا منطقه خاص را نمی‌توان از این مدخل نتیجه گرفت.',
  '{"impact_level":"potentially_catastrophic","yield_effect":"در صورت ابتلای واقعی افت شدید باردهی و مرگ درخت ممکن است؛ مقدار عددی وابسته به منطقه است."}'::jsonb),
 ('black_scorch','بیماری سوختگی سیاه نخل خرما','Ceratocystis paradoxa (syn. Thielaviopsis paradoxa)',
  ARRAY['مدژنون','سوختگی سیاه']::text[],ARRAY['Black scorch','Medjnoon']::text[],
  'بیماری قارچی با نشانه‌های نکروز تیره و سخت در برگ، گل‌آذین، تنه یا جوانه انتهایی؛ تشخیص عامل نیازمند بررسی تخصصی است.',
  '[{"signs":["ضایعات قهوه‌ای تیره تا سیاه و سخت با ظاهر زغالی","نکروز برگ جوان یا گل‌آذین","پوسیدگی جوانه انتهایی یا قلب در موارد شدید"]}]'::jsonb,
  '[{"condition":"سایر پوسیدگی‌های تاج یا آسیب مکانیکی","distinction":"محل ضایعه و شواهد آزمایشگاهی باید مقایسه شود."}]'::jsonb,
  '[{"factor":"Ceratocystis paradoxa / Thielaviopsis paradoxa","role":"عامل گزارش‌شده"}]'::jsonb,
  '[{"step":1,"action":"ثبت محل و گستره ضایعات"},{"step":2,"action":"بررسی زخم و سابقه هرس"},{"step":3,"action":"ارجاع نمونه برای تشخیص تخصصی"}]'::jsonb,
  '[{"action":"بهداشت باغ، کاهش زخم‌های غیرضروری و ضدعفونی ابزار طبق پروتکل محلی"}]'::jsonb,
  'توصیه‌های شیمیایی قدیمی در این مدخل بازنشر نمی‌شوند؛ هر اقدام باید مطابق تشخیص و ثبت رسمی جاری باشد.',
  '{"impact_level":"high_if_crown_or_heart_affected","yield_effect":"آسیب گل‌آذین و جوانه انتهایی می‌تواند باردهی را کاهش دهد."}'::jsonb),
 ('graphiola_leaf_spot','لکه‌برگی گرافیولا خرما','Graphiola phoenicis',
  ARRAY['لکه‌برگی نخل']::text[],ARRAY['Graphiola leaf spot','False smut']::text[],
  'بیماری قارچی برگ با ساختارهای بارده کوچک زرد-قهوه‌ای تا سیاه؛ باید از کمبودهای تغذیه‌ای و سایر لکه‌برگی‌ها تفکیک شود.',
  '[{"signs":["نقاط یا برجستگی‌های کوچک زرد، قهوه‌ای یا سیاه روی برگچه","ساختارهای بارده قابل مشاهده روی برگ‌های درگیر","گزارش تراکم بیشتر روی برگ‌های مسن‌تر"]}]'::jsonb,
  '[{"condition":"کمبود عناصر غذایی","distinction":"زردی عمومی بدون ساختارهای بارده مشخص می‌تواند منشأ تغذیه‌ای داشته باشد؛ آزمایش برگ و خاک کمک‌کننده است."}]'::jsonb,
  '[{"factor":"Graphiola phoenicis","role":"قارچ عامل بیماری"}]'::jsonb,
  '[{"step":1,"action":"بررسی دو سطح برگچه و برگ‌های مسن برای ساختارهای بارده"},{"step":2,"action":"ثبت عکس نزدیک و مقایسه با علائم تغذیه‌ای"},{"step":3,"action":"تأیید متخصص در موارد شدید یا مبهم"}]'::jsonb,
  '[{"action":"پایش شدت بیماری و ارزیابی جداگانه تغذیه و شوری در صورت ضعف عمومی"},{"action":"از هرس افراطی برگ‌های سالم پرهیز شود."}]'::jsonb,
  'شدت بیماری و اهمیت اقتصادی به اقلیم وابسته است؛ نتایج UF/IFAS در فضای سبز فلوریدا نباید بدون تطبیق به نخلستان تولیدی تعمیم داده شود.',
  '{"impact_level":"variable","yield_effect":"در شرایط مساعد و آلودگی شدید، کاهش عمر برگ می‌تواند عملکرد را کاهش دهد؛ شدت محلی باید اندازه‌گیری شود."}'::jsonb),
 ('khamedj_inflorescence_rot','پوسیدگی گل‌آذین خرما (خامج)','Mauginiella scaettae',
  ARRAY['خامج','خیاس طلع']::text[],ARRAY['Khamedj','Inflorescence rot']::text[],
  'بیماری گل‌آذین که اسپات، گل‌ها و رشته‌های گل‌آذین را درگیر می‌کند؛ در منبع FAO با شرایط گرم و مرطوب و بارندگی طولانی پیش از ظهور اسپات مرتبط است.',
  '[{"signs":["لکه قهوه‌ای یا زنگاری روی اسپات بسته","تخریب بخشی یا تمام گل‌ها و رشته‌ها پس از بازشدن اسپات","خشک‌شدن گل‌آذین و توده‌های پودری قارچ"]}]'::jsonb,
  '[{"condition":"آسیب جوی یا سایر پوسیدگی‌های گل‌آذین","distinction":"ظاهر به‌تنهایی گونه عامل را ثابت نمی‌کند؛ نمونه باید بررسی شود."}]'::jsonb,
  '[{"factor":"Mauginiella scaettae","role":"عامل اصلی گزارش‌شده؛ عوامل قارچی دیگر نیز ممکن است دخیل باشند."}]'::jsonb,
  '[{"step":1,"action":"بازرسی اسپات پیش و پس از بازشدن"},{"step":2,"action":"ثبت رنگ و میزان تخریب گل‌ها"},{"step":3,"action":"ارسال نمونه برای تعیین عامل"}]'::jsonb,
  '[{"action":"بهداشت باغ، پایش اسپات‌ها و دفع ایمن گل‌آذین آلوده طبق نظر متخصص"}]'::jsonb,
  'گزارش‌های خسارت FAO تاریخی‌اند و نباید به‌عنوان برآورد خسارت مزرعه یا شرایط امروز استفاده شوند.',
  '{"impact_level":"high_during_outbreaks","yield_effect":"از بین رفتن گل‌آذین می‌تواند محصول همان فصل را کاهش دهد؛ برآورد بر اساس درصد خوشه‌های درگیر انجام شود."}'::jsonb)
) AS x(entry_slug,canonical_name,scientific_name,common_names,synonyms,summary,symptoms,differential_diagnosis,causes,diagnostics,prevention,safety_notes,yield_impact)
JOIN public.sarina_agri_knowledge_entries e ON e.entry_slug=x.entry_slug
ON CONFLICT (entry_id,version_no,language_code) DO NOTHING;

INSERT INTO public.sarina_agri_knowledge_evidence
(knowledge_version_id,source_type,source_title,source_uri,publisher,citation_locator,evidence_grade)
SELECT v.id,x.source_type,x.source_title,x.source_uri,x.publisher,x.locator,'unknown'
FROM (VALUES
 ('red_palm_weevil','official','Red Palm Weevil: Guidelines on management practices','https://doi.org/10.4060/ca7703en','FAO','2020; guidance for visual inspection and integrated management'),
 ('red_palm_weevil','official','Chapter XII: Diseases and Pests of Date Palm','https://www.fao.org/4/y4360e/y4360e0g.htm','FAO','Sections 6.6 and related illustrations'),
 ('white_scale','official','Chapter XII: Diseases and Pests of Date Palm','https://www.fao.org/4/y4360e/y4360e0g.htm','FAO','Section 6.1: White scale'),
 ('bayoud_disease','official','Chapter XII: Diseases and Pests of Date Palm','https://www.fao.org/4/y4360e/y4360e0g.htm','FAO','Section 2.1: Bayoud disease'),
 ('black_scorch','official','Chapter XII: Diseases and Pests of Date Palm','https://www.fao.org/4/y4360e/y4360e0g.htm','FAO','Section 2.2: Black scorch disease'),
 ('graphiola_leaf_spot','official','Chapter XII: Diseases and Pests of Date Palm','https://www.fao.org/4/y4360e/y4360e0g.htm','FAO','Section 2.5: Graphiola leaf spot'),
 ('graphiola_leaf_spot','extension_service','Graphiola Leaf Spot (False Smut) of Palm','https://ask.ifas.ufl.edu/publication/PP140','University of Florida IFAS Extension','Host range, diagnostic sori and differential concern with nutrient deficiency'),
 ('khamedj_inflorescence_rot','official','Chapter XII: Diseases and Pests of Date Palm','https://www.fao.org/4/y4360e/y4360e0g.htm','FAO','Section 2.6: Khamedj disease')
) AS x(entry_slug,source_type,source_title,source_uri,publisher,locator)
JOIN public.sarina_agri_knowledge_entries e ON e.entry_slug=x.entry_slug
JOIN public.sarina_agri_knowledge_versions v ON v.entry_id=e.id AND v.version_no=1 AND v.language_code='fa'
WHERE NOT EXISTS (
 SELECT 1 FROM public.sarina_agri_knowledge_evidence s
 WHERE s.knowledge_version_id=v.id AND s.source_uri=x.source_uri
 AND s.citation_locator=x.locator
);

COMMIT;

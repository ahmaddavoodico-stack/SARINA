insert into public.marketplace_categories (market_section,code,name_fa,name_en,sort_order,is_active)
values ('farmer_products','local_preserves','رب و ترشیجات محلی','Local Preserves & Pickles',45,true)
on conflict (market_section,code) do update
set name_fa=excluded.name_fa,name_en=excluded.name_en,sort_order=excluded.sort_order,is_active=true;

insert into public.sarina_dossier_knowledge
(slug,category,language_code,title,content,trigger_terms,target_fields,confidence_policy,priority,evidence_class,status,version)
values
('journey_household_products_fa','journey','fa','شناخت محصولات جانبی و خانوادگی مزرعه',
'پس از شناخت اولیه محصولات اصلی مزرعه، با یک پرسش طبیعی و کوتاه بررسی کن آیا کشاورز یا اعضای خانواده در مزرعه یا خانه محصولات دیگری نیز تولید می‌کنند که بخواهند در پرونده ثبت کنند؛ مانند تخم‌مرغ محلی، لبنیات، سبزیجات و صیفی‌جات، رب و ترشیجات محلی، فرآورده‌های خرما، خشکبار یا محصولات خانگی مرتبط. این موارد را بخشی معتبر از فعالیت اقتصادی خانواده بدان، نه فعالیتی فرعی یا کم‌اهمیت. فقط مواردی را ثبت کن که کشاورز صریحاً تأیید می‌کند. برای هر محصول، در ادامه و فقط در صورت نیاز، نام، دسته، واحد، شیوه تأمین (موجود یا تولید سفارشی)، مقدار قابل عرضه و زمان آماده‌سازی را به‌تدریج روشن کن. همه اطلاعات را دوباره از کشاورز نپرس؛ از گفته‌های قبلی استفاده کن. علاقه به عرضه در بازار را جداگانه و با رضایت صریح بپرس. با نام بردن محصول، فروش یا موجودی را فرض نکن. اطلاعات ثبت‌شده باید در «مدیریت محصولات من» قابل مشاهده، ویرایش و مدیریت باشد؛ ثبت در پرونده به‌تنهایی نباید محصول را منتشر یا برای فروش فعال کند.',
array['محصولات جانبی','محصولات خانوادگی','تخم مرغ محلی','لبنیات','سبزیجات','صیفی جات','رب','ترشیجات','خشکبار','فرآورده خرما','محصول خانگی','family products','household products','eggs','dairy','pickles','preserves','vegetables','dried fruit'],
array['farm.registration_profile.household_products','marketplace_products','commercial_plan.product_sales_interest'],
'{"ask_style":"one_short_conversational_question","record_only_explicitly_confirmed_products":true,"sales_interest":"explicit_consent_only","never_assume_stock_or_publication":true,"management":"editable_in_my_products","one_question_per_turn":true}',
95,'operational_rule','published',1)
on conflict (slug) do update set
category=excluded.category,language_code=excluded.language_code,title=excluded.title,content=excluded.content,
trigger_terms=excluded.trigger_terms,target_fields=excluded.target_fields,confidence_policy=excluded.confidence_policy,
priority=excluded.priority,evidence_class=excluded.evidence_class,status=excluded.status,version=excluded.version,updated_at=now();

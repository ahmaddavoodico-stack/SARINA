/**
 * SARINA Agricultural Language Dictionary
 * Shared, deterministic terminology layer for chat, case support and SCI routing.
 * Keep scientific meaning stable across fa/ar/az/en; synonyms are retrieval aids,
 * not evidence that a condition exists on a particular farm.
 */
export type SarinaDictionaryLanguage = "fa" | "ar" | "az" | "en";
export type SarinaDictionaryEntry = {
  id: string;
  category: string;
  fa: string; ar: string; az: string; en: string;
  synonyms: Partial<Record<SarinaDictionaryLanguage, readonly string[]>>;
  routing: readonly string[];
  definition?: Partial<Record<SarinaDictionaryLanguage, string>>;
  source?: { dataset: string; conceptUri?: string; sourceUri?: string; license: string; sourceStatus: "official-labels"; };
};

export const SARINA_DICTIONARY_VERSION = "1.4.0";
export const SARINA_DICTIONARY_LANGUAGES: readonly SarinaDictionaryLanguage[] = ["fa", "ar", "az", "en"];

export const SARINA_AGRICULTURAL_DICTIONARY: readonly SarinaDictionaryEntry[] = [
  {id:"agricultural_water_management",category:"water",fa:"مدیریت آب کشاورزی",ar:"إدارة المياه الزراعية",az:"kənd təsərrüfatında su ehtiyatlarının idarə edilməsi",en:"agricultural water management",synonyms:{fa:["مدیریت منابع آب کشاورزی","مدیریت آب در مزرعه"],ar:["إدارة الموارد المائية الزراعية"],az:["aqrar su idarəçiliyi"],en:["agricultural water resource management"]},routing:["مدیریت آب کشاورزی","agricultural water management","water management"],definition:{fa:"برنامه‌ریزی و مدیریت کمی و کیفی آب برای کاربردهای کشاورزی، از جمله آبیاری و آب موردنیاز دام.",en:"Planning and managing water quantity and quality for agricultural uses, including irrigation and livestock watering."},source:{dataset:"FAO AGROVOC",conceptUri:"http://aims.fao.org/aos/agrovoc/c_e0257e3f",license:"CC-BY-IGO-3.0 for FAO Arabic and English labels; fa/az equivalents and concise paraphrases editorially authored by SARINA",sourceStatus:"official-labels"}},
  {id:"farmer_led_irrigation",category:"irrigation",fa:"آبیاری با راهبری کشاورزان",ar:"الري بقيادة المزارعين",az:"fermerlərin rəhbərlik etdiyi suvarma",en:"farmer-led irrigation",synonyms:{fa:["آبیاری با مدیریت کشاورز"],ar:["إدارة المزارعين للري"],az:["fermerlərin idarə etdiyi suvarma"],en:["farmer-managed irrigation"]},routing:["آبیاری با راهبری کشاورزان","farmer-led irrigation","irrigation"],definition:{fa:"فرایندی که در آن کشاورزان خرد یا تجاری، ایجاد، بهبود یا گسترش کشاورزی آبی را هدایت می‌کنند و ممکن است با بازیگران بیرونی همکاری داشته باشند.",en:"A process in which small-scale or commercial farmers drive the establishment, improvement or expansion of irrigated agriculture, sometimes with external partners."},source:{dataset:"FAO AGROVOC",conceptUri:"http://aims.fao.org/aos/agrovoc/c_283b0d13",license:"CC-BY-IGO-3.0 for FAO Arabic and English labels; fa/az equivalents and concise paraphrases editorially authored by SARINA",sourceStatus:"official-labels"}},
  {id:"irrigation_equipment",category:"irrigation",fa:"تجهیزات آبیاری",ar:"معدات الري",az:"suvarma avadanlığı",en:"irrigation equipment",synonyms:{fa:["وسایل آبیاری","تجهیزات سامانه آبیاری"],ar:["معدات السقي"],az:["suvarma qurğuları"],en:["irrigation devices","irrigation hardware"]},routing:["تجهیزات آبیاری","irrigation equipment","irrigation system"],definition:{fa:"تجهیزاتی که در فرایند آبیاری برای انتقال، توزیع یا اعمال آب به کار می‌روند.",en:"Equipment used during an irrigation process to convey, distribute or apply water."},source:{dataset:"FAO AGROVOC",conceptUri:"http://aims.fao.org/aos/agrovoc/c_3955",license:"CC-BY-IGO-3.0 for FAO Arabic and English labels; fa/az equivalents and concise paraphrases editorially authored by SARINA",sourceStatus:"official-labels"}},
  {id:"soil",category:"soil",fa:"خاک",ar:"التربة",az:"torpaq",en:"soil",synonyms:{fa:["بافت خاک","زمین","خاکم","خاک مزرعه"],ar:["الأرض الزراعية"],az:["yer"],en:["ground","soil profile"]},routing:["خاک","soil"]},
  {id:"soil_texture",category:"soil",fa:"بافت خاک",ar:"قوام التربة",az:"torpağın mexaniki tərkibi",en:"soil texture",synonyms:{fa:["سبکی یا سنگینی خاک","رسی یا شنی بودن خاک"],ar:["نسيج التربة"],az:["gillic","qumlu torpaq"],en:["clay soil","sandy soil","loam"]},routing:["بافت خاک","soil texture","clay","sandy"],definition:{fa:"نسبت ذرات شن، سیلت و رس در بخش ریزدانه خاک.",en:"The relative proportions of sand, silt and clay particles in the fine-earth fraction of soil."},source:{dataset:"FAO AGROVOC",conceptUri:"http://aims.fao.org/aos/agrovoc/c_7199",license:"CC-BY-IGO-3.0 for FAO Arabic and English labels; fa/az equivalents editorially authored by SARINA",sourceStatus:"official-labels"}},
  {id:"soil_water_balance",category:"water_soil",fa:"توازن آب و خاک",ar:"توازن التربة والماء",az:"torpaq-su balansı",en:"soil water balance",synonyms:{fa:["تعادل آب خاک","بیلان آب خاک"],ar:["ميزان الماء في التربة"],az:["torpağın su balansı"],en:["soil water budget"]},routing:["توازن آب و خاک","soil water balance","water balance"],definition:{fa:"تراز میان ورودی‌های آب مانند باران و آبیاری و خروجی‌هایی مانند تبخیر-تعرق، نفوذ عمقی و رواناب.",en:"The balance between water inputs such as rainfall and irrigation and losses such as evapotranspiration, deep percolation and runoff."},source:{dataset:"FAO AGROVOC",conceptUri:"http://aims.fao.org/aos/agrovoc/c_7206",license:"CC-BY-IGO-3.0 for FAO Arabic and English labels; fa/az equivalents editorially authored by SARINA",sourceStatus:"official-labels"}},
  {id:"soil_water_regime",category:"water_soil",fa:"رژیم رطوبتی خاک",ar:"نظم ماء التربة",az:"torpağın su rejimi",en:"soil water regime",synonyms:{fa:["وضعیت رطوبتی خاک","رژیم آب خاک"],ar:["نظام رطوبة التربة"],az:["torpaq su rejimi"],en:["soil moisture regime","soil water regimes"]},routing:["رژیم رطوبتی خاک","soil water regime","soil moisture regime"],definition:{fa:"وضعیت حضور یا نبود آب زیرزمینی و آب قابل استفاده گیاه در خاک طی دوره‌های مختلف سال.",en:"The seasonal presence or absence of groundwater or plant-available water in soil."},source:{dataset:"FAO AGROVOC",conceptUri:"http://aims.fao.org/aos/agrovoc/c_7211",license:"CC-BY-IGO-3.0 for FAO Arabic and English labels; fa/az equivalents editorially authored by SARINA",sourceStatus:"official-labels"}},
  {id:"field_capacity",category:"soil_water",fa:"ظرفیت زراعی خاک",ar:"طاقة الحقل",az:"sahə su tutumu",en:"field capacity",synonyms:{fa:["ظرفیت نگهداری آب خاک پس از زهکشی"],ar:[],az:[],en:["soil field capacity"]},routing:["ظرفیت زراعی خاک","field capacity"],definition:{fa:"مقدار آبی که پس از خیس‌شدن کامل خاک و خروج آب اضافی، در ناحیه ریشه باقی می‌ماند.",en:"The water retained in the root zone after thoroughly wet soil has drained."},source:{dataset:"FAO AGROVOC",conceptUri:"http://aims.fao.org/aos/agrovoc/c_32445",license:"CC-BY-IGO-3.0 for FAO Arabic and English labels; fa/az equivalents editorially authored by SARINA",sourceStatus:"official-labels"}},
  {id:"water_potential",category:"water_soil",fa:"پتانسیل آب",ar:"كمون الماء",az:"su potensialı",en:"water potential",synonyms:{fa:["پتانسیل آبی"],ar:["جهد الماء"],az:["su potensialı"],en:["water energy potential"]},routing:["پتانسیل آب","water potential"],definition:{fa:"معیاری از انرژی آب که جهت و تمایل حرکت آن را بر اثر اسمز، گرانش، فشار و نیروهای ماتریک تعیین می‌کند.",en:"Potential energy of water per unit volume relative to pure water; it describes the tendency of water to move."},source:{dataset:"FAO AGROVOC",conceptUri:"http://aims.fao.org/aos/agrovoc/c_24418",license:"CC-BY-IGO-3.0 for FAO Arabic and English labels; fa/az equivalents editorially authored by SARINA",sourceStatus:"official-labels"}},
  {id:"integrated_soil_fertility_management",category:"nutrition",fa:"مدیریت یکپارچه حاصلخیزی خاک",ar:"الإدارة المتكاملة لخصوبة التربة",az:"torpaq münbitliyinin inteqrasiyalı idarə olunması",en:"integrated soil fertility management",synonyms:{fa:["مدیریت تلفیقی حاصلخیزی خاک"],ar:[],az:[],en:["ISFM"]},routing:["مدیریت یکپارچه حاصلخیزی خاک","integrated soil fertility management","soil fertility management"],definition:{fa:"به‌کارگیری هماهنگ روش‌های مدیریت حاصلخیزی و سازگارکردن آن‌ها با شرایط محلی برای استفاده کارآمدتر از کود و منابع آلی و بهبود بهره‌وری محصول.",en:"Coordinated soil-fertility practices adapted to local conditions to improve fertilizer and organic-resource efficiency and crop productivity."},source:{dataset:"FAO AGROVOC",conceptUri:"http://aims.fao.org/aos/agrovoc/c_8fc04948",license:"CC-BY-IGO-3.0 for FAO Arabic and English labels; fa/az equivalents editorially authored by SARINA",sourceStatus:"official-labels"}},
  {id:"integrated_pest_management",category:"plant_health",fa:"مدیریت تلفیقی آفات",ar:"مكافحة متكاملة للآفات",az:"zərərvericilərə qarşı inteqrirə olunmuş mübarizə",en:"integrated pest management",synonyms:{fa:["IPM","مبارزه تلفیقی با آفات"],ar:["الإدارة المتكاملة للآفات"],az:["IPM"],en:["IPM"]},routing:["مدیریت تلفیقی آفات","integrated pest management","IPM"],definition:{fa:"ترکیب سنجیده روش‌های زراعی، زیستی، فیزیکی و شیمیایی برای مهار آفات، با کمینه‌کردن مصرف و خطر آفت‌کش‌ها.",en:"The careful integration of suitable cultural, biological, physical and chemical methods to keep pest populations and pesticide risks at justified levels."},source:{dataset:"FAO FAOTERM / FAO English–Arabic glossary",sourceUri:"https://www.fao.org/fileadmin/user_upload/faoterm/PDF/OA-en-ar.pdf",license:"Official FAO terminology reference; short labels recorded with attribution; no bulk definition text copied",sourceStatus:"official-labels"}},
  {id:"phytosanitary_certificate",category:"market",fa:"گواهی بهداشت گیاهی",ar:"شهادة الصحة النباتية",az:"fitosanitar sertifikat",en:"phytosanitary certificate",synonyms:{fa:["گواهی قرنطینه گیاهی"],ar:["شهادة الصحة النباتية"],az:[],en:["plant health certificate"]},routing:["گواهی بهداشت گیاهی","phytosanitary certificate"],source:{dataset:"FAO / IPPC ISPM 5 phytosanitary glossary",sourceUri:"https://www.fao.org/fileadmin/user_upload/faoterm/PDF/ISPM_05_2016_Ar_2017-06-21_PostCPM12_InkAm_LRGReviewed.pdf",license:"Official FAO/IPPC glossary reference; short labels recorded with attribution; no bulk definition text copied",sourceStatus:"official-labels"}},
  {id:"phytosanitary_measure",category:"market",fa:"اقدام بهداشت گیاهی",ar:"تدابير الصحة النباتية",az:"fitosanitar tədbir",en:"phytosanitary measure",synonyms:{fa:["تدابیر قرنطینه گیاهی"],ar:["تدابير الصحة النباتية"],az:[],en:["plant health measure"]},routing:["اقدام بهداشت گیاهی","phytosanitary measure"],source:{dataset:"FAO / IPPC ISPM 5 phytosanitary glossary",sourceUri:"https://www.fao.org/fileadmin/user_upload/faoterm/PDF/ISPM_05_2016_Ar_2017-06-21_PostCPM12_InkAm_LRGReviewed.pdf",license:"Official FAO/IPPC glossary reference; short labels recorded with attribution; no bulk definition text copied",sourceStatus:"official-labels"}},
  {id:"quarantine_pest",category:"plant_health",fa:"آفت قرنطینه‌ای",ar:"آفة خاضعة للحجر الزراعي",az:"karantin zərərvericisi",en:"quarantine pest",synonyms:{fa:["آفت مشمول قرنطینه"],ar:["آفة الحجر الزراعي"],az:[],en:["regulated quarantine pest"]},routing:["آفت قرنطینه‌ای","quarantine pest"],source:{dataset:"FAO / IPPC ISPM 5 phytosanitary glossary",sourceUri:"https://www.fao.org/fileadmin/user_upload/faoterm/PDF/ISPM_05_2016_Ar_2017-06-21_PostCPM12_InkAm_LRGReviewed.pdf",license:"Official FAO/IPPC glossary reference; short labels recorded with attribution; no bulk definition text copied",sourceStatus:"official-labels"}},
  {id:"clay_soil",category:"soil",fa:"خاک رسی",ar:"تربة طينية",az:"gilli torpaq",en:"clay soil",synonyms:{fa:["خاک سنگین","رس","زمین رسی"],ar:["التربة الثقيلة"],az:["ağır torpaq"],en:["heavy soil","clayey soil"]},routing:["خاک رسی","clay soil","heavy soil"]},
  {id:"salinity",category:"soil_water",fa:"شوری",ar:"الملوحة",az:"şoranlıq",en:"salinity",synonyms:{fa:["شوری خاک","شوری آب","نمک خاک","شوره","شور شده","خاکم شوره","آب شور","شوره زده","زمین شوره","آبش شوره"],ar:["ملوحة التربة","ملوحة المياه","المي مالح","الماي مالح","الأرض مالحة"],az:["torpağın şoranlığı","suyun duzluluğu","torpaq şordur","su şordur","torpaq duzludur","su duzludur"],en:["soil salinity","water salinity","salt stress"]},routing:["شوری","salinity"]},
  {id:"soil_ph",category:"soil",fa:"اسیدیته خاک (پی‌اچ)",ar:"درجة حموضة التربة",az:"torpağın pH göstəricisi",en:"soil pH",synonyms:{fa:["پی اچ خاک","pH خاک"],ar:["حموضة التربة"],az:["pH"],en:["pH","acidity"]},routing:["پی اچ خاک","soil pH","pH"]},
  {id:"organic_matter",category:"soil",fa:"ماده آلی خاک",ar:"المادة العضوية في التربة",az:"torpağın üzvi maddəsi",en:"soil organic matter",synonyms:{fa:["هوموس","مواد آلی"],ar:["الدبال"],az:["humus"],en:["organic matter","humus"]},routing:["ماده آلی","organic matter"]},
  {id:"drainage",category:"water",fa:"زهکشی",ar:"الصرف الزراعي",az:"drenaj",en:"agricultural drainage",synonyms:{fa:["خروج آب اضافی","آب‌بر","آب تو زمین میمونه","آب تو زمین می‌مونه","زمین آب رو رد نمیکنه","آب وایمیسته تو زمین"],ar:["تصريف المياه","المي يبقى بالأرض","الماي يظل بالأرض"],az:["su axıdılması","torpaq suyu saxlayır"],en:["drainage","drain system"]},routing:["زهکشی","drainage"]},
  {id:"waterlogging",category:"water",fa:"غرقابی شدن خاک",ar:"التغدق أو تشبع التربة بالماء",az:"torpağın su ilə doyması",en:"waterlogging",synonyms:{fa:["ماندابی شدن","ماندن آب در خاک","زمین باتلاقی شده","پای درخت آب جمع میشه","زمین خیس میمونه"],ar:["ركود المياه في التربة","المي يتجمع بالأرض"],az:["suyun torpaqda qalması","torpaqda su yığılır"],en:["waterlogged soil","poor drainage"]},routing:["غرقابی شدن خاک","waterlogging","poor drainage"]},
  {id:"irrigation",category:"irrigation",fa:"آبیاری",ar:"الري",az:"suvarma",en:"irrigation",synonyms:{fa:["آب دادن","آب‌رسانی","آب میدم","آب می‌دهم","آب دادن به درخت","آب میندازیم","آب انداختن","نوبت آب"],ar:["سقي النباتات","نسقي الزرع","نسقي النخل"],az:["su vermə","su verirəm","suvarıram"],en:["watering","watering schedule"]},routing:["آبیاری","irrigation"]},
  {id:"flood_irrigation",category:"irrigation",fa:"آبیاری غرقابی",ar:"الري بالغمر",az:"basma üsulu ilə suvarma",en:"flood irrigation",synonyms:{fa:["آبیاری کرتی","غرقابی سنتی","آب رو تو زمین رها می‌کنیم"],ar:["الري السطحي بالغمر","السقي بالغمر"],az:["sahəvi suvarma"],en:["surface irrigation","basin irrigation"]},routing:["آبیاری غرقابی","flood irrigation","surface irrigation"]},
  {id:"furrow_irrigation",category:"irrigation",fa:"آبیاری جویچه‌ای",ar:"الري بالأخاديد",az:"şırım üsulu ilə suvarma",en:"furrow irrigation",synonyms:{fa:["آبیاری شیاری","جوی و پشته"],ar:["الري في الخطوط"],az:["şırım suvarması"],en:["furrow watering"]},routing:["جویچه‌ای","furrow irrigation"]},
  {id:"drip_irrigation",category:"irrigation",fa:"آبیاری قطره‌ای",ar:"الري بالتنقيط",az:"damcı suvarma",en:"drip irrigation",synonyms:{fa:["قطره‌چکان"],ar:["التنقيط"],az:["damcı üsulu"],en:["drip system","dripline"]},routing:["آبیاری قطره‌ای","drip irrigation"]},
  {id:"irrigation_interval",category:"irrigation",fa:"فاصله آبیاری",ar:"الفترة بين الريات",az:"suvarma intervalı",en:"irrigation interval",synonyms:{fa:["دور آبیاری","نوبت آب"],ar:["موعد الري"],az:["suvarma dövrü"],en:["irrigation frequency","watering interval"]},routing:["دور آبیاری","irrigation interval","frequency"]},
  {id:"water_quality",category:"water",fa:"کیفیت آب",ar:"جودة المياه",az:"suyun keyfiyyəti",en:"water quality",synonyms:{fa:["آزمایش آب","آنالیز آب"],ar:["تحليل المياه"],az:["su analizi"],en:["water analysis","water test"]},routing:["کیفیت آب","water quality","water test"]},
  {id:"water_ec",category:"water",fa:"هدایت الکتریکی آب (EC)",ar:"التوصيل الكهربائي للمياه",az:"suyun elektrik keçiriciliyi (EC)",en:"water electrical conductivity (EC)",synonyms:{fa:["ای سی آب","EC آب"],ar:["EC المياه"],az:["su EC"],en:["water EC","electrical conductivity"]},routing:["EC آب","water EC","electrical conductivity"]},
  {id:"soil_ec",category:"soil",fa:"هدایت الکتریکی خاک (EC)",ar:"التوصيل الكهربائي للتربة",az:"torpağın elektrik keçiriciliyi (EC)",en:"soil electrical conductivity (EC)",synonyms:{fa:["ای سی خاک","EC خاک"],ar:["EC التربة"],az:["torpaq EC"],en:["soil EC"]},routing:["EC خاک","soil EC"]},
  {id:"sodium_adsorption",category:"water_soil",fa:"نسبت جذب سدیم (SAR)",ar:"نسبة امتزاز الصوديوم",az:"natrium adsorbsiya nisbəti (SAR)",en:"sodium adsorption ratio (SAR)",synonyms:{fa:["اس ای آر","خطر سدیمی"],ar:["مخاطر الصوديوم"],az:["SAR göstəricisi"],en:["SAR","sodicity hazard"]},routing:["SAR","نسبت جذب سدیم","sodium adsorption"]},
  {id:"fertilizer",category:"nutrition",fa:"کود",ar:"السماد",az:"gübrə",en:"fertilizer",synonyms:{fa:["کود کشاورزی","کوددهی","کود دادن","کود میدم"],ar:["التسميد"],az:["gübrələmə"],en:["fertiliser","fertilization"]},routing:["کود","fertilizer","fertiliser"]},
  {id:"fertigation",category:"nutrition",fa:"کودآبیاری",ar:"التسميد عبر الري",az:"suvarma ilə gübrələmə",en:"fertigation",synonyms:{fa:["تزریق کود در آب"],ar:["حقن السماد مع مياه الري"],az:["gübrənin suvarma suyu ilə verilməsi"],en:["fertilizer injection"]},routing:["کودآبیاری","fertigation"]},
  {id:"nitrogen",category:"nutrition",fa:"نیتروژن (ازت)",ar:"النيتروجين",az:"azot",en:"nitrogen",synonyms:{fa:["ازت"],ar:["N"],az:["N"],en:["N","nitrogen nutrient"]},routing:["نیتروژن","ازت","nitrogen"]},
  {id:"phosphorus",category:"nutrition",fa:"فسفر",ar:"الفوسفور",az:"fosfor",en:"phosphorus",synonyms:{fa:["فسفات"],ar:["الفوسفات"],az:["fosfat"],en:["P","phosphate"]},routing:["فسفر","phosphorus"]},
  {id:"potassium",category:"nutrition",fa:"پتاسیم",ar:"البوتاسيوم",az:"kalium",en:"potassium",synonyms:{fa:["پتاس"],ar:["البوتاس"],az:["kalium gübrəsi"],en:["potash","K"]},routing:["پتاسیم","potassium"]},
  {id:"micronutrients",category:"nutrition",fa:"عناصر ریزمغذی",ar:"العناصر الصغرى",az:"mikroelementlər",en:"micronutrients",synonyms:{fa:["آهن و روی و منگنز","ریز‌مغذی"],ar:["الحديد والزنك والمنغنيز"],az:["dəmir, sink və manqan"],en:["trace elements","iron zinc manganese"]},routing:["ریزمغذی","micronutrients"]},
  {id:"plant_nutrition",category:"nutrition",fa:"تغذیه گیاه",ar:"تغذية النبات",az:"bitki qidalanması",en:"plant nutrition",synonyms:{fa:["برنامه غذایی گیاه"],ar:["التغذية النباتية"],az:["bitkinin qidalanması"],en:["crop nutrition"]},routing:["تغذیه گیاه","plant nutrition"]},
  {id:"pruning",category:"farm_operations",fa:"هرس",ar:"التقليم",az:"budama",en:"pruning",synonyms:{fa:["هرس درخت"],ar:["تقليم الأشجار"],az:["ağac budaması"],en:["tree pruning"]},routing:["هرس","pruning"]},
  {id:"pest",category:"plant_health",fa:"آفت",ar:"الآفة الزراعية",az:"zərərverici",en:"agricultural pest",synonyms:{fa:["حشره زیان‌آور","آفت گیاهی","حشره","کرم گیاه","شته"],ar:["الحشرات الضارة"],az:["bitki zərərvericisi"],en:["insect pest","crop pest"]},routing:["آفت","pest"]},
  {id:"disease",category:"plant_health",fa:"بیماری گیاهی",ar:"مرض نباتي",az:"bitki xəstəliyi",en:"plant disease",synonyms:{fa:["بیماری درخت","بیماری محصول","مریضی گیاه","درخت مریض"],ar:["أمراض النباتات"],az:["bitki xəstəlikləri"],en:["crop disease","plant pathology"]},routing:["بیماری گیاهی","plant disease","disease"]},
  {id:"fungus",category:"plant_health",fa:"بیماری قارچی",ar:"مرض فطري",az:"göbələk xəstəliyi",en:"fungal disease",synonyms:{fa:["قارچ گیاهی","قارچ"],ar:["الفطريات"],az:["göbələk"],en:["fungus","fungal infection"]},routing:["قارچ","fungal disease"]},
  {id:"root_rot",category:"plant_health",fa:"پوسیدگی ریشه",ar:"تعفن الجذور",az:"kök çürüməsi",en:"root rot",synonyms:{fa:["پوسیدگی ریشه درخت"],ar:["أعفان الجذور"],az:["kökün çürüməsi"],en:["root decay"]},routing:["پوسیدگی ریشه","root rot"]},
  {id:"yellowing",category:"plant_health",fa:"زردی برگ",ar:"اصفرار الأوراق",az:"yarpaqların saralması",en:"leaf yellowing",synonyms:{fa:["زرد شدن برگ","برگ زرد","برگ‌ها زرد شده","برگ ها زرد شده","برگاش زرد شده","برگ نخل زرد شده"],ar:["اصفرار الأوراق","الورق مصفر","أوراق النخلة صفراء"],az:["yarpaq saralması","yarpaqlar saralır","ağac saralır","yarpaqlar saralıb"],en:["chlorosis","yellow leaves"]},routing:["زردی برگ","leaf yellowing","chlorosis"]},
  {id:"wilting",category:"plant_health",fa:"پژمردگی",ar:"الذبول",az:"solma",en:"wilting",synonyms:{fa:["پژمرده شدن","نخل داره خشک میشه","درخت داره خشک میشه"],ar:["ذبول النبات","النخلة تعبانة","النخل تعبان"],az:["bitkinin solması","ağac quruyur"],en:["plant wilt","drooping"]},routing:["پژمردگی","wilting"]},
  {id:"date_palm",category:"crop",fa:"نخل خرما",ar:"نخيل التمر",az:"xurma palması",en:"date palm",synonyms:{fa:["درخت خرما","نخل","نخل خرماها","درخت نخل"],ar:["النخيل","نخلة","نخل"],az:["xurma ağacı","xurma ağacları","xurma ağacı"],en:["date tree","date palms","palm"]},routing:["نخل","خرما","date palm","date"]},
  {id:"barhi_date",category:"crop",fa:"خرمای برحی",ar:"تمر البرحي",az:"Bərhi xurması",en:"Barhi date",synonyms:{fa:["برحی"],ar:["البرحي"],az:["Bərhi"],en:["Barhi cultivar"]},routing:["برحی","Barhi"]},
  {id:"banana",category:"crop",fa:"موز",ar:"الموز",az:"banan",en:"banana",synonyms:{fa:["درخت موز"],ar:["نبات الموز"],az:["banan bitkisi"],en:["banana plant"]},routing:["موز","banana"]},
  {id:"crop_variety",category:"crop",fa:"رقم گیاهی",ar:"الصنف النباتي",az:"bitki sortu",en:"crop cultivar",synonyms:{fa:["رقم","واریته","گونه زراعی"],ar:["الصنف"],az:["sort","çeşid"],en:["variety","cultivar"]},routing:["رقم","واریته","cultivar"]},
  {id:"seedling",category:"crop",fa:"نهال",ar:"شتلة",az:"ting",en:"seedling",synonyms:{fa:["نهال درخت"],ar:["غرسة"],az:["fidan"],en:["young plant","sapling"]},routing:["نهال","seedling"]},
  {id:"yield",category:"farm_operations",fa:"عملکرد محصول",ar:"إنتاجية المحصول",az:"məhsuldarlıq",en:"crop yield",synonyms:{fa:["میزان محصول","باردهی"],ar:["مردود المحصول"],az:["məhsul verimi"],en:["yield","productivity"]},routing:["عملکرد","yield","productivity"]},
  {id:"harvest",category:"farm_operations",fa:"برداشت",ar:"الحصاد",az:"məhsul yığımı",en:"harvest",synonyms:{fa:["زمان برداشت","چیدن محصول"],ar:["جني المحصول"],az:["yığım"],en:["harvesting"]},routing:["برداشت","harvest"]},
  {id:"weather",category:"climate",fa:"وضعیت هوا",ar:"حالة الطقس",az:"hava şəraiti",en:"weather conditions",synonyms:{fa:["آب‌وهوا","هواشناسی"],ar:["الطقس"],az:["hava"],en:["weather"]},routing:["هواشناسی","weather"]},
  {id:"heat_stress",category:"climate",fa:"تنش گرمایی",ar:"الإجهاد الحراري",az:"istilik stresi",en:"heat stress",synonyms:{fa:["گرمازدگی گیاه"],ar:["ضرر الحرارة"],az:["yüksək temperatur stresi"],en:["heat damage","high-temperature stress"]},routing:["تنش گرمایی","heat stress"]},
  {id:"frost",category:"climate",fa:"سرمازدگی",ar:"ضرر الصقيع",az:"şaxta zədəsi",en:"frost damage",synonyms:{fa:["یخ‌زدگی گیاه"],ar:["الصقيع"],az:["donvurma"],en:["frost","freeze injury"]},routing:["سرمازدگی","frost"]},
  {id:"livestock",category:"livestock",fa:"دامداری",ar:"تربية الماشية",az:"heyvandarlıq",en:"livestock farming",synonyms:{fa:["پرورش دام"],ar:["تربية الحيوانات"],az:["mal-qara saxlanması"],en:["animal husbandry"]},routing:["دامداری","livestock"]},
  {id:"poultry",category:"livestock",fa:"پرورش طیور",ar:"تربية الدواجن",az:"quşçuluq",en:"poultry farming",synonyms:{fa:["مرغداری"],ar:["الدواجن"],az:["toyuqçuluq"],en:["poultry"]},routing:["طیور","poultry"]},
  {id:"fish_farming",category:"livestock",fa:"پرورش ماهی",ar:"تربية الأسماك",az:"balıqçılıq",en:"fish farming",synonyms:{fa:["آبزی‌پروری"],ar:["الاستزراع السمكي"],az:["balıq yetişdirilməsi"],en:["aquaculture"]},routing:["پرورش ماهی","fish farming","aquaculture"]},
  {id:"market_price",category:"market",fa:"قیمت بازار",ar:"سعر السوق",az:"bazar qiyməti",en:"market price",synonyms:{fa:["نرخ محصول","قیمت فروش"],ar:["أسعار المنتجات"],az:["məhsulun bazar qiyməti"],en:["market rate","selling price"]},routing:["قیمت بازار","market price"]},
  {id:"export",category:"market",fa:"صادرات",ar:"التصدير",az:"ixrac",en:"export",synonyms:{fa:["بازار صادراتی"],ar:["التجارة الخارجية"],az:["xarici bazar"],en:["export market","international trade"]},routing:["صادرات","export"]},
  {id:"packaging",category:"market",fa:"بسته‌بندی",ar:"التعبئة والتغليف",az:"qablaşdırma",en:"packaging",synonyms:{fa:["ظرف محصول","کارتن‌بندی"],ar:["التغليف"],az:["paketləmə"],en:["packing"]},routing:["بسته‌بندی","packaging"]},
  {id:"cold_storage",category:"postharvest",fa:"سردخانه",ar:"التخزين المبرد",az:"soyuducu anbar",en:"cold storage",synonyms:{fa:["انبار سرد"],ar:["المخزن المبرد"],az:["soyuducu anbarı"],en:["cold room","refrigerated storage"]},routing:["سردخانه","cold storage"]},
  {id:"soil_test",category:"measurement",fa:"آزمایش خاک",ar:"تحليل التربة",az:"torpaq analizi",en:"soil test",synonyms:{fa:["آنالیز خاک","نمونه‌برداری خاک"],ar:["فحص التربة"],az:["torpaq nümunəsi"],en:["soil analysis","soil sampling"]},routing:["آزمایش خاک","soil test"]},
  {id:"water_test",category:"measurement",fa:"آزمایش آب",ar:"تحليل المياه",az:"su analizi",en:"water test",synonyms:{fa:["آنالیز آب","نمونه‌برداری آب"],ar:["فحص المياه"],az:["su nümunəsi"],en:["water analysis","water sampling"]},routing:["آزمایش آب","water test"]},
  {id:"farm_observation",category:"farm_operations",fa:"مشاهده مزرعه",ar:"ملاحظة حقلية",az:"sahə müşahidəsi",en:"farm observation",synonyms:{fa:["گزارش مزرعه","ثبت وضعیت مزرعه"],ar:["رصد الحقل"],az:["təsərrüfat qeydi"],en:["field observation","farm record"]},routing:["مشاهده مزرعه","farm observation"]},
];

function normalizeSarinaText(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase()
    .replace(/[\u064A\u0649]/g, "ی").replace(/\u0643/g, "ک")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ۀ/g, "ه")
    .replace(/[\u200c\u200e\u200f]/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}

export function matchSarinaDictionaryTerms(text: string): SarinaDictionaryEntry[] {
  const normalized = " " + normalizeSarinaText(text) + " ";
  if (normalized.trim().length < 2) return [];
  return SARINA_AGRICULTURAL_DICTIONARY.filter((entry) => {
    const candidates = [
      entry.fa, entry.ar, entry.az, entry.en,
      ...Object.values(entry.synonyms).flat(),
    ];
    return candidates.some((term) => {
      const needle = normalizeSarinaText(term);
      return needle.length >= 2 && normalized.includes(" " + needle + " ");
    });
  });
}

export function expandSarinaDictionaryTerms(text: string): string {
  const matched = matchSarinaDictionaryTerms(text);
  return matched.flatMap((entry) => [...entry.routing]).join(" ");
}

export function detectSarinaMessageLanguage(text: string, preferred: SarinaDictionaryLanguage = "fa"): SarinaDictionaryLanguage {
  const value = text.normalize("NFKC");
  const persianMarkers = (value.match(/[پچژگکی]/g) ?? []).length;
  const arabicMarkers = (value.match(/[ثذضظ]/g) ?? []).length;
  const arabicScript = (value.match(/[\u0600-\u06FF]/g) ?? []).length;
  if (persianMarkers > 0) return "fa";
  if (arabicScript > 0 && arabicMarkers > 0) return "ar";

  const normalized = " " + normalizeSarinaText(value) + " ";
  const score = (lang: SarinaDictionaryLanguage) => SARINA_AGRICULTURAL_DICTIONARY.reduce((total, entry) => {
    const terms = [entry[lang], ...(entry.synonyms[lang] ?? [])];
    return total + (terms.some((term) => {
      const needle = normalizeSarinaText(term);
      return needle.length > 2 && normalized.includes(" " + needle + " ");
    }) ? 1 : 0);
  }, 0);
  const faScore = score("fa");
  const arScore = score("ar");
  const azScore = score("az");
  const enScore = score("en");
  if (arScore > faScore && arScore > 0) return "ar";
  if (faScore > arScore && faScore > 0) return "fa";
  if (azScore > enScore && azScore > 0) return "az";
  if (enScore > azScore && enScore > 0 && preferred !== "az") return "en";
  return preferred;
}

export function buildSarinaLanguageGuide(text: string, preferred: SarinaDictionaryLanguage = "fa"): string {
  const languageNames: Record<SarinaDictionaryLanguage, string> = {
    fa: "Persian (Farsi)", ar: "Arabic", az: "Azerbaijani (Latin script)", en: "English",
  };
  const matched = matchSarinaDictionaryTerms(text).slice(0, 18);
  const glossary = matched.length
    ? matched.map((entry) => `- ${entry.id} [${entry.category}]: fa=${entry.fa}; ar=${entry.ar}; az=${entry.az}; en=${entry.en}${entry.definition ? `; meaning=${entry.definition[preferred] ?? entry.definition.en ?? ""}` : ""}`).join("\n")
    : "No exact glossary term matched. Preserve the user's wording and ask a clarifying question when a technical term is ambiguous.";
  return [
    "SARINA LANGUAGE AND DICTIONARY RULES:",
    "Preferred response language: " + languageNames[preferred] + ". If the latest message is clearly written in another supported language, respond in that language for this turn; otherwise keep the preferred language.",
    "Style: warm and companionable in conversation; precise, professional and evidence-led in analysis and decisions.",
    "Use short, natural sentences and familiar words. Explain a technical term briefly the first time it matters.",
    "Use the glossary as a meaning map, not as a word-for-word translation script. Preserve scientific units, crop cultivar names, measurements and uncertainty.",
    "Recognize colloquial wording and listed synonyms, but never infer a diagnosis, soil condition, water quality or farm fact from a word alone.",
    "If one local word can mean several things, ask one short clarifying question rather than silently choosing.",
    "Never invent a translation. If a reliable equivalent is unavailable, keep the scientific term and explain it simply.",
    "Do not mix languages unnecessarily. Keep Arabic and Persian right-to-left, Azerbaijani and English left-to-right.",
    "Relevant glossary entries for this message:",
    glossary,
  ].join("\n");
}

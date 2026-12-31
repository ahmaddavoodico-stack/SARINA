import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("SARINA_TELEGRAM_BOT_TOKEN") ?? "";
const MAX_BODY_BYTES = 24 * 1024;

function allowedOrigin(value: string | null): string {
  if (!value) return "";
  try {
    const u = new URL(value), h = u.hostname.toLowerCase();
    if (u.protocol !== "https:") return "";
    if (h === "sarina-public-site.vercel.app" || h === "sarina-public-site-sarina6.vercel.app" ||
        h === "sarina-two.vercel.app" || h === "sarina-two-sarina6.vercel.app") return value;
    if (h.startsWith("sarina-public-site-") && h.endsWith("-sarina6.vercel.app")) return value;
  } catch { /* Invalid origin. */ }
  return "";
}
const responseHeaders = (origin = "") => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Vary": "Origin",
});
const respond = (status: number, body: Record<string, unknown>, origin = "") =>
  new Response(JSON.stringify(body), { status, headers: { ...responseHeaders(origin), "Content-Type": "application/json; charset=utf-8" } });
const clean = (value: unknown, max = 1200) => typeof value === "string" ? value.trim().slice(0, max) : "";
const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
};
const admin = () => createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

type BuyerSession = {
  buyerProfileId: string; buyerUserId: string; identityId: string; channel: "telegram" | "bale";
  chatId: string; locale: string; countryCode: string | null;
};

async function requireBuyerSession(db: ReturnType<typeof admin>, token: string): Promise<BuyerSession> {
  if (token.length < 60 || token.length > 180) throw new Error("BUYER_SESSION_REQUIRED");
  const hash = await sha256(token);
  const [buyerSessionResult, channelSessionResult] = await Promise.all([
    db.from("marketplace_buyer_sessions").select("buyer_profile_id")
      .eq("token_hash", hash).gt("expires_at", new Date().toISOString()).maybeSingle(),
    db.from("marketplace_channel_sessions").select("channel_identity_id,sarina_user_id,channel")
      .eq("token_hash", hash).is("revoked_at", null)
      .gt("expires_at", new Date().toISOString()).maybeSingle(),
  ]);
  if (buyerSessionResult.error || channelSessionResult.error || !buyerSessionResult.data || !channelSessionResult.data) {
    throw new Error("BUYER_SESSION_INVALID");
  }
  const [buyerResult, identityResult] = await Promise.all([
    db.from("marketplace_buyer_profiles").select("id,sarina_user_id")
      .eq("id", buyerSessionResult.data.buyer_profile_id).maybeSingle(),
    db.from("marketplace_channel_identities").select("id,channel,sarina_user_id,external_chat_id,country_code,locale,identity_status")
      .eq("id", channelSessionResult.data.channel_identity_id).maybeSingle(),
  ]);
  const buyer = buyerResult.data, identity = identityResult.data;
  if (buyerResult.error || identityResult.error || !buyer || !identity ||
      !["telegram", "bale"].includes(identity.channel) || identity.identity_status !== "active" ||
      buyer.sarina_user_id !== channelSessionResult.data.sarina_user_id ||
      buyer.sarina_user_id !== identity.sarina_user_id || !identity.external_chat_id) {
    throw new Error("BUYER_IDENTITY_MISMATCH");
  }
  return {
    buyerProfileId: buyer.id, buyerUserId: buyer.sarina_user_id, identityId: identity.id,
    channel: identity.channel, chatId: identity.external_chat_id, locale: identity.locale || "en", countryCode: identity.country_code || null,
  };
}

async function requireUser(db: ReturnType<typeof admin>, authorization: string | null) {
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) throw new Error("AUTHENTICATION_REQUIRED");
  const token = match[1].trim();
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new Error("AUTHENTICATION_INVALID");
  const { data: canonical, error: canonicalError } = await db.from("users")
    .select("id,account_status").eq("auth_user_id", data.user.id).maybeSingle();
  if (canonicalError || !canonical || canonical.account_status !== "active") throw new Error("SARINA_ACCOUNT_NOT_ACTIVE");
  const userClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: "Bearer " + token } },
  });
  return { userId: canonical.id as string, userClient };
}

const localeKey = (locale: string) => {
  const value = (locale || "en").toLowerCase();
  if (value.startsWith("zh")) return "zh";
  if (value.startsWith("fa")) return "fa";
  if (value.startsWith("ar")) return "ar";
  if (value.startsWith("ru")) return "ru";
  if (value.startsWith("ms")) return "ms";
  if (value.startsWith("hi")) return "hi";
  if (value.startsWith("ur")) return "ur";
  if (value.startsWith("tg")) return "tg";
  if (value.startsWith("az")) return "az";
  return "en";
};
const messages: Record<string, Record<string, string>> = {
  fa: {
    underReview: "درخواست خرید شما دریافت شد. SARINA مقدار درخواستی را با ظرفیت تولیدکننده تطبیق می‌دهد و برای بسته‌بندی و حمل، بیمه و ترخیص کالا استعلام می‌گیرد. پس از آماده شدن قیمت تمام‌شده، جزئیات پیشنهاد برای شما ارسال می‌شود.",
    interest: "تمایل شما برای ادامه بررسی پیشنهاد ثبت شد. کشاورز و متخصص محصول اکنون درخواست را بررسی می‌کنند.",
    approved: "امکان‌سنجی سفارش شما با تأیید کشاورز و متخصص محصول تکمیل شد. برای ادامه مذاکره درباره مقدار، قیمت نهایی، تحویل و شرایط سفارش، وارد بخش «پیام به نماینده محصول» در SARINA شوید.",
    declined: "در شرایط فعلی امکان تأیید این سفارش فراهم نشد. می‌توانید مقدار یا شرایط درخواستی را اصلاح کنید تا دوباره بررسی شود.",
    proposalIntro: "پیشنهاد اولیه صادراتی SARINA", total: "جمع برآورد", validUntil: "اعتبار پیشنهاد تا",
    note: "این پیشنهاد بر اساس اطلاعات و هزینه‌های ثبت‌شده تهیه شده است. موارد برآوردی از موارد مستند یا تأییدشده مشخص شده‌اند و این پیشنهاد به‌تنهایی تعهد فروش یا قرارداد قطعی نیست.",
    pending: "در انتظار استعلام",
  },
  en: {
    underReview: "Your purchase request has been received. SARINA is matching the requested quantity with producer capacity and requesting bundled quotes for packaging and logistics, including freight, insurance, and customs clearance. We will send the landed-price proposal when ready.",
    interest: "Your interest in proceeding has been recorded. The farmer and product specialist are now reviewing the request.",
    approved: "Your order feasibility has been confirmed by both the farmer and the product specialist. To continue discussing final quantity, price, delivery, and order terms, open the SARINA 'Message product representative' conversation.",
    declined: "The order could not be approved under the current conditions. You may revise the quantity or requirements and request another review.",
    proposalIntro: "SARINA preliminary export proposal", total: "Estimated total", validUntil: "Proposal valid until",
    note: "This proposal is based on the recorded information and cost items. Estimates are distinguished from documented or verified items. It is not a binding sale or contract.",
    pending: "quote pending",
  },
  ru: {
    underReview: "Ваш оптовый запрос получен. SARINA проверяет наличие товара, требования страны назначения, качество, упаковку, экспортные документы и стоимость доставки. После проверки мы отправим предварительное предложение с разбивкой расходов.",
    interest: "Ваш интерес к продолжению переговоров зарегистрирован. Фермер и специалист по продукту рассматривают запрос.",
    approved: "Возможность выполнения заказа подтверждена фермером и специалистом. Чтобы обсудить окончательное количество, цену, доставку и условия заказа, откройте переписку «Сообщение продавцу» в SARINA.",
    declined: "При текущих условиях заказ не удалось подтвердить. Вы можете изменить количество или требования и отправить запрос повторно.",
    proposalIntro: "Предварительное экспортное предложение SARINA", total: "Расчётная сумма", validUntil: "Предложение действительно до",
    note: "Предложение основано на зарегистрированных данных и расходах. Оценочные значения отделены от документально подтверждённых. Это не является обязательством продажи или договором.",
    pending: "ожидает расчёта",
  },
  zh: {
    underReview: "我们已收到您的批量采购申请。SARINA 正在核查供应量、目的地质量与标准要求、包装、出口文件和运输费用。审核完成后，我们会发送分项初步报价。",
    interest: "已记录您继续洽谈的意向。农户和产品专家正在审核申请。",
    approved: "农户和产品专家已确认该订单具备可行性。请在 SARINA 中打开“联系卖家”对话，继续讨论最终数量、价格、交付和订单条件。",
    declined: "目前条件下暂无法确认该订单。您可以调整数量或要求后重新提交审核。",
    proposalIntro: "SARINA 出口初步报价", total: "预估总额", validUntil: "报价有效期至",
    note: "本报价依据已登记的信息和费用编制。估算项目与有文件或已核实的项目分别标明。本报价不构成有约束力的销售承诺或合同。",
    pending: "待报价",
  },
  ms: {
    underReview: "Permintaan borong anda telah diterima. SARINA sedang menyemak bekalan, piawaian negara destinasi, pembungkusan, dokumen eksport dan kos penghantaran. Cadangan awal berbutir akan dihantar selepas semakan selesai.",
    interest: "Minat anda untuk meneruskan telah direkodkan. Petani dan pakar produk sedang menyemak permintaan ini.",
    approved: "Kebolehlaksanaan pesanan anda telah disahkan oleh petani dan pakar produk. Buka perbualan 'Mesej penjual' dalam SARINA untuk meneruskan perbincangan.",
    declined: "Pesanan ini belum dapat disahkan berdasarkan syarat semasa. Anda boleh mengubah kuantiti atau keperluan dan meminta semakan semula.",
    proposalIntro: "Cadangan eksport awal SARINA", total: "Jumlah anggaran", validUntil: "Cadangan sah sehingga",
    note: "Cadangan ini berdasarkan maklumat dan kos yang direkodkan. Anggaran dibezakan daripada item yang didokumenkan atau disahkan. Ini bukan komitmen jualan atau kontrak yang mengikat.",
    pending: "menunggu sebut harga",
  },
  hi: {
    underReview: "आपका थोक अनुरोध प्राप्त हो गया है। SARINA उपलब्ध मात्रा, गंतव्य देश के मानक, पैकेजिंग, निर्यात दस्तावेज़ और शिपिंग लागत की जाँच कर रहा है। समीक्षा पूरी होने पर मदवार प्रारंभिक प्रस्ताव भेजा जाएगा।",
    interest: "आगे बढ़ने की आपकी रुचि दर्ज कर ली गई है। किसान और उत्पाद विशेषज्ञ अनुरोध की समीक्षा कर रहे हैं।",
    approved: "किसान और उत्पाद विशेषज्ञ ने ऑर्डर की व्यवहार्यता की पुष्टि कर दी है। अंतिम मात्रा, मूल्य और डिलीवरी पर चर्चा के लिए SARINA में 'Message seller' बातचीत खोलें।",
    declined: "वर्तमान शर्तों के तहत ऑर्डर की पुष्टि नहीं हो सकी। आप मात्रा या आवश्यकताओं में बदलाव करके दोबारा समीक्षा का अनुरोध कर सकते हैं।",
    proposalIntro: "SARINA प्रारंभिक निर्यात प्रस्ताव", total: "अनुमानित कुल", validUntil: "प्रस्ताव की वैधता",
    note: "यह प्रस्ताव दर्ज की गई जानकारी और लागत पर आधारित है। अनुमानित मदों को दस्तावेज़ित या सत्यापित मदों से अलग दिखाया गया है। यह बाध्यकारी बिक्री या अनुबंध नहीं है.",
    pending: "कोटेशन की प्रतीक्षा",
  },
  ur: {
    underReview: "آپ کی تھوک خریداری کی درخواست موصول ہو گئی ہے۔ SARINA دستیاب مقدار، منزل کے معیار، پیکنگ، برآمدی دستاویزات اور ترسیل کے اخراجات کا جائزہ لے رہا ہے۔ جائزہ مکمل ہونے پر تفصیلی ابتدائی پیشکش بھیجی جائے گی۔",
    interest: "آگے بڑھنے میں آپ کی دلچسپی درج کر لی گئی ہے۔ کسان اور مصنوعات کے ماہر درخواست کا جائزہ لے رہے ہیں۔",
    approved: "کسان اور مصنوعات کے ماہر دونوں نے آرڈر کی ممکنہ تکمیل کی منظوری دے دی ہے۔ حتمی مقدار، قیمت اور ترسیل پر بات کرنے کے لیے SARINA میں 'Message seller' گفتگو کھولیں۔",
    declined: "موجودہ شرائط کے تحت آرڈر کی تصدیق نہیں ہو سکی۔ آپ مقدار یا تقاضے تبدیل کر کے دوبارہ جائزہ مانگ سکتے ہیں۔",
    proposalIntro: "SARINA کی ابتدائی برآمدی پیشکش", total: "تخمینی کل", validUntil: "پیشکش کی مدت",
    note: "یہ پیشکش درج شدہ معلومات اور اخراجات پر مبنی ہے۔ تخمینی مدات کو دستاویزی یا تصدیق شدہ مدات سے الگ دکھایا گیا ہے۔ یہ حتمی فروخت یا معاہدہ نہیں ہے۔",
    pending: "قیمت کے انتظار میں",
  },
  tg: {
    underReview: "Дархости яклухти шумо қабул шуд. SARINA захира, талаботи кишвари таъинот, бастабандӣ, ҳуҷҷатҳои содиротӣ ва хароҷоти интиқолро месанҷад. Пас аз анҷоми санҷиш пешниҳоди пешакӣ бо ҷузъиёти хароҷот фиристода мешавад.",
    interest: "Майл ба идомаи гуфтушунид сабт шуд. Деҳқон ва мутахассиси маҳсулот дархостро баррасӣ мекунанд.",
    approved: "Имконияти иҷрои фармоиш аз ҷониби деҳқон ва мутахассис тасдиқ шуд. Барои идомаи гуфтушунид бахши 'Message seller'-ро дар SARINA кушоед.",
    declined: "Бо шартҳои ҳозира фармоиш тасдиқ нашуд. Шумо метавонед миқдор ё талаботро тағйир дода, аз нав баррасӣ дархост кунед.",
    proposalIntro: "Пешниҳоди пешакии содиротии SARINA", total: "Ҷамъи тахминӣ", validUntil: "Пешниҳод то",
    note: "Пешниҳод ба маълумот ва хароҷоти сабтшуда асос ёфтааст. Арзишҳои тахминӣ аз маълумоти ҳуҷҷатдор ё тасдиқшуда ҷудо нишон дода мешаванд. Ин шартномаи ҳатмӣ нест.",
    pending: "интизори нархнома",
  },
  ar: {
    underReview: "تم استلام طلب الشراء بالجملة. تراجع SARINA التوفر ومتطلبات الجودة والمعايير في بلد الوجهة والتعبئة ووثائق التصدير وتكاليف الشحن. سنرسل عرضاً أولياً مفصلاً بعد اكتمال المراجعة.",
    interest: "تم تسجيل رغبتك في المتابعة. يراجع المزارع وأخصائي المنتج الطلب الآن.",
    approved: "أكد المزارع وأخصائي المنتج إمكانية تنفيذ الطلب. لمتابعة مناقشة الكمية والسعر والتسليم والشروط النهائية، افتح محادثة «مراسلة البائع» في SARINA.",
    declined: "تعذر تأكيد الطلب بالشروط الحالية. يمكنك تعديل الكمية أو المتطلبات وطلب مراجعة جديدة.",
    proposalIntro: "عرض تصدير أولي من SARINA", total: "الإجمالي التقديري", validUntil: "العرض صالح حتى",
    note: "يعتمد هذا العرض على المعلومات والتكاليف المسجلة. وتميّز التقديرات عن البنود الموثقة أو المعتمدة. ولا يشكل هذا العرض التزام بيع أو عقداً ملزماً.",
    pending: "بانتظار عرض السعر",
  },
};
function msg(locale: string, key: string): string {
  const lang = localeKey(locale);
  return messages[lang]?.[key] ?? messages.en[key] ?? "";
}
function numberText(value: number, locale: string): string {
  try { return new Intl.NumberFormat(locale || "en", { maximumFractionDigits: 2 }).format(value); }
  catch { return String(value); }
}
function moneyText(value: number, currency: string, locale: string): string {
  try { return new Intl.NumberFormat(locale || "en", { style: "currency", currency, maximumFractionDigits: 2 }).format(value); }
  catch { return numberText(value, locale) + " " + currency; }
}
const evidenceLabels: Record<string, Record<string,string>> = {
  fa:{farmer_declared:"اعلام‌شده توسط فروشنده",specialist_verified:"تأیید متخصص",documented:"مستند",estimated:"برآوردی",needs_quote:"در انتظار استعلام",unknown:"تأییدنشده"},
  en:{farmer_declared:"seller-declared",specialist_verified:"specialist-verified",documented:"documented",estimated:"estimated",needs_quote:"quote pending",unknown:"not verified"},
  ru:{farmer_declared:"заявлено продавцом",specialist_verified:"проверено специалистом",documented:"подтверждено документами",estimated:"оценка",needs_quote:"ожидает расчёта",unknown:"не проверено"},
  zh:{farmer_declared:"卖家申报",specialist_verified:"专家已核实",documented:"有文件证明",estimated:"估算",needs_quote:"待报价",unknown:"未核实"},
  ms:{farmer_declared:"dinyatakan penjual",specialist_verified:"disahkan pakar",documented:"berdokumen",estimated:"anggaran",needs_quote:"menunggu sebut harga",unknown:"belum disahkan"},
  hi:{farmer_declared:"विक्रेता द्वारा घोषित",specialist_verified:"विशेषज्ञ द्वारा सत्यापित",documented:"दस्तावेज़ित",estimated:"अनुमानित",needs_quote:"कोटेशन लंबित",unknown:"असत्यापित"},
  ur:{farmer_declared:"فروخت کنندہ کا بیان",specialist_verified:"ماہر کی تصدیق",documented:"دستاویزی",estimated:"تخمینی",needs_quote:"قیمت کے انتظار میں",unknown:"غیر تصدیق شدہ"},
  tg:{farmer_declared:"эълони фурӯшанда",specialist_verified:"тасдиқи мутахассис",documented:"ҳуҷҷатдор",estimated:"тахминӣ",needs_quote:"интизори нархнома",unknown:"тасдиқнашуда"},
  ar:{farmer_declared:"مصرّح به من البائع",specialist_verified:"تم التحقق من المختص",documented:"موثق بالمستندات",estimated:"تقديري",needs_quote:"بانتظار عرض السعر",unknown:"غير متحقق منه"},
};
const costLabels: Record<string, Record<string,string>> = {
  fa:{product_base:"قیمت پایه محصول",packaging:"جعبه و نیروی بسته‌بندی",logistics:"حمل، بیمه و ترخیص کالا",export_documents:"اسناد و خدمات صادراتی",inland_transport:"حمل داخلی تا مبدأ خروج",international_freight:"حمل بین‌المللی",insurance:"بیمه حمل",customs_and_destination:"هزینه‌های گمرکی و مقصد",other:"هزینه دیگر"},
  en:{product_base:"Base product price",packaging:"Box and packing labor",logistics:"Freight, insurance and customs clearance",export_documents:"Export documents and services",inland_transport:"Inland transport to exit point",international_freight:"International freight",insurance:"Cargo insurance",customs_and_destination:"Customs and destination charges",other:"Other costs"},
  ru:{product_base:"Базовая цена товара",packaging:"Подготовка и упаковка",export_documents:"Экспортные документы и услуги",inland_transport:"Внутренняя доставка до пункта вывоза",international_freight:"Международная перевозка",insurance:"Страхование груза",customs_and_destination:"Таможенные расходы и расходы в стране назначения",other:"Прочие расходы"},
  zh:{product_base:"产品基础价格",packaging:"准备与包装",export_documents:"出口文件及服务",inland_transport:"至出口口岸的国内运输",international_freight:"国际运输",insurance:"货运保险",customs_and_destination:"目的地海关及相关费用",other:"其他费用"},
  ms:{product_base:"Harga asas produk",packaging:"Penyediaan dan pembungkusan",export_documents:"Dokumen dan perkhidmatan eksport",inland_transport:"Pengangkutan domestik ke pintu keluar",international_freight:"Pengangkutan antarabangsa",insurance:"Insurans kargo",customs_and_destination:"Caj kastam dan destinasi",other:"Kos lain"},
  hi:{product_base:"उत्पाद का आधार मूल्य",packaging:"तैयारी और पैकेजिंग",export_documents:"निर्यात दस्तावेज़ और सेवाएँ",inland_transport:"निकास बिंदु तक घरेलू परिवहन",international_freight:"अंतरराष्ट्रीय माल ढुलाई",insurance:"कार्गो बीमा",customs_and_destination:"सीमा शुल्क और गंतव्य शुल्क",other:"अन्य लागत"},
  ur:{product_base:"مصنوعات کی بنیادی قیمت",packaging:"تیاری اور پیکنگ",export_documents:"برآمدی دستاویزات اور خدمات",inland_transport:"خروجی مقام تک اندرونی ترسیل",international_freight:"بین الاقوامی ترسیل",insurance:"کارگو انشورنس",customs_and_destination:"کسٹم اور منزل کے اخراجات",other:"دیگر اخراجات"},
  tg:{product_base:"Нархи асосии маҳсулот",packaging:"Омодасозӣ ва бастабандӣ",export_documents:"Ҳуҷҷатҳо ва хизматрасониҳои содиротӣ",inland_transport:"Интиқоли дохилӣ то нуқтаи баромад",international_freight:"Интиқоли байналмилалӣ",insurance:"Суғуртаи бор",customs_and_destination:"Хароҷоти гумрукӣ ва таъинот",other:"Хароҷоти дигар"},
  ar:{product_base:"السعر الأساسي للمنتج",packaging:"التجهيز والتعبئة",export_documents:"وثائق وخدمات التصدير",inland_transport:"النقل الداخلي إلى نقطة الخروج",international_freight:"الشحن الدولي",insurance:"تأمين الشحنة",customs_and_destination:"الرسوم الجمركية ورسوم الوجهة",other:"تكاليف أخرى"},
};
const proposalLabels: Record<string, Record<string,string>> = {
  fa:{destination:"محل مقصد",deliveryTerm:"شرایط تحویل"},
  en:{destination:"Destination location",deliveryTerm:"Delivery term"},
  ru:{destination:"Место назначения",deliveryTerm:"Условия поставки"},
  zh:{destination:"目的地",deliveryTerm:"交付条款"},
  ms:{destination:"Lokasi destinasi",deliveryTerm:"Terma penghantaran"},
  hi:{destination:"गंतव्य स्थान",deliveryTerm:"डिलीवरी शर्त"},
  ur:{destination:"منزل کا مقام",deliveryTerm:"ترسیل کی شرط"},
  tg:{destination:"Ҷойи таъинот",deliveryTerm:"Шартҳои таҳвил"},
  ar:{destination:"موقع الوجهة",deliveryTerm:"شرط التسليم"},
};
const evidenceLabel = (status: string, locale: string) => evidenceLabels[localeKey(locale)]?.[status] || evidenceLabels.en[status] || status;
const costLabel = (code: string, fallback: string, locale: string) => costLabels[localeKey(locale)]?.[code] || costLabels.en[code] || fallback;
const proposalLabel = (key: string, locale: string) => proposalLabels[localeKey(locale)]?.[key] || proposalLabels.en[key] || key;
function countryName(code: string, locale: string): string {
  try { return new Intl.DisplayNames([locale || "en"], { type: "region" }).of(code) || code; }
  catch { return code; }
}

async function sendTelegram(chatId: string, text: string): Promise<boolean> {
  if (!TELEGRAM_BOT_TOKEN || !chatId) return false;
  try {
    const response = await fetch("https://api.telegram.org/bot" + TELEGRAM_BOT_TOKEN + "/sendMessage", {
      method: "POST", headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 3900), disable_web_page_preview: true }),
    });
    const data = await response.json().catch(() => null);
    return response.ok && data?.ok === true;
  } catch (error) {
    console.warn("EXPORT_TELEGRAM_DELIVERY_FAILED", error instanceof Error ? error.message : "UNKNOWN");
    return false;
  }
}
async function sendBuyerMessage(db: ReturnType<typeof admin>, inquiryId: string, identityId: string, chatId: string, channel: "telegram" | "bale", text: string) {
  const { data: inquiry } = await db.from("marketplace_export_inquiries").select("buyer_inbox_thread_id").eq("id", inquiryId).maybeSingle();
  if (!inquiry?.buyer_inbox_thread_id) return { delivery_status: "failed" };
  const { data: row, error } = await db.from("marketplace_buyer_inbox_messages").insert({
    thread_id: inquiry.buyer_inbox_thread_id, sender_type: "sarina", sender_user_id: null,
    message_text: text.slice(0, 4900), source_type: channel, delivery_status: "queued", message_type: "text",
  }).select("id").single();
  if (error || !row) return { delivery_status: "failed" };
  const sent = channel === "telegram" ? await sendTelegram(chatId, text) : true;
  const delivery_status = channel === "telegram" ? (sent ? "sent" : "failed") : "site_only";
  await db.from("marketplace_buyer_inbox_messages").update({ delivery_status }).eq("id", row.id);
  if (identityId) {
    await db.from("marketplace_channel_identities").update({ active_buyer_inbox_thread_id: inquiry.buyer_inbox_thread_id, updated_at: new Date().toISOString() }).eq("id", identityId);
  }
  return { delivery_status };
}

function buildProposalMessage(inquiry: any, productName: string, costs: any[], locale: string): string {
  const lines = [
    msg(locale, "proposalIntro"),
    productName,
    numberText(Number(inquiry.quantity), locale) + " " + inquiry.unit_label,
    countryName(inquiry.origin_country_code, locale) + " → " + countryName(inquiry.destination_country_code, locale),
  ];
  if (inquiry.destination_location) lines.push(proposalLabel("destination", locale) + ": " + inquiry.destination_location);
  if (inquiry.delivery_term && inquiry.delivery_term !== "undecided") lines.push(proposalLabel("deliveryTerm", locale) + ": " + inquiry.delivery_term);
  lines.push("");
  for (const item of costs.filter((x: any) => x.included)) {
    if (item.amount === null || item.amount === undefined) {
      if (item.required) lines.push(costLabel(item.cost_code, item.label, locale) + ": " + msg(locale, "pending"));
      continue;
    }
    const value = item.basis === "per_unit" ? Number(item.amount) * Number(inquiry.quantity)
      : item.basis === "percentage" ? Number(inquiry.base_unit_price) * Number(inquiry.quantity) * Number(item.amount) / 100
      : Number(item.amount);
    lines.push(costLabel(item.cost_code, item.label, locale) + ": " + moneyText(value, item.currency, locale) + " (" + evidenceLabel(item.evidence_status, locale) + ")");
  }
  lines.push("", msg(locale, "total") + ": " + moneyText(Number(inquiry.proposal_total_amount), inquiry.proposal_currency, locale));
  if (inquiry.proposal_expires_at) {
    const expiry = new Date(inquiry.proposal_expires_at);
    lines.push(msg(locale, "validUntil") + ": " + expiry.toLocaleDateString(locale || "en"));
  }
  lines.push("", msg(locale, "note"));
  return lines.join("\n");
}

Deno.serve(async (req: Request) => {
  const origin = allowedOrigin(req.headers.get("origin"));
  if (req.method === "OPTIONS") return origin ? new Response(null, { status: 204, headers: responseHeaders(origin) }) : respond(403, { ok: false, code: "ORIGIN_NOT_ALLOWED" });
  if (req.method !== "POST") return respond(405, { ok: false, code: "METHOD_NOT_ALLOWED" }, origin);
  if (!origin) return respond(403, { ok: false, code: "ORIGIN_NOT_ALLOWED" });
  const length = Number(req.headers.get("content-length") || "0");
  if (length > MAX_BODY_BYTES) return respond(413, { ok: false, code: "REQUEST_TOO_LARGE" }, origin);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return respond(503, { ok: false, code: "SERVICE_UNAVAILABLE" }, origin);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return respond(413, { ok: false, code: "REQUEST_TOO_LARGE" }, origin);
    body = JSON.parse(raw);
  } catch { return respond(400, { ok: false, code: "INVALID_JSON" }, origin); }

  const db = admin();
  const action = clean(body.action, 32) || "create";
  try {
    if (action === "create" || action === "buyer_list" || action === "buyer_interest") {
      const buyer = await requireBuyerSession(db, clean(body.buyer_session_token, 180));
      if (action === "create") {
        const productId = clean(body.product_id, 50), offerId = clean(body.produce_offer_id, 50);
        const destination = clean(body.destination_country_code, 2).toUpperCase();
        const quantity = Number(body.quantity);
        const unit = clean(body.unit_label, 32);
        const requestKind = clean(body.request_kind, 16) || "bulk";
        if (!isUuid(productId) || !isUuid(offerId)) return respond(422, { ok: false, code: "INVALID_PRODUCT" }, origin);
        if (!/^[A-Z]{2}$/.test(destination)) return respond(422, { ok: false, code: "INVALID_DESTINATION_COUNTRY" }, origin);
        if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000000) return respond(422, { ok: false, code: "INVALID_QUANTITY" }, origin);
        const { data: productGate, error: productGateError } = await db.from("marketplace_products").select("id,origin_country,minimum_export_qty").eq("id", productId).eq("status", "published").maybeSingle();
        if (productGateError || !productGate) return respond(404, { ok: false, code: "PRODUCT_NOT_AVAILABLE" }, origin);
        const originCountry = String(productGate.origin_country || "").toUpperCase();
        if (!originCountry) return respond(422, { ok: false, code: "PRODUCT_ORIGIN_NOT_CONFIGURED" }, origin);
        if (originCountry !== destination) {
          const minimumExport = Number(productGate.minimum_export_qty);
          if (!Number.isFinite(minimumExport) || minimumExport <= 0) return respond(422, { ok: false, code: "EXPORT_MINIMUM_NOT_CONFIGURED", message: "The seller has not set a minimum export quantity for this product." }, origin);
          if (quantity < minimumExport) return respond(422, { ok: false, code: "EXPORT_MINIMUM_NOT_MET", minimum_export_qty: minimumExport, unit_label: unit, message: "This quantity is below the minimum export quantity for this product." }, origin);
        }
        const quantity = Number(body.quantity);
        const unit = clean(body.unit_label, 32);
        const requestKind = clean(body.request_kind, 16) || "bulk";
        if (!isUuid(productId) || !isUuid(offerId)) return respond(422, { ok: false, code: "INVALID_PRODUCT" }, origin);
        if (!/^[A-Z]{2}$/.test(destination)) return respond(422, { ok: false, code: "INVALID_DESTINATION_COUNTRY" }, origin);
        if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000000) return respond(422, { ok: false, code: "INVALID_QUANTITY" }, origin);
        const { data: productGate, error: productGateError } = await db.from("marketplace_products").select("id,origin_country,minimum_export_qty").eq("id", productId).eq("status", "published").maybeSingle();
        if (productGateError || !productGate) return respond(404, { ok: false, code: "PRODUCT_NOT_AVAILABLE" }, origin);
        const originCountry = String(productGate.origin_country || "").toUpperCase();
        if (!originCountry) return respond(422, { ok: false, code: "PRODUCT_ORIGIN_NOT_CONFIGURED" }, origin);
        if (originCountry !== destination) {
          const minimumExport = Number(productGate.minimum_export_qty);
          if (!Number.isFinite(minimumExport) || minimumExport <= 0) return respond(422, { ok: false, code: "EXPORT_MINIMUM_NOT_CONFIGURED", message: "The seller has not set a minimum export quantity for this product." }, origin);
          if (quantity < minimumExport) return respond(422, { ok: false, code: "EXPORT_MINIMUM_NOT_MET", minimum_export_qty: minimumExport, unit_label: unit, message: "This quantity is below the minimum export quantity for this product." }, origin);
        }
        if (!["bulk", "custom"].includes(requestKind)) return respond(422, { ok: false, code: "INVALID_REQUEST_KIND" }, origin);
        const { data, error } = await db.rpc("sarina_create_export_inquiry", {
          p_buyer_profile_id: buyer.buyerProfileId,
          p_buyer_channel_identity_id: buyer.identityId,
          p_product_id: productId,
          p_produce_offer_id: offerId,
          p_destination_country_code: destination,
          p_quantity: quantity,
          p_unit_label: unit,
          p_request_kind: requestKind,
          p_packaging_requirements: clean(body.packaging_requirements, 1000),
          p_destination_location: clean(body.destination_location, 180),
          p_delivery_term: clean(body.delivery_term, 12) || "undecided",
          p_buyer_message: clean(body.buyer_message, 1800),
          p_idempotency_key: clean(body.idempotency_key, 100),
        });
        if (error || !data?.ok) {
          const code = error?.message?.match(/[A-Z_]{4,}/)?.[0] || "EXPORT_INQUIRY_CREATE_FAILED";
          const status = code === "DOMESTIC_REQUEST_ROUTE" ? 409 : code === "PRODUCT_NOT_AVAILABLE" ? 404 : 422;
          return respond(status, { ok: false, code, message: error?.message || "Could not create export inquiry." }, origin);
        }
        const delivery = await sendBuyerMessage(db, data.inquiry_id, buyer.identityId, buyer.chatId, buyer.channel, msg(buyer.locale, "underReview"));
        return respond(200, { ok: true, ...data, delivery_status: delivery.delivery_status }, origin);
      }

      if (action === "buyer_interest") {
        const inquiryId = clean(body.inquiry_id, 50);
        if (!isUuid(inquiryId)) return respond(422, { ok: false, code: "INVALID_INQUIRY_ID" }, origin);
        const { data, error } = await db.rpc("sarina_buyer_express_export_interest", {
          p_inquiry_id: inquiryId, p_buyer_profile_id: buyer.buyerProfileId,
        });
        if (error || !data?.ok) return respond(409, { ok: false, code: "PROPOSAL_NOT_ACTIVE" }, origin);
        const delivery = await sendBuyerMessage(db, inquiryId, buyer.identityId, buyer.chatId, buyer.channel, msg(buyer.locale, "interest"));
        return respond(200, { ok: true, ...data, delivery_status: delivery.delivery_status }, origin);
      }

      const { data: inquiries, error } = await db.from("marketplace_export_inquiries")
        .select("id,product_id,seller_id,origin_country_code,destination_country_code,destination_location,quantity,unit_label,request_kind,delivery_term,status,proposal_status,base_unit_price,proposal_total_amount,proposal_currency,proposal_expires_at,proposal_version,buyer_inbox_thread_id,created_at,updated_at")
        .eq("buyer_profile_id", buyer.buyerProfileId).order("created_at", { ascending: false }).limit(50);
      if (error) return respond(503, { ok: false, code: "BUYER_EXPORT_HISTORY_FAILED" }, origin);
      const ids = (inquiries || []).map((x: any) => x.id);
      const productIds = [...new Set((inquiries || []).map((x: any) => x.product_id))];
      const sellerIds = [...new Set((inquiries || []).map((x: any) => x.seller_id))];
      const [products, sellers, costs] = await Promise.all([
        productIds.length ? db.from("marketplace_products").select("id,name").in("id", productIds) : Promise.resolve({ data: [], error: null }),
        sellerIds.length ? db.from("marketplace_sellers").select("id,display_name").in("id", sellerIds) : Promise.resolve({ data: [], error: null }),
        ids.length ? db.from("marketplace_export_inquiry_costs").select("inquiry_id,cost_code,label,amount,currency,basis,evidence_status,included,required").in("inquiry_id", ids) : Promise.resolve({ data: [], error: null }),
      ]);
      if (products.error || sellers.error || costs.error) return respond(503, { ok: false, code: "BUYER_EXPORT_DETAILS_FAILED" }, origin);
      const productMap = new Map((products.data || []).map((x: any) => [x.id, x.name]));
      const sellerMap = new Map((sellers.data || []).map((x: any) => [x.id, x.display_name]));
      const costMap = new Map<string, any[]>();
      for (const row of costs.data || []) costMap.set(row.inquiry_id, [...(costMap.get(row.inquiry_id) || []), row]);
      return respond(200, { ok: true, inquiries: (inquiries || []).map((x: any) => ({
        ...x, product_name: productMap.get(x.product_id) || "Farm product", seller_name: sellerMap.get(x.seller_id) || "Seller",
        costs: (costMap.get(x.id) || []).filter((c: any) => c.included),
      })) }, origin);
    }

    if (["my_list", "save_costs", "send_proposal", "respond"].includes(action)) {
      const auth = await requireUser(db, req.headers.get("authorization"));
      if (action === "my_list") {
        const [expert, farmerRows] = await Promise.all([
          db.from("expert_profiles").select("id").eq("user_id", auth.userId).maybeSingle(),
          db.from("marketplace_export_inquiries").select("*").eq("owner_user_id", auth.userId).order("updated_at", { ascending: false }).limit(100),
        ]);
        if (farmerRows.error) return respond(503, { ok: false, code: "EXPORT_INQUIRY_LIST_FAILED" }, origin);
        let specialistRows: any[] = [];
        if (expert.data?.id) {
          const result = await db.from("marketplace_export_inquiries").select("*")
            .eq("specialist_profile_id", expert.data.id).order("updated_at", { ascending: false }).limit(100);
          if (result.error) return respond(503, { ok: false, code: "SPECIALIST_EXPORT_LIST_FAILED" }, origin);
          specialistRows = result.data || [];
        }
        const map = new Map<string, any>();
        for (const row of [...(farmerRows.data || []), ...specialistRows]) map.set(row.id, row);
        const inquiries = [...map.values()].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
        const ids = inquiries.map(x => x.id);
        const [costs, approvals, products, buyers, researchResult] = await Promise.all([
          ids.length ? db.from("marketplace_export_inquiry_costs").select("*").in("inquiry_id", ids) : Promise.resolve({ data: [], error: null }),
          ids.length ? db.from("marketplace_export_inquiry_approvals").select("*").in("inquiry_id", ids) : Promise.resolve({ data: [], error: null }),
          inquiries.length ? db.from("marketplace_products").select("id,name").in("id", [...new Set(inquiries.map(x => x.product_id))]) : Promise.resolve({ data: [], error: null }),
          inquiries.length ? db.from("marketplace_buyer_profiles").select("id,display_name").in("id", [...new Set(inquiries.map(x => x.buyer_profile_id))]) : Promise.resolve({ data: [], error: null }),
          db.from("sarina_market_intelligence_versions").select("id,product_name,variety,market_scope,destination_markets,summary,findings,sources,recommendations,confidence,evidence_checked_at,valid_until,published_at,version_no")
            .eq("status", "published").order("published_at", { ascending: false }).limit(100),
        ]);
        if (costs.error || approvals.error || products.error || buyers.error || researchResult.error) return respond(503, { ok: false, code: "EXPORT_INQUIRY_DETAILS_FAILED" }, origin);
        const group = (rows: any[], key: string) => rows.reduce((m: Map<string, any[]>, x: any) => m.set(x[key], [...(m.get(x[key]) || []), x]), new Map<string, any[]>());
        const costMap = group(costs.data || [], "inquiry_id"), approvalMap = group(approvals.data || [], "inquiry_id");
        const productMap = new Map((products.data || []).map((x: any) => [x.id, x.name]));
        const buyerMap = new Map((buyers.data || []).map((x: any) => [x.id, x]));
        const today = new Date().toISOString().slice(0, 10);
        const publishedResearch = (researchResult.data || []).filter((item: any) => !item.valid_until || item.valid_until >= today);
        const researchFor = (inquiry: any) => publishedResearch.filter((item: any) => {
          const markets = Array.isArray(item.destination_markets) ? item.destination_markets.map((value: any) => String(value).trim().toUpperCase()) : [];
          const destination = String(inquiry.destination_country_code || "").trim().toUpperCase();
          const destinationName = countryName(destination, "en").trim().toUpperCase();
          const global = markets.length === 0 || markets.includes("GLOBAL") || markets.includes("ALL") || markets.includes("*");
          return global || markets.includes(destination) || markets.includes(destinationName);
        });
        return respond(200, { ok: true, inquiries: inquiries.map(x => ({
          ...x, product_name: productMap.get(x.product_id) || "Farm product",
          buyer: buyerMap.get(x.buyer_profile_id) || null, costs: costMap.get(x.id) || [],
          approvals: approvalMap.get(x.id) || [], research: researchFor(x), my_role: x.owner_user_id === auth.userId ? "farmer" : "specialist",
        })) }, origin);
      }
      const inquiryId = clean(body.inquiry_id, 50);
      if (!isUuid(inquiryId)) return respond(422, { ok: false, code: "INVALID_INQUIRY_ID" }, origin);
      if (action === "save_costs") {
        if (!Array.isArray(body.costs)) return respond(422, { ok: false, code: "COST_ITEMS_REQUIRED" }, origin);
        const { data, error } = await auth.userClient.rpc("sarina_save_export_inquiry_costs", { p_inquiry_id: inquiryId, p_costs: body.costs });
        if (error) return respond(422, { ok: false, code: "COST_SAVE_FAILED", message: error.message }, origin);
        return respond(200, { ok: true, ...data }, origin);
      }
      if (action === "send_proposal") {
        const prepared = await auth.userClient.rpc("sarina_prepare_export_inquiry_proposal", { p_inquiry_id: inquiryId, p_expires_at: null });
        if (prepared.error) return respond(422, { ok: false, code: "PROPOSAL_PREPARATION_FAILED", message: prepared.error.message }, origin);
        const marked = await auth.userClient.rpc("sarina_mark_export_inquiry_proposal_sent", { p_inquiry_id: inquiryId });
        if (marked.error) return respond(422, { ok: false, code: "PROPOSAL_SEND_NOT_AUTHORIZED", message: marked.error.message }, origin);
        const { data: inquiry, error: inquiryError } = await db.from("marketplace_export_inquiries").select("*").eq("id", inquiryId).maybeSingle();
        if (inquiryError || !inquiry) return respond(503, { ok: false, code: "PROPOSAL_INQUIRY_LOAD_FAILED" }, origin);
        const [product, costs, identity] = await Promise.all([
          db.from("marketplace_products").select("name").eq("id", inquiry.product_id).maybeSingle(),
          db.from("marketplace_export_inquiry_costs").select("*").eq("inquiry_id", inquiryId).order("created_at"),
          db.from("marketplace_channel_identities").select("id,external_chat_id,locale").eq("id", inquiry.buyer_channel_identity_id).maybeSingle(),
        ]);
        if (product.error || costs.error || identity.error || !identity.data?.external_chat_id) return respond(503, { ok: false, code: "PROPOSAL_DELIVERY_DETAILS_FAILED" }, origin);
        const text = buildProposalMessage(inquiry, product.data?.name || "Farm product", costs.data || [], identity.data.locale || "en");
        const delivery = await sendBuyerMessage(db, inquiryId, identity.data.id, identity.data.external_chat_id, text);
        return respond(200, { ok: true, proposal: prepared.data, delivery_status: delivery.delivery_status }, origin);
      }
      if (action === "respond") {
        const decision = clean(body.decision, 24), comment = clean(body.comment, 1200);
        const { data, error } = await auth.userClient.rpc("sarina_respond_export_inquiry", {
          p_inquiry_id: inquiryId, p_decision: decision, p_comment: comment || null,
        });
        if (error) return respond(422, { ok: false, code: "FEASIBILITY_DECISION_FAILED", message: error.message }, origin);
        if (data?.fully_approved || decision === "declined") {
          const { data: inquiry } = await db.from("marketplace_export_inquiries").select("buyer_channel_identity_id").eq("id", inquiryId).maybeSingle();
          const identity = inquiry?.buyer_channel_identity_id
            ? await db.from("marketplace_channel_identities").select("id,external_chat_id,locale").eq("id", inquiry.buyer_channel_identity_id).maybeSingle()
            : { data: null };
          if (identity.data?.external_chat_id) {
            const text = msg(identity.data.locale || "en", data?.fully_approved ? "approved" : "declined");
            const delivery = await sendBuyerMessage(db, inquiryId, identity.data.id, identity.data.external_chat_id, text);
            return respond(200, { ok: true, ...data, delivery_status: delivery.delivery_status }, origin);
          }
        }
        return respond(200, { ok: true, ...data }, origin);
      }
    }
    return respond(422, { ok: false, code: "INVALID_ACTION" }, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";
    const status = message.includes("SESSION") || message.includes("AUTHENTICATION") ? 401 : 422;
    console.warn("EXPORT_INQUIRY_REQUEST_FAILED", message);
    return respond(status, { ok: false, code: message, message }, origin);
  }
});

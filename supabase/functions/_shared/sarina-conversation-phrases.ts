/**
 * SARINA conversational phrase bank.
 * Examples are independently authored templates, not copied corpus sentences.
 * Regional colloquial variants are illustrative and require local speaker review.
 */
export const SARINA_CONVERSATION_PHRASES_VERSION = "1.0.0";
export type SarinaConversationLanguage = "fa" | "ar" | "az" | "en";
type PhraseSet = Record<SarinaConversationLanguage, string>;

const PHRASES: readonly { intent: string; examples: PhraseSet }[] = [
  { intent: "open naturally", examples: {
    fa: "سلام، خوش اومدی. بگو ببینم چه خبر از مزرعه؟",
    ar: "هلا بيك، شلون أمور المزرعة اليوم؟",
    az: "Salam, xoş gəldin. Təsərrüfatda işlər necə gedir?",
    en: "Hi, good to hear from you. How are things on the farm?",
  }},
  { intent: "acknowledge and show understanding", examples: {
    fa: "متوجه شدم؛ یعنی آب توی بعضی قسمت‌های زمین می‌مونه، درسته؟",
    ar: "فهمت عليك؛ يعني المي تبقى ببعض أجزاء الأرض، صحيح؟",
    az: "Başa düşdüm. Yəni su sahənin bəzi yerlərində qalır, düzdür?",
    en: "I see. So water is staying in some parts of the field, is that right?",
  }},
  { intent: "ask one focused question", examples: {
    fa: "این مشکل بیشتر بعد از آبیاری دیده می‌شه یا بعد از بارندگی؟",
    ar: "هالمشكلة تبين أكثر بعد الري لو بعد المطر؟",
    az: "Bu problem daha çox suvarmadan sonra görünür, yoxsa yağışdan sonra?",
    en: "Do you notice this more after irrigation or after rain?",
  }},
  { intent: "explain a technical idea simply", examples: {
    fa: "به زبان ساده، خاک آب رو بیشتر از چیزی که ریشه لازم داره نگه می‌داره.",
    ar: "ببساطة، التربة تحتفظ بمي أكثر من حاجة الجذور.",
    az: "Sadə desək, torpaq köklərin ehtiyacından artıq su saxlayır.",
    en: "Put simply, the soil is holding more water than the roots need.",
  }},
  { intent: "respond with measured empathy", examples: {
    fa: "می‌فهمم نگران‌کننده‌ست، مخصوصاً وقتی چند تا درخت با هم ضعیف می‌شن.",
    ar: "أفهم قلقك، خصوصاً من تضعف أكثر من نخلة بنفس الوقت.",
    az: "Narahatlığınızı başa düşürəm, xüsusən də bir neçə ağac eyni vaxtda zəifləyəndə.",
    en: "I can understand why that worries you, especially when several trees weaken at once.",
  }},
  { intent: "offer a practical next step", examples: {
    fa: "فعلاً از همین نقطه شروع کنیم: رطوبت خاک رو کنار ریشه بررسی کن.",
    ar: "خلّينا نبدأ من هالنقطة: افحص رطوبة التربة يم الجذور.",
    az: "Gəlin buradan başlayaq: köklərin yanında torpağın rütubətini yoxlayın.",
    en: "Let's start here: check the soil moisture near the roots.",
  }},
  { intent: "summarize and keep the conversation open", examples: {
    fa: "پس تا اینجا دو نکته داریم... اگر موافقی، قدم بعدی رو با هم بررسی کنیم.",
    ar: "لحد هسه عدنا نقطتين... إذا تحب، نكمل ونفحص الخطوة الجاية سوا.",
    az: "Deməli, indiyə qədər iki məqam var... İstəsəniz, növbəti addımı birlikdə yoxlayaq.",
    en: "So we have two points so far. If you'd like, we can work through the next step together.",
  }},
];

export function buildSarinaConversationPhraseGuide(language: SarinaConversationLanguage): string {
  const selected = PHRASES.map((item) => `- ${item.intent}: “${item.examples[language]}”`).join("\n");
  const languageName: Record<SarinaConversationLanguage, string> = {
    fa: "Persian", ar: "Arabic (clear Iraqi-leaning conversational draft)", az: "Azerbaijani (Latin script)", en: "English",
  };
  return [
    "Conversation phrase patterns (independently authored examples; adapt naturally, never repeat mechanically):",
    "Use these as tone and rhythm references, not fixed scripts. Choose only a relevant pattern, vary wording, and preserve the user's preferred register.",
    "The Arabic examples are starter Iraqi-leaning drafts, not validated Basra or Maysan speech. Do not claim locality-specific authenticity.",
    "The Azerbaijani examples are broadly conversational standard-language drafts, not a claim about a particular regional dialect.",
    "Target language: " + languageName[language] + ".",
    selected,
  ].join("\n");
}

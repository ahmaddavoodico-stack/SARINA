import type {ReactNode} from "react";
import {BookOpen,CalendarDays,ClipboardCheck,Leaf,MessageCircle,PackageCheck,ShieldCheck,ShoppingBasket,Sprout,TrendingUp} from "lucide-react";

const missions=[
 {title:"۱. بررسی مزرعه و افزایش بهره‌وری",icon:Sprout,steps:["پرونده و اطلاعات ثبت‌شده مزرعه را پیش از هر توصیه مرور کنید.","اطلاعات ناقص را از کشاورز بخواهید؛ داده گزارش‌شده را از آزمایش و اندازه‌گیری جدا نگه دارید.","خط پایه، اقدام پیشنهادی، مسئول اجرا و زمان پیگیری را ثبت کنید.","پس از اجرا، نتیجه را با شواهد و در بازه زمانی مناسب بررسی کنید."]},
 {title:"۲. کاهش مصرف غیرضروری سموم و کودهای شیمیایی",icon:Leaf,steps:["ابتدا علت مشکل را با مشاهده مزرعه، سوابق، آزمون خاک و آب و شرایط محیطی بررسی کنید.","از منشی تخصصی برای تنظیم پیگیری‌ها و از ابزارهای هوشمند SARINA برای گردآوری شواهد کمک بگیرید.","راهکارهای پیشگیری و مدیریت تلفیقی را در اولویت قرار دهید؛ مصرف نهاده را بدون تشخیص و مبنای فنی توصیه نکنید.","هر توصیه شیمیایی باید با برچسب محصول، مقررات محلی، مقدار مجاز و دوره کارنس سازگار باشد."]},
 {title:"۳. شناسایی فرصت‌های کشت ترکیبی",icon:Sprout,steps:["سازگاری گونه‌ها را از نظر آب، خاک، نور، اقلیم، ریشه و زمان‌بندی بررسی کنید.","رقابت احتمالی برای منابع و اثر کشت جدید بر محصول اصلی را بسنجید.","بازار، هزینه اجرا و امکان‌پذیری اقتصادی را بررسی کنید.","پیشنهاد را مرحله‌ای و قابل ارزیابی ارائه دهید؛ کشت آزمایشی را بر توسعه گسترده مقدم بدانید."]},
 {title:"۴. کاهش ضایعات محصول",icon:PackageCheck,steps:["نقاط ایجاد ضایعات را در برداشت، جداسازی، بسته‌بندی، نگهداری و حمل شناسایی کنید.","مقدار ضایعات و علت آن را به‌عنوان خط پایه ثبت کنید.","اقدام اصلاحی مشخص، مسئول و موعد پیگیری تعیین کنید.","در پایان، میزان ضایعات پیش و پس از اقدام را با شواهد مقایسه کنید."]},
 {title:"۵. انتخاب بذر، نهاده و ابزار مناسب",icon:ShoppingBasket,steps:["انتخاب را بر پایه رقم، اقلیم، خاک، آب، سطح مزرعه و هدف تولید انجام دهید.","کیفیت، اصالت، مجوز، هزینه کل و تناسب فنی گزینه‌ها را مقایسه کنید.","اگر با فروشنده یا برند ذی‌نفع هستید، تعارض منافع را شفاف اعلام کنید.","پیشنهاد فنی را از خرید یا تبلیغ جدا نگه دارید؛ تصمیم نهایی با کشاورز است."]},
 {title:"۶. شناخت بازار و کمک به فروش محصول",icon:TrendingUp,steps:["اطلاعات محصول، مقدار قابل عرضه، زمان برداشت، کیفیت و مستندات را با رضایت کشاورز آماده کنید.","هرگاه دسترسی هوش بازار در پرونده فعال است، از آن و مأموریت‌های Manus برای بررسی بازار هدف، استانداردها و خریداران بالقوه کمک بگیرید؛ داده ناموجود را حدس نزنید.","کاتالوگ و خلاصه فرصت‌های بازار را از نظر فنی بررسی و برای کشاورز توضیح دهید.","بازاریابی، انتشار عمومی یا تماس با خریدار فقط پس از مجوزهای لازم و تأیید صریح انجام می‌شود."]},
];

function ToolCard({title,children,icon:Icon}:{title:string;children:ReactNode;icon:any}){
 return <article style={{border:"1px solid #e1e9df",borderRadius:14,padding:16,background:"#fff",minWidth:0}}>
  <div style={{display:"flex",alignItems:"center",gap:9,marginBottom:9,color:"#376b42"}}><Icon size={20}/><b style={{color:"#243c2a"}}>{title}</b></div>
  <div style={{fontSize:13,lineHeight:2,color:"#526456"}}>{children}</div>
 </article>;
}

export default function ExpertMissionGuide(){
 return <section className="expert-mission-guide" dir="rtl" style={{display:"grid",gap:16}}>
  <header className="expert-panel" style={{padding:20,borderRadius:16,background:"linear-gradient(135deg,#f1f8ef,#fff)",border:"1px solid #dce9d9"}}>
   <div style={{display:"flex",alignItems:"center",gap:10,color:"#367044"}}><BookOpen size={23}/><span style={{fontWeight:800}}>راهنمای مأموریت حرفه‌ای متخصصان SARINA</span></div>
   <h2 style={{fontSize:22,margin:"12px 0 6px",color:"#203b27"}}>دانش شما باید به اقدام و نتیجه تبدیل شود.</h2>
   <p style={{margin:0,lineHeight:2,color:"#526456"}}>این راهنما مسیر انجام شش مأموریت اصلی شما را توضیح می‌دهد. هر توصیه را به یک اقدام روشن، قابل پیگیری و دارای شواهد تبدیل کنید. کشاورز تصمیم‌گیرنده نهایی است و شما همراه تخصصی او هستید.</p>
  </header>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",gap:12}}>
   {missions.map(({title,icon:Icon,steps})=><article key={title} className="expert-panel" style={{padding:16,borderRadius:14}}>
    <h3 style={{display:"flex",alignItems:"center",gap:8,fontSize:15,margin:"0 0 10px",color:"#2d5936"}}><Icon size={19}/>{title}</h3>
    <ol style={{paddingRight:20,margin:0,lineHeight:2,fontSize:13,color:"#4e5e51"}}>{steps.map(step=><li key={step} style={{paddingBottom:5}}>{step}</li>)}</ol>
   </article>)}
  </div>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:12}}>
   <ToolCard title="منشی تخصصی SARINA" icon={CalendarDays}>از برنامه هفتگی کارتابل و امکانات منشی تخصصی که در حساب شما فعال شده‌اند، برای نظم‌دادن به کار روزانه، زمان‌بندی وظایف و پیگیری موعدها استفاده کنید. وضعیت هر اقدام را پس از انجام به‌روز کنید؛ ثبت برنامه به‌تنهایی به معنی انجام مأموریت نیست.</ToolCard>
   <ToolCard title="هوش کشاورزی و ابزارهای تخصصی" icon={ClipboardCheck}>از تحلیل‌های آب، خاک، هوا و دانش کشاورزی برای گردآوری شواهد و آماده‌سازی گزینه‌ها کمک بگیرید. خروجی هوش مصنوعی پیش‌نویس و کمک‌تصمیم است؛ بررسی و تأیید نهایی فنی با متخصص انسانی است.</ToolCard>
   <ToolCard title="هوش بازار و Manus" icon={TrendingUp}>مسیر اتصال هوش بازار و Manus به کار متخصص در حال تکمیل است؛ هرگاه این ابزار در پرونده شما فعال شد، برای شناخت بازار هدف، الزامات عرضه و فرصت‌های خریداران بالقوه از آن کمک بگیرید. اطلاعات محصول باید با رضایت کشاورز ارائه شود و هیچ تماس، انتشار یا تعهد تجاری بدون مجوز جداگانه انجام نشود.</ToolCard>
  </div>
  <section className="expert-panel" style={{padding:18,borderRadius:14}}>
   <h3 style={{display:"flex",alignItems:"center",gap:8,margin:"0 0 10px",fontSize:16}}><ShieldCheck size={19}/> چگونه عملکرد شما سنجیده می‌شود؟</h3>
   <p style={{margin:"0 0 8px",lineHeight:2,fontSize:13,color:"#526456"}}>امتیاز مأموریت بر پایه کار واقعی و قابل ارزیابی شکل می‌گیرد؛ نه تعداد پیام‌ها، توصیه‌های ثبت‌شده یا سرعت پاسخ به‌تنهایی.</p>
   <ul style={{paddingRight:20,margin:0,lineHeight:2,fontSize:13,color:"#526456"}}>
    <li>تکمیل اقدام‌ها و توصیه‌های پذیرفته‌شده و ثبت وضعیت اجرا</li><li>ارائه شواهد معتبر از اجرای کشاورز و پیگیری به‌موقع</li><li>بازبینی نتیجه و تفکیک نتیجه مشاهده‌شده از اثری که واقعاً می‌توان به توصیه نسبت داد</li><li>رعایت ایمنی، رضایت کشاورز، محرمانگی و اعلام تعارض منافع</li><li>کیفیت راهنمایی و بازخورد کشاورز، به‌عنوان یکی از معیارها و نه تنها معیار</li>
   </ul>
   <p style={{margin:"10px 0 0",fontSize:12,color:"#6b786d"}}>در بخش «عملکرد و بهره‌وری تخصصی»، شاخص‌های ثبت‌شده و شواهد موجود نمایش داده می‌شوند. امتیاز اولیه فقط از داده‌های در دسترس محاسبه می‌شود و با تکمیل ثبت مأموریت‌های شش‌گانه دقیق‌تر خواهد شد.</p>
  </section>
  <div style={{display:"flex",alignItems:"flex-start",gap:9,padding:14,borderRadius:12,background:"#f7faf6",color:"#4c6350",fontSize:13,lineHeight:2}}>
   <MessageCircle size={19} style={{flex:"0 0 auto",marginTop:4}}/><p style={{margin:0}}>هرجا در انجام مأموریت به اطلاعات، ابزار یا همکاری نیاز داشتید، از چت SARINA و ارتباط مستقیم با کشاورز استفاده کنید. هدف، همراهی مؤثر است؛ نه پیچیده‌کردن کار متخصص یا کشاورز.</p>
  </div>
 </section>;
}

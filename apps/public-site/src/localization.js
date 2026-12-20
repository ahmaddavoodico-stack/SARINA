const languageConfig = {
  fa: { label: "فارسی", dir: "rtl", locale: "fa-IR" },
  en: { label: "English", dir: "ltr", locale: "en-US" },
  ar: { label: "العربية", dir: "rtl", locale: "ar" },
  fr: { label: "Français", dir: "ltr", locale: "fr-FR" },
  ru: { label: "Русский", dir: "ltr", locale: "ru-RU" }
};

const rows = [
["باز کردن منوی اصلی","Open main menu","فتح القائمة الرئيسية","Ouvrir le menu principal","Открыть главное меню"],
["منوی اصلی SARINA","SARINA main menu","القائمة الرئيسية لسارينا","Menu principal SARINA","Главное меню SARINA"],
["بستن منو","Close menu","إغلاق القائمة","Fermer le menu","Закрыть меню"],
["بخش‌های سایت","Explore","الأقسام","Rubriques","Разделы"],
["فروشگاه محصولات","Shop","المتجر","Boutique","Магазин"],
["خرید عمده و تأمین","Wholesale","الشراء بالجملة","Vente en gros","Оптовые закупки"],
["درباره SARINA","About SARINA","عن سارينا","À propos de SARINA","О SARINA"],
["چشم‌انداز ما","Our vision","رؤيتنا","Notre vision","Наша миссия"],
["فاکتورها و مکاتبات من","My orders & messages","فواتيري ومراسلاتي","Mes commandes et messages","Мои заказы и сообщения"],
["ورود خریدار","Buyer sign in","دخول المشتري","Connexion acheteur","Вход покупателя"],
["خروج از حساب خریدار","Sign out","تسجيل الخروج","Se déconnecter","Выйти"],
["ورود کشاورزان به SARINA","Farmer portal","دخول المزارعين","Espace agriculteur","Кабинет фермера"],
["هیچ کشاورزی تنها نیست","No farmer is alone","لا مزارع وحيد","Aucun agriculteur n’est seul","Фермер не один"],
["محصولات مزارع تأییدشده SARINA","Verified farm products","منتجات مزارع موثوقة من سارينا","Produits de fermes vérifiées","Проверенная продукция ферм"],
["محصولات مزارع،","Farm products,","منتجات المزارع،","Produits des fermes,","Продукция ферм,"],
["مستقیم تا بازار.","direct to market.","مباشرة إلى السوق.","directement au marché.","напрямую на рынок."],
["محصولات عرضه‌شده از مزارع واقعی را ببینید، مشخصات و زمان عرضه را بررسی کنید و برای خرید مستقیم از کشاورز درخواست بفرستید؛ بدون نیاز به نصب اپلیکیشن.","Explore real farm products and contact growers directly.","تصفح منتجات المزارع الحقيقية وتواصل مباشرة مع المزارعين.","Découvrez les produits des fermes et contactez directement les producteurs.","Выбирайте продукцию ферм и связывайтесь с производителями напрямую."],
["مشاهده و خرید محصولات","Explore products","تصفح المنتجات","Voir les produits","Смотреть товары"],
["درخواست خرید عمده","Wholesale enquiry","طلب شراء بالجملة","Demande en gros","Оптовый запрос"],
["کشاورز هستید؟ مزرعه‌تان را به SARINA معرفی کنید","Are you a farmer? Join SARINA","هل أنت مزارع؟ انضم إلى سارينا","Vous êtes agriculteur ? Rejoignez SARINA","Вы фермер? Присоединяйтесь к SARINA"],
["کاتالوگ زنده محصولات مزارع","Live farm catalogue","كتالوج منتجات المزارع","Catalogue des produits agricoles","Каталог продукции ферм"],
["فروشگاه SARINA؛","SARINA Market;","متجر سارينا؛","Marché SARINA ;","Магазин SARINA;"],
["انتخاب، استعلام، خرید","Discover. Enquire. Buy.","اكتشف. استفسر. اشترِ.","Découvrir. Demander. Acheter.","Выбрать. Запросить. Купить."],
["ویترین محصولات","Product showcase","واجهة المنتجات","Vitrine produits","Витрина товаров"],
["محصولات قابل عرضه","Available products","المنتجات المتاحة","Produits disponibles","Доступные товары"],
["برای مشاهده جزئیات و ثبت درخواست خرید، محصول موردنظر را انتخاب کنید.","Select a product to view details or enquire.","اختر منتجاً لعرض التفاصيل أو إرسال طلب شراء.","Choisissez un produit pour voir les détails ou faire une demande.","Выберите товар, чтобы узнать подробности или отправить запрос."],
["اتصال به فروشگاه اصلی","Live store connection","متصل بالمتجر","Boutique connectée","Магазин подключён"],
["همه محصولات","All products","كل المنتجات","Tous les produits","Все товары"],
["محصولات کشاورزان","Farm products","منتجات المزارعين","Produits agricoles","Продукция фермеров"],
["نهاده و تجهیزات","Supplies & equipment","المستلزمات والمعدات","Intrants et équipements","Материалы и оборудование"],
["جست‌وجوی محصول...","Search products...","ابحث عن المنتجات...","Rechercher des produits...","Поиск товаров..."],
["همه دسته‌ها","All categories","كل الفئات","Toutes les catégories","Все категории"],
["در حال دریافت محصولات فروشگاه...","Loading products...","جارٍ تحميل المنتجات...","Chargement des produits...","Загрузка товаров..."],
["اتصال فروشگاه برقرار نشد","Store connection failed","تعذر الاتصال بالمتجر","Connexion à la boutique impossible","Не удалось подключиться к магазину"],
["تلاش دوباره","Try again","حاول مرة أخرى","Réessayer","Повторить"],
["در حال آماده‌سازی نخستین عرضه‌های فروشگاه هستیم.","The first farm listings are being prepared.","نعمل على تجهيز أول عروض المتجر.","Les premières offres sont en préparation.","Готовим первые предложения фермеров."],
["به‌محض تأیید و انتشار عرضه‌های واقعی در بازارگاه مرکزی، محصولات در همین ویترین نمایش داده می‌شوند. هیچ محصول یا موجودی ساختگی نمایش داده نمی‌شود.","Verified listings will appear here as soon as they are published.","ستظهر العروض المعتمدة هنا فور نشرها. لا نعرض منتجات أو مخزوناً وهمياً.","Les offres vérifiées apparaîtront ici après publication. Aucun stock fictif n’est affiché.","Подтверждённые предложения появятся здесь после публикации. Фиктивные товары не показываются."],
["محصولی با این فیلتر پیدا نشد.","No products match this filter.","لا توجد منتجات مطابقة.","Aucun produit ne correspond à ce filtre.","По этому фильтру товары не найдены."],
["دسته یا عبارت جست‌وجو را تغییر دهید.","Change the category or search term.","غيّر الفئة أو عبارة البحث.","Modifiez la catégorie ou la recherche.","Измените категорию или поисковый запрос."],
["نمایش عمومی فقط برای محصولات منتشرشده و فروشندگان تأییدشده فعال است.","Only published products from verified sellers are shown.","نعرض المنتجات المنشورة من البائعين المعتمدين فقط.","Seuls les produits publiés par des vendeurs vérifiés sont affichés.","Показываются только опубликованные товары проверенных продавцов."],
["چرا SARINA","Why SARINA","لماذا سارينا","Pourquoi SARINA","Почему SARINA"],
["انسان، پیش از فناوری","People before technology","الإنسان قبل التكنولوجيا","L’humain avant la technologie","Человек прежде технологий"],
["انسان‌محور","Human first","الإنسان أولاً","L’humain d’abord","Человек на первом месте"],
["تصمیم آگاهانه","Informed decisions","قرارات واعية","Décisions éclairées","Осознанные решения"],
["همراهی تا اجرا","Support through action","المرافقة حتى التنفيذ","Un accompagnement jusqu’à l’action","Поддержка до результата"],
["به دنبال خرید عمده یا تأمین مستمر هستید؟","Looking for wholesale or regular supply?","هل تبحث عن شراء بالجملة أو توريد مستمر؟","Besoin d’achats en gros ou d’un approvisionnement régulier ?","Нужны оптовые закупки или регулярные поставки?"],
["محصول را از ویترین انتخاب کنید و در فرم درخواست خرید، نوع خریدار را «عمده‌فروش»، «صادرکننده» یا «فرآوری‌کننده» مشخص کنید تا شرایط مقدار، بسته‌بندی و زمان تحویل بررسی شود.","Choose a product and tell us your buyer type to discuss quantity, packaging and delivery.","اختر منتجاً وحدد نوع المشتري لمناقشة الكمية والتعبئة والتسليم.","Choisissez un produit et précisez votre profil pour discuter quantité, emballage et livraison.","Выберите товар и укажите тип покупателя, чтобы обсудить объём, упаковку и доставку."],
["انتخاب محصول و ثبت درخواست","Choose product & enquire","اختر منتجاً وأرسل طلباً","Choisir un produit et demander","Выбрать товар и отправить запрос"],
["از مزرعه تا بازار،","From farm to market,","من المزرعة إلى السوق،","De la ferme au marché,","От фермы до рынка,"],
["با همراهی SARINA.","with SARINA.","مع سارينا.","avec SARINA.","вместе с SARINA."],
["کشاورز با SARINA کار می‌کند؛ خریدار با فروشگاه SARINA خرید می‌کند؛ و SARINA این دو را به هم متصل می‌کند.","Farmers work with SARINA. Buyers shop with SARINA. We connect both.","يعمل المزارع مع سارينا ويشتري العميل من متجرها؛ وسارينا تصل بينهما.","Les agriculteurs travaillent avec SARINA, les acheteurs achètent sur sa boutique : nous les connectons.","Фермеры работают с SARINA, покупатели приобретают товары в магазине — мы соединяем их."],
["SARINA · انسان، پیش از فناوری","SARINA · People before technology","سارينا · الإنسان قبل التكنولوجيا","SARINA · L’humain avant la technologie","SARINA · Человек прежде технологий"],
["محصول کشاورزی","Farm product","منتج زراعي","Produit agricole","Фермерский продукт"],
["نهاده و تجهیزات","Supplies & equipment","مستلزمات ومعدات","Intrants et équipements","Материалы и оборудование"],
["درخواست استعلام قیمت","Request a quote","طلب عرض سعر","Demander un devis","Запросить цену"],
["استعلام قیمت","Price on request","السعر عند الطلب","Prix sur demande","Цена по запросу"],
["آماده عرضه","Available now","متاح الآن","Disponible","Готово к продаже"],
["پیش‌برداشت","Pre-harvest","قبل الحصاد","Avant récolte","До сбора урожая"],
["ثبت سفارش","Place order","إتمام الطلب","Commander","Оформить заказ"],
["درخواست پیش‌فاکتور","Request pro forma invoice","طلب فاتورة أولية","Demander une facture pro forma","Запросить счёт-проформу"],
["برای دریافت مشخصات بیشتر با فروشنده هماهنگ کنید.","Contact the seller for more details.","تواصل مع البائع لمزيد من التفاصيل.","Contactez le vendeur pour plus de détails.","Свяжитесь с продавцом для уточнения деталей."],
["فروشنده تأییدشده SARINA","Verified SARINA seller","بائع معتمد من سارينا","Vendeur vérifié SARINA","Проверенный продавец SARINA"],
["تأمین از بازارگاه اپلیکیشن","Source through the SARINA app marketplace","التوريد عبر سوق تطبيق سارينا","Approvisionnement via le marché de l’application SARINA","Заказ через маркетплейс приложения SARINA"],
["ثبت سفارش محصول","Place product order","طلب المنتج","Commander le produit","Оформить заказ"],
["درخواست خرید و پیش‌فاکتور","Purchase request & pro forma","طلب شراء وفاتورة أولية","Demande d’achat et facture pro forma","Запрос на покупку и счёт-проформа"],
["محصول انتخاب‌شده:","Selected product:","المنتج المحدد:","Produit sélectionné :","Выбранный товар:"],
["نام شما","Your name","اسمك","Votre nom","Ваше имя"],
["شماره تماس برای هماهنگی سفارش","Phone for order coordination","رقم الهاتف لتنسيق الطلب","Téléphone pour coordonner la commande","Телефон для согласования заказа"],
["مقدار موردنیاز","Quantity needed","الكمية المطلوبة","Quantité souhaitée","Требуемое количество"],
["کشور","Country","الدولة","Pays","Страна"],
["استان یا منطقه","Region","المنطقة","Région","Регион"],
["شهر","City","المدينة","Ville","Город"],
["کد پستی (اختیاری)","Postal code (optional)","الرمز البريدي (اختياري)","Code postal (facultatif)","Почтовый индекс (необязательно)"],
["خیابان، پلاک، منطقه یا نشانی کامل","Street, number, area or full address","الشارع ورقم المبنى والمنطقة أو العنوان الكامل","Rue, numéro, quartier ou adresse complète","Улица, номер, район или полный адрес"],
["توضیحات یا شرایط خرید","Notes or purchase requirements","ملاحظات أو شروط الشراء","Notes ou conditions d’achat","Примечания или условия покупки"],
["روش تماس","Contact method","طريقة التواصل","Mode de contact","Способ связи"],
["ترجیح دریافت پاسخ","Preferred reply channel","قناة الرد المفضلة","Canal de réponse préféré","Предпочитаемый канал ответа"],
["ایمیل (اختیاری)","Email (optional)","البريد الإلكتروني (اختياري)","E-mail (facultatif)","Эл. почта (необязательно)"],
["بستن","Close","إغلاق","Fermer","Закрыть"],
["در حال ارسال...","Sending...","جارٍ الإرسال...","Envoi...","Отправка..."],
["در حال ثبت...","Submitting...","جارٍ التسجيل...","Enregistrement...","Отправка..."],
["ارسال درخواست خرید","Send purchase request","إرسال طلب الشراء","Envoyer la demande d’achat","Отправить запрос на покупку"],
["ارسال پیام","Send message","إرسال الرسالة","Envoyer le message","Отправить сообщение"],
["ارتباط با سامانه برقرار نیست. لطفاً بعداً تلاش کنید.","Service unavailable. Please try again later.","الخدمة غير متاحة. حاول لاحقاً.","Service indisponible. Réessayez plus tard.","Сервис недоступен. Попробуйте позже."],
["ثبت درخواست انجام نشد. لطفاً دوباره تلاش کنید.","Request failed. Please try again.","فشل إرسال الطلب. حاول مرة أخرى.","Échec de la demande. Réessayez.","Не удалось отправить запрос. Попробуйте ещё раз."],
["ارسال پیام انجام نشد؛ دوباره تلاش کنید.","Message failed to send. Try again.","تعذر إرسال الرسالة. حاول مرة أخرى.","Échec de l’envoi. Réessayez.","Не удалось отправить сообщение. Попробуйте ещё раз."],
["در انتظار تأیید فروشنده","Awaiting seller confirmation","بانتظار تأكيد البائع","En attente de confirmation du vendeur","Ожидает подтверждения продавца"],
["در انتظار تأیید فاکتور","Awaiting invoice confirmation","بانتظار تأكيد الفاتورة","En attente de confirmation de facture","Ожидает подтверждения счёта"],
["در انتظار تأیید پیش‌فاکتور توسط خریدار","Awaiting buyer confirmation of pro forma invoice","بانتظار موافقة المشتري على الفاتورة الأولية","En attente de validation de la facture pro forma par l’acheteur","Ожидает подтверждения счёта покупателем"],
["پذیرفته‌شده؛ در انتظار پرداخت و هماهنگی نهایی","Accepted; awaiting payment and final coordination","مقبول؛ بانتظار الدفع والتنسيق النهائي","Acceptée ; en attente du paiement et de la coordination finale","Принят; ожидает оплаты и согласования"],
["تأییدشده توسط فروشنده","Confirmed by seller","تم التأكيد من البائع","Confirmée par le vendeur","Подтверждено продавцом"],
["در حال آماده‌سازی","Preparing","قيد التجهيز","En préparation","Готовится"],
["ارسال‌شده","Shipped","تم الشحن","Expédiée","Отправлено"],
["تحویل‌شده","Delivered","تم التسليم","Livrée","Доставлено"],
["لغوشده","Cancelled","ملغاة","Annulée","Отменено"],
["در حال بررسی","Under review","قيد المراجعة","En cours d’examen","На рассмотрении"],
["به‌روزرسانی وضعیت سفارش","Refresh order status","تحديث حالة الطلب","Actualiser le statut de la commande","Обновить статус заказа"],
["لغو سفارش","Cancel order","إلغاء الطلب","Annuler la commande","Отменить заказ"],
["آیا از لغو این سفارش مطمئن هستید؟ در صورت رزرو موجودی، مقدار آن به موجودی قابل‌عرضه بازمی‌گردد.","Cancel this order? Any reserved quantity will be returned to available stock.","هل تريد إلغاء هذا الطلب؟ ستعود الكمية المحجوزة إلى المخزون المتاح.","Annuler cette commande ? La quantité réservée sera remise en stock.","Отменить заказ? Зарезервированное количество вернётся в доступный остаток."],
["درخواست خرید شما ثبت شد","Your purchase request is submitted","تم تسجيل طلب الشراء","Votre demande d’achat est enregistrée","Запрос на покупку отправлен"],
["درخواست شما ثبت شد","Your request is submitted","تم تسجيل طلبك","Votre demande est enregistrée","Ваш запрос отправлен"],
["صندوق پیام سفارش شما آماده است.","Your order inbox is ready.","صندوق رسائل طلبك جاهز.","Votre messagerie de commande est prête.","Папка сообщений заказа готова."],
["مشاهده فاکتورها و مکاتبات","View invoices & messages","عرض الفواتير والمراسلات","Voir les factures et messages","Счета и переписка"],
["در حال دریافت...","Loading...","جارٍ التحميل...","Chargement...","Загрузка..."],
["دریافت محصولات با خطا روبه‌رو شد. لطفاً کمی بعد دوباره تلاش کنید.","Could not load products. Please try again shortly.","تعذر تحميل المنتجات. حاول بعد قليل.","Impossible de charger les produits. Réessayez bientôt.","Не удалось загрузить товары. Попробуйте позже."],
["دریافت فاکتورها و مکاتبات ممکن نشد؛ دوباره وارد شوید.","Could not load invoices and messages. Please sign in again.","تعذر تحميل الفواتير والمراسلات؛ سجّل الدخول مجدداً.","Impossible de charger les factures et messages. Reconnectez-vous.","Не удалось загрузить счета и сообщения. Войдите снова."],
["دریافت وضعیت سفارش ممکن نشد؛ کمی بعد دوباره تلاش کنید.","Could not refresh order status. Try again shortly.","تعذر تحديث حالة الطلب. حاول لاحقاً.","Impossible d’actualiser le statut. Réessayez bientôt.","Не удалось обновить статус заказа. Попробуйте позже."],
["لغو سفارش انجام نشد؛ لطفاً دوباره تلاش کنید.","Could not cancel the order. Please try again.","تعذر إلغاء الطلب. حاول مرة أخرى.","Impossible d’annuler la commande. Réessayez.","Не удалось отменить заказ. Попробуйте ещё раз."],
["از سارینا بپرس","Ask SARINA","اسأل سارينا","Demander à SARINA","Спросить SARINA"],
["همراه خرید سارینا","SARINA shopping assistant","مساعد التسوق من سارينا","Assistant d’achat SARINA","Помощник по покупкам SARINA"],
["سلام، من سارینا هستم. آزادانه بنویس دنبال چه محصول یا خدمتی هستی تا کمکت کنم.","Hi, I’m SARINA. Tell me what product or service you’re looking for.","مرحباً، أنا سارينا. أخبرني بالمنتج أو الخدمة التي تبحث عنها.","Bonjour, je suis SARINA. Dites-moi quel produit ou service vous recherchez.","Здравствуйте, я SARINA. Напишите, какой товар или услугу вы ищете."],
["پیام یا درخواست خریدت رو بنویس…","Write a message or purchase request…","اكتب رسالتك أو طلب الشراء…","Écrivez votre message ou demande d’achat…","Напишите сообщение или запрос на покупку…"],
["شما","You","أنت","Vous","Вы"],
["فروشنده","Seller","البائع","Vendeur","Продавец"],
["سارینا","SARINA","سارينا","SARINA","SARINA"],
["سارینا در حال بررسی…","SARINA is thinking…","سارينا تراجع طلبك…","SARINA réfléchit…","SARINA обрабатывает запрос…"],
["قیمت، موجودی و تحویل پس از تأیید فروشنده قطعی است.","Price, stock and delivery are confirmed by the seller.","يؤكد البائع السعر والمخزون والتسليم.","Le vendeur confirme le prix, le stock et la livraison.","Цена, наличие и доставка подтверждаются продавцом."],
["برآورد تولیدکننده","Grower estimate","تقدير المنتج","Estimation du producteur","Оценка производителя"],
["مقدار اعلام‌شده","Declared quantity","الكمية المعلنة","Quantité déclarée","Заявленное количество"],
["در حال لغو...","Cancelling...","جارٍ الإلغاء...","Annulation...","Отмена..."],
["پیوند ","Link ","رابط ","Lien ","Ссылка "],
["درخواست خریدار","Buyer request","طلب المشتري","Demande de l’acheteur","Запрос покупателя"],
[" (بدون بسته‌بندی و ارسال)"," (excluding packaging and shipping)"," (دون التعبئة والشحن)"," (hors emballage et livraison)"," (без упаковки и доставки)"],
["واحد","Unit","وحدة","Unité","Единица"],
["مثلاً ۱۰۰۰","e.g. 1,000","مثلاً ١٠٠٠","ex. 1 000","например, 1 000"],
["کیلوگرم، تن، عدد...","kg, tonne, unit...","كغ، طن، قطعة...","kg, tonne, unité...","кг, тонна, шт..."],
["ورود انجام نشد؛ دوباره تلاش کنید.","Sign-in failed. Try again.","فشل تسجيل الدخول. حاول مرة أخرى.","Échec de connexion. Réessayez.","Не удалось войти. Попробуйте ещё раз."],
["هر مقداری وارد کنید پذیرفته می‌شود","Any amount is accepted","يُقبل أي مقدار","Toute quantité est acceptée","Принимается любое количество"],
["در حال ثبت اطلاعات...","Saving details...","جارٍ حفظ البيانات...","Enregistrement des informations...","Сохранение данных..."],
["تأیید و ادامه","Confirm and continue","تأكيد ومتابعة","Confirmer et continuer","Подтвердить и продолжить"],
["مرورگر اجازه بازکردن پنجره فاکتور را نداد. لطفاً پنجره‌های بازشو را برای سایت فعال کنید.","Your browser blocked the invoice window. Allow pop-ups for this site.","منع المتصفح فتح نافذة الفاتورة. اسمح بالنوافذ المنبثقة لهذا الموقع.","Le navigateur a bloqué la fenêtre de facture. Autorisez les fenêtres contextuelles pour ce site.","Браузер заблокировал окно счёта. Разрешите всплывающие окна для сайта."],
["ثبت نشده","Not submitted","لم يتم الإرسال","Non envoyé","Не отправлено"],
["تعداد پیام‌های ارسالی در این ساعت به حد مجاز رسیده است.","The message limit for this hour has been reached.","تم بلوغ الحد المسموح للرسائل خلال هذه الساعة.","La limite de messages pour cette heure est atteinte.","Достигнут часовой лимит сообщений."],
["اتصال بازار هنوز پیکربندی نشده است.","The marketplace connection is not configured yet.","لم يتم إعداد اتصال السوق بعد.","La connexion au marché n’est pas encore configurée.","Подключение к маркетплейсу ещё не настроено."],
["دریافت قیمت و شرایط عرضه محصولات کامل نشد.","Could not load product prices and offer terms.","تعذر تحميل الأسعار وشروط العرض.","Impossible de charger les prix et conditions d’offre.","Не удалось загрузить цены и условия предложения."],
["دریافت روش‌های بسته‌بندی کامل نشد.","Could not load packaging options.","تعذر تحميل خيارات التعبئة.","Impossible de charger les options d’emballage.","Не удалось загрузить варианты упаковки."],
["تولیدکننده تأییدشده","Verified producer","منتج معتمد","Producteur vérifié","Проверенный производитель"],
["خرما","Dates","التمور","Dattes","Финики"],
["مرکبات","Citrus","الحمضيات","Agrumes","Цитрусовые"],
["میوه","Fruit","الفاكهة","Fruits","Фрукты"],
["سبزیجات","Vegetables","الخضروات","Légumes","Овощи"],
["غلات","Grains","الحبوب","Céréales","Зерновые"],
["محصولات باغی","Orchard products","منتجات البساتين","Produits de verger","Садовая продукция"],
["محصولات زراعی","Field crops","المحاصيل الحقلية","Cultures de plein champ","Полевые культуры"],
["بذر","Seeds","البذور","Semences","Семена"],
["کود","Fertilizer","الأسمدة","Engrais","Удобрения"],
["تجهیزات","Equipment","المعدات","Équipements","Оборудование"],
["سبد خرید","Shopping cart","سلة التسوق","Panier","Корзина"],
["افزودن به سبد","Add to cart","أضف إلى السلة","Ajouter au panier","В корзину"],
["سبد خرید خالی است","Your cart is empty","سلة التسوق فارغة","Votre panier est vide","Корзина пуста"],
["محصول موردنظرت را به سبد اضافه کن.","Add products to your cart.","أضف المنتجات إلى سلتك.","Ajoutez des produits à votre panier.","Добавьте товары в корзину."],
["تعداد","Quantity","الكمية","Quantité","Количество"],
["حذف","Remove","حذف","Supprimer","Удалить"],
["ادامه با این محصول","Continue with this item","المتابعة بهذا المنتج","Continuer avec ce produit","Продолжить с этим товаром"],
["جمع محصولات","Products total","إجمالي المنتجات","Total des produits","Итого за товары"],
["چند ارز","Multiple currencies","عملات متعددة","Plusieurs devises","Несколько валют"],
["قیمت بعضی محصولات پس از استعلام مشخص می‌شود.","Some products require a price enquiry.","تتطلب بعض المنتجات الاستفسار عن السعر.","Le prix de certains produits est sur demande.","Для некоторых товаров цену нужно уточнить."],
["هزینه بسته‌بندی و ارسال پس از تأیید فروشنده جداگانه هماهنگ می‌شود.","Packaging and shipping are arranged separately after seller confirmation.","يتم تنسيق التعبئة والشحن بشكل منفصل بعد تأكيد البائع.","L’emballage et la livraison sont convenus séparément après confirmation du vendeur.","Упаковка и доставка согласуются отдельно после подтверждения продавца."],
["پرداخت آنلاین · در حال ساخت","Online payment · coming soon","الدفع الإلكتروني · قيد التطوير","Paiement en ligne · en cours","Онлайн-оплата · в разработке"]
];

const translations = {};
for (const row of rows) {
  translations[row[0]] = { en: row[1], ar: row[2], fr: row[3], ru: row[4] };
}
const keys = Object.keys(translations).sort((a, b) => b.length - a.length);
const textSources = new WeakMap();
const lastTextOutput = new WeakMap();
const attributeSources = new WeakMap();
const lastAttributeOutput = new WeakMap();
let activeLanguage = "fa";
let observer = null;

function translateText(value, language) {
  if (language === "fa") return value;
  let output = value;
  for (const source of keys) {
    if (output.includes(source)) output = output.split(source).join(translations[source][language] || translations[source].en);
  }
  return output;
}

function updateTextNode(node) {
  const current = node.nodeValue;
  let source = textSources.get(node);
  if (source === undefined) {
    source = current;
    textSources.set(node, source);
  } else {
    const lastOutput = lastTextOutput.get(node);
    if (current !== lastOutput && current !== source) {
      source = current;
      textSources.set(node, source);
    }
  }
  const next = translateText(source, activeLanguage);
  lastTextOutput.set(node, next);
  if (current !== next) node.nodeValue = next;
}

function updateAttributes(element) {
  if (element.closest?.("[data-no-translate]")) return;
  for (const attr of ["placeholder", "aria-label", "title", "alt"]) {
    if (!element.hasAttribute(attr)) continue;
    const current = element.getAttribute(attr);
    let sourceMap = attributeSources.get(element);
    if (!sourceMap) {
      sourceMap = new Map();
      attributeSources.set(element, sourceMap);
    }
    let source = sourceMap.get(attr);
    if (source === undefined) {
      source = current;
      sourceMap.set(attr, source);
    } else {
      const lastMap = lastAttributeOutput.get(element);
      const lastOutput = lastMap?.get(attr);
      if (current !== lastOutput && current !== source) {
        source = current;
        sourceMap.set(attr, source);
      }
    }
    const next = translateText(source, activeLanguage);
    let lastMap = lastAttributeOutput.get(element);
    if (!lastMap) {
      lastMap = new Map();
      lastAttributeOutput.set(element, lastMap);
    }
    lastMap.set(attr, next);
    if (current !== next) element.setAttribute(attr, next);
  }
}

function walk(node) {
  if (!node) return;
  if (node.nodeType === Node.TEXT_NODE) {
    if (node.parentElement && !node.parentElement.closest("script,style,textarea,input,select,option,[data-no-translate]")) updateTextNode(node);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_NODE) return;
  if (node.nodeType === Node.ELEMENT_NODE) {
    if (node.matches("script,style,select,option,[data-no-translate]")) return;
    updateAttributes(node);
    if (node.matches("textarea,input")) return;
  }
  for (const child of node.childNodes) walk(child);
}

export function getInitialLanguage() {
  try {
    const stored = localStorage.getItem("sarina_store_language_v1");
    return stored && languageConfig[stored] ? stored : "fa";
  } catch {
    return "fa";
  }
}

export function applyLanguage(language = "fa") {
  activeLanguage = languageConfig[language] ? language : "fa";
  const config = languageConfig[activeLanguage];
  document.documentElement.lang = activeLanguage;
  document.documentElement.dir = config.dir;
  document.documentElement.dataset.language = activeLanguage;
  window.__SARINA_LANGUAGE__ = activeLanguage;
  window.__SARINA_LOCALE__ = config.locale;
  try { localStorage.setItem("sarina_store_language_v1", activeLanguage); } catch {}
  walk(document.body);
  if (!observer && document.body) {
    observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "characterData") updateTextNode(record.target);
        for (const added of record.addedNodes || []) walk(added);
        if (record.type === "attributes") updateAttributes(record.target);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "aria-label", "title", "alt"] });
  }
}

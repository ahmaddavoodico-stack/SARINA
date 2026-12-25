// Vercel runs API handlers in Node.js; keep the runtime env typed without requiring Node globals in the browser tsconfig.
declare const process: { env: Record<string, string | undefined> };

type PublicItem = {
  item_type?: string;
  item_id?: string;
  title?: string;
  description?: string | null;
  images?: unknown;
  category?: string | null;
  seller_label?: string | null;
  origin_region?: string | null;
  origin_country?: string | null;
  price?: number | string | null;
  currency?: string | null;
  unit_label?: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const escapeHtml = (value: unknown) => String(value ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const cleanText = (value: unknown, max = 300) =>
  String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const safeImages = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && /^https:\/\//i.test(item)).slice(0, 8)
    : [];

function metadata(item: PublicItem, canonical: string) {
  const title = cleanText(item.title, 180) || "محصول کشاورزی";
  const description = cleanText(item.description, 300) || "مشاهده مشخصات و اطلاعات عمومی محصول در بازارگاه SARINA.";
  const images = safeImages(item.images);
  const image = images[0];
  const product: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: title,
    description,
    image: images.length ? images : undefined,
    category: cleanText(item.category, 100) || undefined,
    brand: { "@type": "Brand", name: "SARINA" },
  };
  const price = item.item_type === "catalog_product" && item.price !== null && item.price !== undefined
    ? Number(item.price) : NaN;
  if (Number.isFinite(price) && price >= 0) {
    product.offers = {
      "@type": "Offer",
      price,
      priceCurrency: cleanText(item.currency, 8) || undefined,
      url: canonical,
    };
  }
  const tags = [
    ['name="description"', "name", "description", description],
    ['property="og:type"', "property", "og:type", "product"],
    ['property="og:title"', "property", "og:title", title + " | SARINA"],
    ['property="og:description"', "property", "og:description", description],
    ['property="og:url"', "property", "og:url", canonical],
    ['name="twitter:card"', "name", "twitter:card", image ? "summary_large_image" : "summary"],
    ['name="twitter:title"', "name", "twitter:title", title + " | SARINA"],
    ['name="twitter:description"', "name", "twitter:description", description],
    ...(image ? [['property="og:image"', "property", "og:image", image], ['name="twitter:image"', "name", "twitter:image", image]] : []),
    ['name="robots"', "name", "robots", "index,follow,max-image-preview:large"],
  ];
  const meta = tags.map(([, key, name, content]) =>
    `<meta ${key}="${name}" content="${escapeHtml(content)}">`).join("\n");
  const jsonLd = JSON.stringify(product).replace(/</g, "\\u003c");
  const canonicalLink = `<link rel="canonical" href="${escapeHtml(canonical)}">`;
  return { title, description, head: `${meta}\n${canonicalLink}\n<script type="application/ld+json">${jsonLd}</script>` };
}

export default async function handler(req: any, res: any) {
  const itemType = req.query?.type === "offer" ? "farmer_offer" : "catalog_product";
  const requestedLocale = String(req.query?.lang || "").toLowerCase();
  const acceptedLanguage = String(req.headers?.["accept-language"] || "en").split(",")[0].trim();
  const localeHint = requestedLocale || acceptedLanguage.toLowerCase();
  const localeBase = localeHint.split("-")[0];
  const htmlLocale = ["fa","ar","ur"].includes(localeBase) ? localeBase : localeHint.startsWith("zh") ? "zh-CN" : ["ru"].includes(localeBase) ? localeBase : "en";
  const htmlDirection = ["fa","ar","ur"].includes(htmlLocale) ? "rtl" : "ltr";
  const itemId = String(req.query?.id ?? "");
  if (!UUID.test(itemId)) {
    res.status(400).setHeader("Cache-Control", "no-store").send("درخواست نامعتبر است.");
    return;
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
  if (!supabaseUrl || !anonKey) {
    res.status(503).setHeader("Retry-After", "60").setHeader("Cache-Control", "no-store").send("اطلاعات محصول موقتاً در دسترس نیست.");
    return;
  }

  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/get_marketplace_public_share_card`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_item_type: itemType, p_item_id: itemId }),
      signal: AbortSignal.timeout(4500),
    });
    if (response.status === 404 || response.status === 406) {
      res.status(404).setHeader("X-Robots-Tag", "noindex").setHeader("Cache-Control", "no-store").send("این محصول برای نمایش عمومی در دسترس نیست.");
      return;
    }
    if (!response.ok) throw new Error(`Public product lookup failed: ${response.status}`);
    const item = await response.json() as PublicItem | null;
    if (!item || !item.title || String(item.item_id).toLowerCase() !== itemId.toLowerCase()) {
      res.status(404).setHeader("X-Robots-Tag", "noindex").setHeader("Cache-Control", "no-store").send("این محصول برای نمایش عمومی در دسترس نیست.");
      return;
    }

    const canonical = `https://sarina-two.vercel.app/${itemType === "farmer_offer" ? "offer" : "product"}/${itemId}`;
    const seo = metadata(item, canonical);
    const deploymentHost = process.env.VERCEL_URL || "sarina-two.vercel.app";
    const shellResponse = await fetch(`https://${deploymentHost}/index.html`, {
      headers: { "Accept": "text/html" },
      signal: AbortSignal.timeout(3500),
    });
    if (!shellResponse.ok) throw new Error("Could not load application HTML shell");
    let html = await shellResponse.text();
    html = html.replace(/<html\b[^>]*>/i, '<html lang="' + htmlLocale + '" dir="' + htmlDirection + '">');
    html = html.replace(/<meta\b(?=[^>]*\bname=["']description["'])[^>]*>/i, "");
    html = html.replace(/<title>[^<]*<\/title>/i, "<title>" + escapeHtml(seo.title) + " | SARINA</title>");
    html = html.replace("</head>", seo.head + "\n</head>");
    res.status(200);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Vary", "Accept-Language");
    res.setHeader("X-Robots-Tag", "index, follow, max-image-preview:large");
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=1800");
    res.send(html);
  } catch (error) {
    res.status(503);
    res.setHeader("Retry-After", "60");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Robots-Tag", "noindex");
    res.send("صفحه محصول موقتاً در دسترس نیست. لطفاً کمی بعد دوباره تلاش کنید.");
  }
}

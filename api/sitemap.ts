export default async function handler(req: any, res: any) {
  const origin = "https://sarina-two.vercel.app";
  const base = `${origin}/`;
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  let urls = [`<url><loc>${base}</loc></url>`];

  if (supabaseUrl && anonKey) {
    try {
      const endpoint = new URL("/rest/v1/marketplace_products", supabaseUrl);
      endpoint.searchParams.set("select", "id,published_at");
      endpoint.searchParams.set("status", "eq.published");
      endpoint.searchParams.set("order", "published_at.desc");
      endpoint.searchParams.set("limit", "1000");
      const response = await fetch(endpoint, {
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` }
      });
      if (response.ok) {
        const products = await response.json();
        urls = urls.concat(products
          .filter((item: any) => typeof item.id === "string" && /^[0-9a-f-]{36}$/i.test(item.id))
          .map((item: any) => {
            const lastmod = item.published_at ? `<lastmod>${new Date(item.published_at).toISOString()}</lastmod>` : "";
            return `<url><loc>${origin}/product/${item.id}</loc>${lastmod}</url>`;
          }));
      }
    } catch {
      // Keep the public homepage in the sitemap if the catalog endpoint is temporarily unavailable.
    }
  }

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600");
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`);
}

// Vercel runs API handlers in Node.js; keep the runtime env typed without requiring Node globals in the browser tsconfig.
declare const process: { env: Record<string, string | undefined> };

export default async function handler(req: any, res: any) {
  const origin = "https://sarina-two.vercel.app";
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
  const urls = [`<url><loc>${origin}/</loc></url>`];

  // Only list products that the public share-card RPC can actually resolve.
  // The anonymous policy permits verified company-supply products, not every published row.
  if (supabaseUrl && anonKey) {
    try {
      const endpoint = new URL("/rest/v1/marketplace_products", supabaseUrl);
      endpoint.searchParams.set("select", "id,published_at");
      endpoint.searchParams.set("status", "eq.published");
      endpoint.searchParams.set("market_section", "eq.company_supplies");
      endpoint.searchParams.set("order", "published_at.desc");
      endpoint.searchParams.set("limit", "1000");
      const response = await fetch(endpoint, {
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
        signal: AbortSignal.timeout(7000),
      });
      if (response.ok) {
        const rows = await response.json();
        for (const row of rows) {
          if (typeof row.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(row.id)) continue;
          const date = row.published_at ? new Date(row.published_at) : null;
          const lastmod = date && Number.isFinite(date.getTime()) ? `<lastmod>${date.toISOString()}</lastmod>` : "";
          urls.push(`<url><loc>${origin}/product/${row.id}</loc>${lastmod}</url>`);
        }
      }
    } catch {
      // A failed public catalog lookup must not prevent the homepage sitemap from being served.
    }
  }

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600");
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`);
}

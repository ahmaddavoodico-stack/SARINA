export default async function handler(req: any, res: any) {
  const origin = "https://sarina-two.vercel.app";
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
  const urls = [`<url><loc>${origin}/</loc></url>`];

  const addPublicRows = async (table: string, idPrefix: string, dateColumn: string) => {
    if (!supabaseUrl || !anonKey) return;
    try {
      const endpoint = new URL(`/rest/v1/${table}`, supabaseUrl);
      endpoint.searchParams.set("select", `id,${dateColumn}`);
      if (table === "marketplace_products") endpoint.searchParams.set("status", "eq.published");
      endpoint.searchParams.set("order", `${dateColumn}.desc`);
      endpoint.searchParams.set("limit", "1000");
      const response = await fetch(endpoint, {
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
        signal: AbortSignal.timeout(7000),
      });
      if (!response.ok) return;
      const rows = await response.json();
      for (const row of rows) {
        if (typeof row.id !== "string" || !/^[0-9a-f-]{36}$/i.test(row.id)) continue;
        const date = row[dateColumn] ? new Date(row[dateColumn]) : null;
        const lastmod = date && Number.isFinite(date.getTime()) ? `<lastmod>${date.toISOString()}</lastmod>` : "";
        urls.push(`<url><loc>${origin}/${idPrefix}/${row.id}</loc>${lastmod}</url>`);
      }
    } catch {
      // A failed public source must not prevent the rest of the sitemap from being served.
    }
  };

  await Promise.all([
    addPublicRows("marketplace_products", "product", "published_at"),
    addPublicRows("marketplace_produce_offers_public", "offer", "created_at"),
  ]);

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600");
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`);
}

// GET: public prices (VND) and stock for VietQR checkout. No customer data in or out.
import { admin, cors, json, setting } from '../_shared/http.ts';
import { loadCatalog } from '../_shared/catalog.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  try {
    const db = admin();
    const cat = await loadCatalog(db);
    const items: Record<string, { price: number | null; in_stock: boolean; kind: string }> = {};
    for (const [sku, c] of cat) if (c.active) items[sku] = { price: c.price, kind: c.kind, in_stock: c.kind === 'digital' || (c.available ?? 0) > 0 };
    return json(req, {
      ship_fee: Number(await setting(db, 'ship_fee_vnd', 30000)),
      free_ship_from: Number(await setting(db, 'free_ship_from_vnd', 300000)),
      items,
    }, 200, { 'Cache-Control': 'public, max-age=60' });
  } catch (e) {
    console.error(e);
    return json(req, { error: 'unavailable' }, 503);
  }
});

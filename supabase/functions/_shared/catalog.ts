import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { CatalogEntry } from './pricing.ts';
import { printCatalog } from './sheets.ts';

let memo: { at: number; map: Map<string, CatalogEntry> } | null = null;

/** Everything sellable with VietQR: digital prices from the database, print prices and stock from the sheet. Cached 60 s. */
export async function loadCatalog(db: SupabaseClient, fresh = false): Promise<Map<string, CatalogEntry>> {
  if (!fresh && memo && Date.now() - memo.at < 60_000) return memo.map;
  const { data, error } = await db.from('catalog_items').select('sku, kind, name, price_vnd, active, available_from');
  if (error) throw error;
  let sheet = new Map<string, { price: number | null; available: number }>();
  try { sheet = await printCatalog(); } catch (e) { console.error('sheet read failed', e); }   // print simply shows no price
  const map = new Map<string, CatalogEntry>();
  for (const r of data ?? []) {
    const s = sheet.get(r.sku);
    const active = r.active && (!r.available_from || new Date(r.available_from).getTime() <= Date.now());
    map.set(r.sku, r.kind !== 'print'   // digital and tip: price from the database, no stock
      ? { sku: r.sku, kind: r.kind, name: r.name, price: r.price_vnd, available: null, active }
      : { sku: r.sku, kind: 'print', name: r.name, price: s?.price ?? null, available: s?.available ?? 0, active });
  }
  memo = { at: Date.now(), map };
  return map;
}

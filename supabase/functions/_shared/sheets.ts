// Google Sheets access for the sheet "Brickhaven - Bán hàng & Kho", through a service account.
// Secrets: GOOGLE_SERVICE_ACCOUNT (the JSON key, whole), SHEET_ID. The sheet is shared with the service account's email as Editor.
// Columns G, J, K of 'Đơn hàng' and most of 'Kho' are ARRAYFORMULAs: this module never writes into them.
const enc = new TextEncoder();
const b64url = (b: Uint8Array | string) =>
  btoa(typeof b === 'string' ? b : String.fromCharCode(...b)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

let cached: { token: string; exp: number } | null = null;

async function token(): Promise<string> {
  if (cached && cached.exp > Date.now() / 1000 + 60) return cached.token;
  const sa = JSON.parse(Deno.env.get('GOOGLE_SERVICE_ACCOUNT') ?? '{}');
  if (!sa.client_email || !sa.private_key) throw new Error('GOOGLE_SERVICE_ACCOUNT is not set');
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${head}.${claim}`)));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${b64url(sig)}` }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`google token: ${j.error ?? r.status}`);
  cached = { token: j.access_token, exp: now + (j.expires_in ?? 3600) };
  return cached.token;
}

const base = () => `https://sheets.googleapis.com/v4/spreadsheets/${Deno.env.get('SHEET_ID')}`;
const q = (range: string) => encodeURIComponent(range);

async function call(path: string, init: RequestInit = {}) {
  const r = await fetch(base() + path, { ...init, headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`sheets ${r.status}: ${j.error?.message ?? ''}`);
  return j;
}

export async function getRanges(ranges: string[]): Promise<string[][][]> {
  const j = await call(`/values:batchGet?${ranges.map((r) => 'ranges=' + q(r)).join('&')}&valueRenderOption=UNFORMATTED_VALUE`);
  return (j.valueRanges ?? []).map((v: { values?: string[][] }) => v.values ?? []);
}

/** Print prices (Sản phẩm!I) and stock that can still be sold: Kho!F (Tồn) minus items in orders still 'Chờ xử lý'. */
export async function printCatalog(): Promise<Map<string, { price: number | null; available: number }>> {
  const [prod, kho, orders] = await getRanges(["'Sản phẩm'!A2:I", "'Kho'!A2:F", "'Đơn hàng'!D2:L"]);
  const pending = new Map<string, number>();
  for (const r of orders) if (r[0] && r[8] === 'Chờ xử lý') pending.set(String(r[0]), (pending.get(String(r[0])) ?? 0) + (Number(r[1]) || 0));
  const stock = new Map<string, number>();
  for (const r of kho) if (r[0]) stock.set(String(r[0]), Number(r[5]) || 0);
  const out = new Map<string, { price: number | null; available: number }>();
  for (const r of prod) {
    if (!r[0]) continue;
    const sku = String(r[0]), p = Number(r[8]);
    out.set(sku, { price: Number.isFinite(p) && p > 0 ? Math.round(p) : null, available: Math.max(0, (stock.get(sku) ?? 0) - (pending.get(sku) ?? 0)) });
  }
  return out;
}

export type SheetLine = { sku: string; qty: number; unit_price: number };

/** Adds an order to 'Đơn hàng'. Writes A:F with append (atomic, finds the next free row), then H:I and L:M on those rows. Returns the first row. */
export async function appendOrder(o: { date: string; code: string; lines: SheetLine[]; status: string; fee: number; note: string }): Promise<number> {
  const rows = o.lines.map((l) => [o.date, o.code, 'Website', l.sku, l.qty, l.unit_price]);
  const j = await call(`/values/${q("'Đơn hàng'!A:F")}:append?valueInputOption=USER_ENTERED&insertDataOption=OVERWRITE`, { method: 'POST', body: JSON.stringify({ values: rows }) });
  const m = /!A(\d+):F(\d+)/.exec(j.updates?.updatedRange ?? '');
  if (!m) throw new Error('sheets append: no range');
  const first = Number(m[1]);
  const data = o.lines.flatMap((_, i) => [
    { range: `'Đơn hàng'!H${first + i}:I${first + i}`, values: [[i === 0 ? o.fee : '', '']] },
    { range: `'Đơn hàng'!L${first + i}:M${first + i}`, values: [[o.status, i === 0 ? o.note : '']] },
  ]);
  await call('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data }) });
  return first;
}

/** Changes the status (column L) of every row of an order. Finds the rows by the order code in column B. */
export async function setOrderStatus(code: string, status: string, note?: string) {
  const [col] = await getRanges(["'Đơn hàng'!B2:B"]);
  const rows = col.map((r, i) => (String(r[0] ?? '') === code ? i + 2 : 0)).filter(Boolean);
  if (!rows.length) return 0;
  const data = rows.map((r) => ({ range: `'Đơn hàng'!L${r}`, values: [[status]] }));
  if (note) data.push({ range: `'Đơn hàng'!M${rows[0]}`, values: [[note]] });
  await call('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data }) });
  return rows.length;
}

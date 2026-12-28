// Master Data v2 resolver — handle dual storage (Supabase atau Spreadsheet)
// Cache in-memory per master name, TTL = sheet_cache_minutes (default 15m)

import { supabase } from './supabase';
import { fetchSheetsOptions, fetchSheetGrid, extractSheetsIdFromUrl } from './gsheets';
// Note: untuk 2-kolom (value + label), pakai fetchSheetGrid dengan kolom label-based keys

export type MasterCategory = {
  id: string;
  name: string;              // slug untuk referensi, e.g. 'sku_fitting'
  label: string;             // display, e.g. 'SKU Fitting'
  description: string | null;
  storage_mode: 'supabase' | 'spreadsheet';
  sheet_url: string | null;
  sheet_tab: string | null;
  sheet_label_col: string | null;
  sheet_value_col: string | null;
  sheet_cache_minutes: number;
  is_active: boolean;
  icon: string | null;
};

export type MasterOption = { value: string; label: string };

type CacheEntry = { data: MasterOption[]; expiresAt: number };
const cache = new Map<string, CacheEntry>();

export async function listMasterCategories(onlyActive = true): Promise<MasterCategory[]> {
  const q = supabase.from('master_categories').select('*').order('label');
  const { data, error } = onlyActive ? await q.eq('is_active', true) : await q;
  if (error) { console.error('listMasterCategories:', error); return []; }
  return (data as MasterCategory[]) ?? [];
}

export async function getMasterCategoryByName(name: string): Promise<MasterCategory | null> {
  const { data, error } = await supabase.from('master_categories').select('*').eq('name', name).limit(1).maybeSingle();
  if (error) { console.error('getMasterCategoryByName:', error); return null; }
  return (data as MasterCategory) || null;
}

export async function resolveMasterOptions(name: string, force = false): Promise<MasterOption[]> {
  const now = Date.now();
  const hit = cache.get(name);
  if (!force && hit && hit.expiresAt > now) return hit.data;

  const cat = await getMasterCategoryByName(name);
  if (!cat) return [];

  let data: MasterOption[] = [];
  try {
    if (cat.storage_mode === 'spreadsheet' && cat.sheet_url && cat.sheet_label_col) {
      const src = buildSheetsSource(cat);
      if (src) {
        if (cat.sheet_value_col && cat.sheet_value_col !== cat.sheet_label_col) {
          // Pakai 2 kolom: value + label — fetch whole grid, pick 2 cols by header
          const id = extractSheetsIdFromUrl(cat.sheet_url);
          if (id) {
            const tab = cat.sheet_tab || 'Sheet1';
            const grid = await fetchSheetGrid(id, tab);
            const valCol = cat.sheet_value_col;
            const lblCol = cat.sheet_label_col;
            data = grid.rows.map((row) => {
              const v = row[valCol];
              const l = row[lblCol];
              return { value: v != null ? String(v) : '', label: l != null ? String(l) : (v != null ? String(v) : '') };
            }).filter((o) => o.value);
          }
        } else {
          const list = await fetchSheetsOptions(src);
          data = list.map((v) => ({ value: v, label: v }));
        }
      }
    } else {
      // Supabase mode → ambil dari master_options (fallback ke master_items kalau kosong)
      const { data: opts } = await supabase
        .from('master_options')
        .select('value,label,order_index')
        .eq('category', cat.name)
        .eq('is_active', true)
        .order('order_index');
      if (opts && opts.length) {
        data = (opts as MasterOption[]);
      } else {
        // fallback cek master_items (general item master)
        const { data: items } = await supabase
          .from('master_items')
          .select('kode,nama')
          .eq('is_active', true)
          .order('nama')
          .limit(500);
        if (items) {
          data = (items as { kode: string; nama: string }[]).map((r) => ({ value: r.kode, label: r.nama }));
        }
      }
    }
  } catch (err) {
    console.error('resolveMasterOptions:', name, err);
    data = [];
  }

  const ttlMin = cat.sheet_cache_minutes || 15;
  cache.set(name, { data, expiresAt: now + ttlMin * 60_000 });
  return data;
}

function buildSheetsSource(cat: MasterCategory): string | null {
  const id = cat.sheet_url ? extractSheetsIdFromUrl(cat.sheet_url) : null;
  if (!id || !cat.sheet_label_col) return null;
  const tab = cat.sheet_tab || 'Sheet1';
  return `gsheets:${id}:${tab}:${cat.sheet_label_col}`;
}

export function invalidateMasterCache(name?: string) {
  if (name) cache.delete(name);
  else cache.clear();
}

// Preview data (untuk Admin UI): sample N row dari sumber
export async function previewMaster(name: string, limit = 10): Promise<MasterOption[]> {
  const list = await resolveMasterOptions(name, true);
  return list.slice(0, limit);
}

// Test connection ke spreadsheet
export async function testSheetConnection(url: string, tab: string | null, labelCol: string): Promise<{ ok: boolean; count?: number; sample?: string[]; error?: string }> {
  try {
    const id = extractSheetsIdFromUrl(url);
    if (!id) return { ok: false, error: 'URL spreadsheet tidak valid' };
    const src = `gsheets:${id}:${tab || 'Sheet1'}:${labelCol}`;
    const list = await fetchSheetsOptions(src);
    return { ok: true, count: list.length, sample: list.slice(0, 5) };
  } catch (e) {
    return { ok: false, error: String(e instanceof Error ? e.message : e) };
  }
}

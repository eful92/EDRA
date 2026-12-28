// JSON Rules Engine — rule-based validation yang data-driven (admin-editable)
// Setiap template bisa punya banyak rule dengan expression + action
// Expression syntax sama dengan formula.ts tapi extended dengan string literals + and/or
// Rule actions: error, warn, require

import { evalFormula } from './formula';

export type Rule = {
  when: string;        // ekspresi — mis: "afkir > qty" atau "keterangan != 'CUKUP'"
  then: {
    action: 'error' | 'warn' | 'require' | 'show' | 'hide';
    message?: string;
    field?: string;    // target field_key untuk 'require' (field apa yg jadi wajib)
  };
};

export type RuleResult = {
  field: string;       // field_key mana yang di-flag (atau '_form' untuk global)
  level: 'error' | 'warn';
  message: string;
};

// Preprocess: dukung string literal "..." dan 'and' 'or', ubah ke operator formula.ts
function toExpr(when: string, values: Record<string, unknown>): { expr: string; locals: Record<string, number> } {
  const locals: Record<string, number> = {};
  let counter = 0;
  // String comparison: ganti string literal di kiri/kanan '==' atau '!='
  // Contoh: keterangan == 'CUKUP' -> compare string keterangan dengan 'CUKUP'
  // Trick: hashing string jadi number untuk dibandingkan equality
  const strHash = (s: string): number => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h;
  };
  // Replace quoted strings: 'xxx' atau "xxx" -> __strN__ dengan hash sebagai nilainya
  let expr = when.replace(/(['"])([^'"]*)\1/g, (_m, _q, s) => {
    const name = '__s' + (counter++);
    locals[name] = strHash(String(s));
    return name;
  });
  // Replace field references pada context values untuk operator == / != (hash string value juga)
  // Kalau nilai field adalah string, hash
  for (const [k, v] of Object.entries(values)) {
    if (typeof v === 'string' && v !== '') {
      const n = Number(v);
      if (isNaN(n)) locals[k] = strHash(v);
    }
  }
  // Replace 'and' / 'or' / 'not' dengan operator formula
  // Tidak native di formula; ubah 'A and B' jadi 'if(A, B, 0)', 'A or B' jadi 'if(A, 1, if(B,1,0))'
  // Keep simple: pattern biner
  expr = expr.replace(/\s+and\s+/gi, ') * (');   // short-circuit via multiplikasi boolean
  expr = expr.replace(/\s+or\s+/gi, ') + (');
  if (/\sand\s|\sor\s/i.test(when)) expr = '(' + expr + ')';
  return { expr, locals };
}

export function evalRule(when: string, values: Record<string, unknown>): boolean {
  try {
    const { expr, locals } = toExpr(when, values);
    const result = evalFormula(expr, { ...values, ...locals });
    return result != null && result !== 0;
  } catch {
    return false;
  }
}

export function runRules(rules: Rule[], values: Record<string, unknown>): RuleResult[] {
  const out: RuleResult[] = [];
  for (const r of rules || []) {
    if (!r?.when || !r?.then) continue;
    const fired = evalRule(r.when, values);
    if (!fired) continue;
    if (r.then.action === 'error') out.push({ field: r.then.field || '_form', level: 'error', message: r.then.message || 'Rule error' });
    else if (r.then.action === 'warn') out.push({ field: r.then.field || '_form', level: 'warn', message: r.then.message || 'Rule warning' });
    else if (r.then.action === 'require') {
      const target = r.then.field; if (!target) continue;
      const v = values[target];
      const empty = v == null || v === '' || (Array.isArray(v) && v.length === 0);
      if (empty) out.push({ field: target, level: 'error', message: r.then.message || target + ' wajib diisi' });
    }
    // show/hide tidak menghasilkan RuleResult — dihandle via getHiddenFields
  }
  return out;
}

/**
 * Hitung field_key yang harus disembunyikan berdasarkan rules action show/hide.
 * Default: semua field visible. Rule `show` → field hanya visible kalau kondisi true.
 * Rule `hide` → field hidden kalau kondisi true.
 * Kalau ada konflik: show menang (default visibility jadi hidden, show re-expose).
 */
export function getHiddenFields(rules: Rule[], values: Record<string, unknown>): Set<string> {
  const explicitShow = new Set<string>();   // field yg di-manage by 'show' rules
  const hideFinal = new Set<string>();
  for (const r of rules || []) {
    if (!r?.when || !r?.then || !r.then.field) continue;
    if (r.then.action === 'show') {
      explicitShow.add(r.then.field);
      // kalau rule show tidak fired → field hidden
      if (!evalRule(r.when, values)) hideFinal.add(r.then.field);
    }
    if (r.then.action === 'hide') {
      if (evalRule(r.when, values)) hideFinal.add(r.then.field);
    }
  }
  // Clean: kalau field ada di explicitShow dan rule-nya fired, jangan hidden
  for (const r of rules || []) {
    if (r?.then?.action === 'show' && r.then.field && explicitShow.has(r.then.field)) {
      if (evalRule(r.when, values)) hideFinal.delete(r.then.field);
    }
  }
  return hideFinal;
}

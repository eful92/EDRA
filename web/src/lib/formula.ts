// Mini formula evaluator — tanpa dependency, aman (tidak eval JS)
// Support: + - * / % ( ), numbers, field references by key (word), functions:
//   min(a,b,...), max(a,b,...), round(x), abs(x), avg(a,b,...), if(cond, a, b), sum(a,b,...)
// Comparisons di dalam if(): > < == != >= <=
// Return: number | null (null = error / division by zero / missing field)

type Tok = { t: 'n'|'op'|'id'|'('|')'|','|'cmp'; v: string | number };

function tokenize(s: string): Tok[] {
  const toks: Tok[] = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '(' || c === ')' || c === ',') { toks.push({ t: c as '('|')'|',', v: c }); i++; continue; }
    if (c === '+' || c === '-' || c === '*' || c === '/' || c === '%') { toks.push({ t: 'op', v: c }); i++; continue; }
    if (c === '>' || c === '<' || c === '=' || c === '!') {
      const next = s[i+1]; const two = c + (next || '');
      if (two === '>=' || two === '<=' || two === '==' || two === '!=') { toks.push({ t: 'cmp', v: two }); i += 2; continue; }
      if (c === '>' || c === '<') { toks.push({ t: 'cmp', v: c }); i++; continue; }
      if (c === '=') { toks.push({ t: 'cmp', v: '==' }); i++; continue; }
      throw new Error('Operator tak dikenal: ' + c);
    }
    if (/[0-9.]/.test(c)) {
      let j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++;
      toks.push({ t: 'n', v: Number(s.slice(i, j)) });
      i = j; continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      let j = i; while (j < s.length && /[a-zA-Z0-9_]/.test(s[j])) j++;
      toks.push({ t: 'id', v: s.slice(i, j) });
      i = j; continue;
    }
    throw new Error('Karakter tidak valid: ' + c);
  }
  return toks;
}

function evaluate(expr: string, ctx: Record<string, number>): number | null {
  try {
    const toks = tokenize(expr);
    let p = 0;

    function peek(): Tok | undefined { return toks[p]; }
    function take(): Tok { return toks[p++]; }

    function parseArgs(): number[] {
      const args: number[] = [];
      if (peek()?.t === ')') { take(); return args; }
      args.push(parseExpr());
      while (peek()?.t === ',') { take(); args.push(parseExpr()); }
      if (take()?.t !== ')') throw new Error('expected )');
      return args;
    }

    function parsePrimary(): number {
      const tok = take();
      if (!tok) throw new Error('unexpected end');
      if (tok.t === 'n') return tok.v as number;
      if (tok.t === '(') { const v = parseExpr(); if (take()?.t !== ')') throw new Error('expected )'); return v; }
      if (tok.t === 'op' && tok.v === '-') return -parsePrimary();
      if (tok.t === 'op' && tok.v === '+') return parsePrimary();
      if (tok.t === 'id') {
        const name = tok.v as string;
        if (peek()?.t === '(') {
          take(); const args = parseArgs();
          switch (name) {
            case 'min': return Math.min(...args);
            case 'max': return Math.max(...args);
            case 'round': return Math.round(args[0]);
            case 'abs': return Math.abs(args[0]);
            case 'sum': return args.reduce((a, b) => a + b, 0);
            case 'avg': return args.length ? args.reduce((a, b) => a + b, 0) / args.length : 0;
            case 'if': {
              // if(cond, a, b) — cond harus dari comparison; args[0] sudah integer 1/0
              return args[0] ? args[1] : args[2];
            }
            default: throw new Error('fungsi tidak dikenal: ' + name);
          }
        }
        // field reference
        const v = ctx[name];
        if (v === undefined || v === null || v === '' as unknown) return 0;
        const n = Number(v);
        return isNaN(n) ? 0 : n;
      }
      throw new Error('unexpected token');
    }

    function parseMul(): number {
      let left = parsePrimary();
      while (peek()?.t === 'op' && ['*','/','%'].includes(peek()!.v as string)) {
        const op = take().v;
        const right = parsePrimary();
        if (op === '*') left = left * right;
        else if (op === '/') { if (right === 0) throw new Error('div/0'); left = left / right; }
        else left = left % right;
      }
      return left;
    }

    function parseAdd(): number {
      let left = parseMul();
      while (peek()?.t === 'op' && ['+','-'].includes(peek()!.v as string)) {
        const op = take().v;
        const right = parseMul();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseCmp(): number {
      const left = parseAdd();
      if (peek()?.t === 'cmp') {
        const op = take().v as string;
        const right = parseAdd();
        if (op === '>') return left > right ? 1 : 0;
        if (op === '<') return left < right ? 1 : 0;
        if (op === '>=') return left >= right ? 1 : 0;
        if (op === '<=') return left <= right ? 1 : 0;
        if (op === '==') return left === right ? 1 : 0;
        if (op === '!=') return left !== right ? 1 : 0;
      }
      return left;
    }

    function parseExpr(): number { return parseCmp(); }

    const result = parseExpr();
    if (p < toks.length) throw new Error('extra tokens');
    if (isNaN(result) || !isFinite(result)) return null;
    return result;
  } catch { return null; }
}

export function evalFormula(expr: string, values: Record<string, unknown>): number | null {
  const ctx: Record<string, number> = {};
  for (const [k, v] of Object.entries(values)) {
    const n = Number(v);
    if (!isNaN(n) && isFinite(n)) ctx[k] = n;
  }
  return evaluate(expr, ctx);
}

// Cari field reference (word) di expression — untuk dependency tracking
export function formulaDeps(expr: string): string[] {
  const fnNames = new Set(['min','max','round','abs','sum','avg','if']);
  const deps = new Set<string>();
  const re = /[a-zA-Z_][a-zA-Z0-9_]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(expr))) {
    if (!fnNames.has(m[0])) deps.add(m[0]);
  }
  return [...deps];
}

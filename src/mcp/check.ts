/** Small validator for plain JSON. It collects every problem with its path instead of stopping at the first. */
export type Rule =
  | { t: 'num'; min?: number; max?: number; int?: boolean }
  | { t: 'str'; one?: readonly string[]; id?: boolean; max?: number }
  | { t: 'bool' }
  /** Any JSON value inside an object: configurations of other packages. */
  | { t: 'free' }
  | { t: 'arr'; of: Rule; min?: number; max?: number }
  | { t: 'obj'; fields: Fields };
/** A name ending in "!" is required. */
export type Fields = Record<string, Rule>;

export const ID = /^[a-zA-Z][\w-]{0,63}$/;
export const num = (min = -1e4, max = 1e4): Rule => ({ t: 'num', min, max });
export const int = (min: number, max: number): Rule => ({ t: 'num', min, max, int: true });
export const str = (max = 400): Rule => ({ t: 'str', max });
export const one = (...values: string[]): Rule => ({ t: 'str', one: values });
export const id: Rule = { t: 'str', id: true };
export const bool: Rule = { t: 'bool' };
export const free: Rule = { t: 'free' };
export const arr = (of: Rule, min = 0, max = 64): Rule => ({ t: 'arr', of, min, max });
export const obj = (fields: Fields): Rule => ({ t: 'obj', fields });

const show = (v: unknown): string => { const s = JSON.stringify(v) ?? String(v); return s.length > 60 ? `${s.slice(0, 57)}...` : s; };
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Closest known name, for "did you mean". */
export function closest(word: string, known: readonly string[]): string {
  const distance = (a: string, b: string): number => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    return row[b.length]!;
  };
  const best = known.map((k) => [distance(word.toLowerCase(), k.toLowerCase()), k] as const).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] <= Math.max(2, word.length / 3) ? ` Did you mean "${best[1]}"?` : '';
}

export function check(value: unknown, rule: Rule, path: string, problems: string[]): void {
  const bad = (what: string): void => { problems.push(`${path}: ${what}, got ${show(value)}`); };
  switch (rule.t) {
    case 'num':
      if (typeof value !== 'number' || !Number.isFinite(value)) return bad('must be a number');
      if (rule.int && !Number.isInteger(value)) return bad('must be a whole number');
      if (value < (rule.min ?? -Infinity) || value > (rule.max ?? Infinity)) bad(`must be between ${rule.min} and ${rule.max}`);
      return;
    case 'str':
      if (typeof value !== 'string' || !value) return bad('must be text');
      if (rule.one && !rule.one.includes(value)) return bad(`must be one of ${rule.one.join(', ')}`);
      if (rule.id && !ID.test(value)) return bad('must be an id (letters, numbers, - and _, starting with a letter)');
      if (value.length > (rule.max ?? 400)) bad(`must have at most ${rule.max ?? 400} characters`);
      return;
    case 'bool': if (typeof value !== 'boolean') bad('must be true or false'); return;
    case 'free': if (!isObject(value)) bad('must be an object'); return;
    case 'arr':
      if (!Array.isArray(value)) return bad('must be a list');
      if (value.length < (rule.min ?? 0) || value.length > (rule.max ?? 64)) return bad(`must have ${rule.min ?? 0} to ${rule.max ?? 64} items`);
      value.forEach((v, i) => check(v, rule.of, `${path}[${i}]`, problems));
      return;
    case 'obj': {
      if (!isObject(value)) return bad('must be an object');
      const known = Object.keys(rule.fields).map((k) => k.replace('!', ''));
      for (const k of Object.keys(value)) if (!known.includes(k)) problems.push(`${path}.${k}: unknown field.${closest(k, known)} Fields: ${known.join(', ')}`);
      for (const [k, r] of Object.entries(rule.fields)) {
        const name = k.replace('!', '');
        if (Object.hasOwn(value, name)) check(value[name], r, `${path}.${name}`, problems);
        else if (k.endsWith('!')) problems.push(`${path}.${name}: required`);
      }
    }
  }
}
/** One line per field, for the guides: `range! number 0-60`. */
export function describeFields(fields: Fields): string {
  const text = (r: Rule): string => r.t === 'num' ? `number ${r.min}..${r.max}` : r.t === 'str' ? (r.one ? r.one.join('|') : r.id ? 'id' : 'text') : r.t === 'arr' ? `[${text(r.of)}]` : r.t === 'obj' ? `{ ${Object.entries(r.fields).map(([k, v]) => `${k}: ${text(v)}`).join(', ')} }` : r.t === 'bool' ? 'boolean' : 'object';
  return Object.entries(fields).map(([k, r]) => `${k}: ${text(r)}`).join('\n');
}

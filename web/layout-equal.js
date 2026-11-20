// Structural equality of two JSON documents (the layout's: plain objects, arrays, strings, numbers, booleans, null);
// key order does not matter. Pure.
function layoutEqual(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  const arr = Array.isArray(a);
  if (arr !== Array.isArray(b)) return false;
  if (arr) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!layoutEqual(a[i], b[i])) return false;
    return true;
  }
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (!(k in b) || !layoutEqual(a[k], b[k])) return false;
  return true;
}

export const LayoutEqual = { equal: layoutEqual };

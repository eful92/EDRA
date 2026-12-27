import { useEffect, useState } from 'react';

/**
 * useDebounced — delay update value sampai user berhenti mengetik.
 * Pakai untuk search input, filter yang trigger query berat.
 *
 *   const [q, setQ] = useState('');
 *   const qDeb = useDebounced(q, 250);
 *   useMemo(() => filter(rows, qDeb), [rows, qDeb]);
 */
export function useDebounced<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const h = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(h);
  }, [value, delay]);
  return debounced;
}

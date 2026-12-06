import { useEffect, useState } from 'react';
import { loadMath, type MathEngine } from './math';

/** Tải MathJax khi cần (khi có công thức cần hiển thị) */
export function useMathEngine(needed = true): MathEngine | null {
  const [engine, setEngine] = useState<MathEngine | null>(null);
  useEffect(() => {
    if (!needed || engine) return;
    let alive = true;
    loadMath().then((e) => alive && setEngine(e), (err) => console.error('Không tải được MathJax', err));
    return () => {
      alive = false;
    };
  }, [needed, engine]);
  return engine;
}

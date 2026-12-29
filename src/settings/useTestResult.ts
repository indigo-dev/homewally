import { useEffect, useState } from 'react';

// A fresh result supersedes the last one. Only successful feedback expires.
export function useTestResult<T extends { busy: true } | { busy: false; ok: boolean }>() {
  const [result, setResult] = useState<T | null>(null);
  useEffect(() => {
    if (!result || result.busy || !result.ok) return;
    const timer = window.setTimeout(() => setResult((current) => (current === result ? null : current)), 3500);
    return () => clearTimeout(timer);
  }, [result]);
  return [result, setResult] as const;
}

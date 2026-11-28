import { useEffect, useState } from 'react';
import { getWordImage } from '../lib/images';

/** 取词图；undefined = 还在查，null = 没有图（不渲染图块） */
export function useWordImage(word: string | undefined): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    if (!word) {
      setUrl(null);
      return;
    }
    setUrl(undefined);
    getWordImage(word).then(next => {
      if (!cancelled) setUrl(next);
    });
    return () => { cancelled = true; };
  }, [word]);

  return url;
}

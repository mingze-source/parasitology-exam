import React, { useEffect, useState } from 'react';
import { ImageOff, Loader2 } from 'lucide-react';
import { useLearnImage } from '../../learn/api';
import { useNear } from '../../lib/onScreen';

/** Image from /api/learn; loads while it is on or near the screen. */
export function SecureImage({ file, alt, className = '', imgClassName = '', fit = 'contain', eager = false }: {
  file: string; alt: string; className?: string; imgClassName?: string; fit?: 'contain' | 'cover'; eager?: boolean; key?: React.Key;
}) {
  const [ref, near] = useNear<HTMLDivElement>(eager);
  const wanted = file ? 'thumb/'+file.split('.')[0]+'.webp' : null;
  // Once loaded it stays, also after scrolling past
  const [loaded, setLoaded] = useState<string | null>(null);
  const { url, error } = useLearnImage(near || loaded === wanted ? wanted : null);
  useEffect(() => { if (url) setLoaded(wanted); }, [url, wanted]);
  return (
    <div ref={ref} className={`relative overflow-hidden bg-[var(--ui-surface-3)] ${className}`}>
      {url ? (
        <img src={url} alt={alt} className={`w-full h-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${imgClassName}`} decoding="async" draggable={false} />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-slate-600" aria-hidden={!error}>
          {error ? <span className="flex flex-col items-center gap-1 text-[12px]"><ImageOff size={20} />圖片載入失敗</span> : <Loader2 size={18} className="animate-spin" />}
        </div>
      )}
    </div>
  );
}

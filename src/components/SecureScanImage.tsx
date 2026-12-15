import { useEffect, useState, type CSSProperties } from 'react';
import { ImageOff } from 'lucide-react';
import { resolveProtectedImageUrl } from '../services/api';

interface SecureScanImageProps {
  src: string;
  alt: string;
  authToken: string | null;
  className?: string;
  style?: CSSProperties;
}

export function SecureScanImage({
  src,
  alt,
  authToken,
  className = '',
  style,
}: SecureScanImageProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(
    src.startsWith('/api/uploads/') ? null : src
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let revokedUrl: string | null = null;
    let active = true;
    setFailed(false);

    if (!src.startsWith('/api/uploads/')) {
      setResolvedSrc(src);
      return;
    }

    resolveProtectedImageUrl(src, authToken)
      .then((objUrl) => {
        if (!active) {
          if (objUrl.startsWith('blob:')) URL.revokeObjectURL(objUrl);
          return;
        }
        if (objUrl.startsWith('blob:')) {
          revokedUrl = objUrl;
        }
        setResolvedSrc(objUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [src, authToken]);

  if (failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs gap-1.5 p-4">
        <ImageOff className="w-6 h-6" aria-hidden="true" />
        <span>Radiograph unavailable</span>
      </div>
    );
  }

  if (!resolvedSrc) {
    return <div className="w-full h-full bg-slate-900/40 animate-pulse" />;
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      style={style}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

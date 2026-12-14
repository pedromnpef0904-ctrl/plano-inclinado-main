import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTexProps {
  tex: string;
  displayMode?: boolean;
  className?: string;
}

export const MathTex: React.FC<MathTexProps> = ({
  tex,
  displayMode = false,
  className = '',
}) => {
  const html = useMemo(() => {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  }, [tex, displayMode]);

  return (
    <span
      className={`katex-inline ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

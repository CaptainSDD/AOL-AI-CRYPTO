import React from 'react';
import quantaraLogo from './assets/quantara-logo.png';

type BrandMarkProps = {
  size?: number;
};

export function BrandMark({ size = 34 }: BrandMarkProps) {
  return (
    <img
      src={quantaraLogo}
      alt=""
      width={size}
      height={size}
      decoding="async"
      aria-hidden="true"
      style={{ display: 'block', objectFit: 'contain', flex: 'none' }}
    />
  );
}

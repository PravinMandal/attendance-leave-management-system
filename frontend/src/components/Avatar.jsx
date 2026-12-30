import { initials } from '../utils/format.js';

const PALETTES = [
  { bg: '#e2f5ec', fg: '#0b6f50' },
  { bg: '#e9effb', fg: '#3356ae' },
  { bg: '#fdf1dc', fg: '#9a5f0d' },
  { bg: '#efeafb', fg: '#5e41ab' },
  { bg: '#fbe9e7', fg: '#a53a3a' },
  { bg: '#e6f1f7', fg: '#2b6c8c' },
];

function paletteFor(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 997;
  return PALETTES[hash % PALETTES.length];
}

export default function Avatar({ name = '', size = 36, variant = 'soft' }) {
  if (variant === 'dark') {
    return (
      <span
        className="avatar"
        style={{
          width: size,
          height: size,
          fontSize: Math.max(10, size * 0.36),
          background: 'rgba(199, 243, 107, 0.16)',
          color: '#c7f36b',
          border: '1px solid rgba(199, 243, 107, 0.25)',
        }}
        aria-hidden="true"
      >
        {initials(name)}
      </span>
    );
  }
  const palette = paletteFor(name);
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.36),
        background: palette.bg,
        color: palette.fg,
      }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

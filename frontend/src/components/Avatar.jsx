import { initials } from '../utils/format.js';

export default function Avatar({ name = '', size = 36 }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) }}>
      {initials(name)}
    </span>
  );
}

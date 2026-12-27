export const clock = (t) =>
  [Math.floor(t / 3600) || null, Math.floor(t / 60) % 60, Math.floor(t % 60)]
    .filter((v) => v !== null)
    .map((v) => String(v).padStart(2, '0'))
    .join(':');

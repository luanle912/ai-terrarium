// Extra idle arm animations & props for expanded furniture/activities (called by web/office-draw-people.js).
export function extraActArms(R, act, sx, by, t, shD, sk, L) {
  const ph = Math.floor(t * 2) % 2;
  if (act === 'piano') {
    const p = Math.floor(t * 6) % 2;
    R(sx - 5, by - 11 - p, 1, 4, shD);
    R(sx - 5, by - 7 - p, 2, 1, sk);
    R(sx + 4, by - 12 + p, 1, 4, shD);
    R(sx + 4, by - 8 + p, 2, 1, sk);
  } else if (act === 'pool') {
    L();
    R(sx + 4, by - 11, 2, 1, shD);
    R(sx + 6, by - 11, 1, 1, sk);
    R(sx + 2 + ph, by - 10, 8, 1, '#c79a6b');
    R(sx + 10 + ph, by - 10, 1, 1, '#38bdf8');
  } else if (act === 'bbq') {
    L();
    R(sx + 4, by - 12 - ph, 1, 4, shD);
    R(sx + 5, by - 11 - ph, 3, 1, '#94a3b8');
  } else if (act === 'whiteboard') {
    L();
    const dy = Math.floor(t * 4) % 3;
    R(sx + 4, by - 15 + dy, 1, 5, shD);
    R(sx + 4, by - 16 + dy, 1, 1, sk);
    R(sx + 5, by - 16 + dy, 2, 1, '#2563eb');
  } else if (act === 'fireplace') {
    R(sx - 5, by - 11 - ph, 2, 4, shD);
    R(sx + 4, by - 11 - ph, 2, 4, shD);
    R(sx - 4, by - 8 - ph, 2, 1, sk);
    R(sx + 5, by - 8 - ph, 2, 1, sk);
  } else if (act === 'meeting' || act === 'sofa' || act === 'lounger') {
    L();
    R(sx + 4, by - 11 - ph, 1, 4, shD);
    R(sx + 4, by - 8 - ph, 2, 2, '#f5efe6');
  } else if (act === 'swing') {
    R(sx - 5, by - 14, 1, 5, shD);
    R(sx + 4, by - 14, 1, 5, shD);
    R(sx - 5, by - 15, 1, 1, sk);
    R(sx + 4, by - 15, 1, 1, sk);
  } else if (act === 'aquarium' || act === 'fountain' || act === 'printer' || act === 'tv') {
    L();
    R(sx + 4, by - 11, 2, 1, shD);
    R(sx + 6, by - 11 - ph, 1, 1, sk);
  } else if (act === 'stream' || act === 'podcast') {
    const p = Math.floor(t * 4) % 2;
    R(sx - 5, by - 11 - p, 1, 4, shD);
    R(sx + 4, by - 11 - (1 - p), 1, 4, shD);
    R(sx - 4, by - 8, 2, 1, sk);
    R(sx + 4, by - 8, 2, 1, sk);
  } else if (act === 'tinker') {
    L();
    R(sx + 4, by - 12 - ph, 1, 4, shD);
    R(sx + 5, by - 11 - ph, 2, 1, '#f59e0b');
  } else if (act === 'call') {
    L();
    R(sx + 4, by - 15, 1, 5, shD);
    R(sx + 3, by - 16, 2, 2, '#1e293b');
  } else if (act === 'vr') {
    const p = Math.floor(t * 3) % 2;
    R(sx - 6, by - 13 + p, 2, 4, shD);
    R(sx + 4, by - 13 + (1 - p), 2, 4, shD);
    R(sx - 6, by - 14 + p, 2, 1, '#38bdf8');
    R(sx + 4, by - 14 + (1 - p), 2, 1, '#38bdf8');
  } else if (act === 'music') {
    const p = Math.floor(t * 4) % 2;
    R(sx - 5, by - 12 - p, 1, 4, shD);
    R(sx + 4, by - 12 + p, 1, 4, shD);
  } else {
    return false;
  }
  return true;
}

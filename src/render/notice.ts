// A plain message over the whole page, for when the game itself cannot draw: no WebGL, no keyboard, a lost picture.
// Uses the game's lettering and colours on an ordinary 2D canvas, so it works without Phaser or a graphics card.
import { css, type ColorName } from '../art/palette';
import { faceOf, FONT, type FontKey } from '../ui/font';
import { textWidth, wrap } from '../ui/paint';

export interface Notice { set(title: string, lines: string[]): void; close(): void }

const LEFT = 24;

function write(g: CanvasRenderingContext2D, x: number, y: number, text: string, c: ColorName, font: FontKey): void {
  const f = faceOf(font);
  let prev = '';
  g.fillStyle = css(c);
  for (const ch of text) {
    if (ch === ' ') { x += f.space + f.gap; prev = ''; continue; }
    const m = f.glyphs.get(ch) ?? f.glyphs.get('?')!;
    x += f.kern.get(prev + ch) ?? 0;
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (m.bits[j * m.w + i]) g.fillRect(x + i, y + m.top + j, 1, 1);
    x += m.w + f.gap;
    prev = ch;
  }
}

export function notice(title: string, lines: string[]): Notice {
  const box = document.createElement('div'), cv = document.createElement('canvas');
  box.setAttribute('role', 'alert');
  box.style.cssText = `position:fixed;inset:0;z-index:1;background:${css('ink')}`;
  cv.setAttribute('role', 'img');
  box.append(cv);

  const draw = (): void => {
    const dpr = window.devicePixelRatio || 1, w = window.innerWidth * dpr, h = window.innerHeight * dpr;
    // As large as the game's own menus on a computer. On a small screen the words are what matters, so they get the room.
    const wide = window.innerWidth >= 900 && window.innerHeight >= 500;
    const k = Math.max(1, Math.floor(Math.min(w / (wide ? 480 : 190), h / (wide ? 270 : 150))));
    cv.width = Math.max(1, Math.ceil(w / k)); cv.height = Math.max(1, Math.ceil(h / k));
    cv.style.cssText = `display:block;image-rendering:pixelated;width:${(cv.width * k) / dpr}px;height:${(cv.height * k) / dpr}px`;
    const g = cv.getContext('2d')!, room = Math.min(260, cv.width - LEFT - 12), big = textWidth(title, FONT.big) <= room ? FONT.big : FONT.head;
    const rows = lines.map((l) => wrap(l, room)), tall = 40 + rows.reduce((n, r) => n + r.length * 11 + 6, 0);
    let y = Math.max(12, Math.floor((cv.height - tall) / 2.4));
    g.fillStyle = css('ink'); g.fillRect(0, 0, cv.width, cv.height);
    // The cable from the title, unplugged.
    const line = y + 9;
    g.fillStyle = css('steel'); g.fillRect(0, line, LEFT - 14, 1); g.fillRect(LEFT - 16, line - 3, 5, 7);
    g.fillStyle = css('haze'); g.fillRect(LEFT - 11, line - 2, 3, 1); g.fillRect(LEFT - 11, line + 2, 3, 1);
    write(g, LEFT, y, title, 'bone', big);
    y += 34;
    rows.forEach((r, i) => { for (const t of r) { write(g, LEFT, y, t, i === 0 ? 'frost' : 'haze', FONT.text); y += 11; } y += 6; });
    cv.setAttribute('aria-label', `${title}. ${lines.join(' ')}`);
  };
  draw();
  document.body.append(box);
  window.addEventListener('resize', draw);
  return {
    set: (t, l) => { title = t; lines = l; draw(); },
    close: () => { window.removeEventListener('resize', draw); box.remove(); },
  };
}

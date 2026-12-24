import { useEffect, useRef } from 'react';

/** The site's ◭ mark as a Christmas tree: light left half, dark right half. Drawn around x = 0, 118 high, standing on y = 0. */
function Tree() {
  return (
    <>
      <path d="M-7 -14 H7 V2 H-7 Z" fill="#6b4329" />
      <path d="M0 -118 L-24 -80 H-15 L-38 -46 H-27 L-54 -10 Q-27 -4 0 -4 Z" fill="#3fa873" />
      <path d="M0 -118 L24 -80 H15 L38 -46 H27 L54 -10 Q27 -4 0 -4 Z" fill="#1d6547" />
      {/* Snow on the branches */}
      <path d="M0 -118 L-24 -80 Q-19 -76 -14 -82 Q-9 -76 -4 -83 Q0 -77 4 -83 Q9 -76 14 -82 Q19 -76 24 -80 Z" fill="#f4f8ff" opacity=".93" />
      <path d="M-38 -46 Q-32 -40 -26 -48 L-19 -57 L-29 -59 Z M38 -46 Q32 -40 26 -48 L19 -57 L29 -59 Z" fill="#f4f8ff" opacity=".93" />
      <path d="M-54 -10 Q-46 -3 -40 -12 L-31 -23 L-42 -26 Z M54 -10 Q46 -3 40 -12 L31 -23 L42 -26 Z" fill="#f4f8ff" opacity=".93" />
      <path d="M-22 -62 Q2 -48 21 -64 M-34 -32 Q2 -14 34 -34" fill="none" stroke="#e4b66b" strokeWidth="2.6" strokeLinecap="round" />
      <g className="xmas-lights">
        <circle cx="-12" cy="-56" r="4.4" fill="#e5484d" /><circle cx="9" cy="-57" r="4.4" fill="#ffd166" />
        <circle cx="-22" cy="-25" r="4.8" fill="#5cb8ff" /><circle cx="1" cy="-22" r="4.8" fill="#e5484d" /><circle cx="23" cy="-27" r="4.8" fill="#ffd166" />
      </g>
      <path d="M0 -136 L4.4 -124.5 L16.5 -123.8 L7 -116 L10.2 -104.3 L0 -111 L-10.2 -104.3 L-7 -116 L-16.5 -123.8 L-4.4 -124.5 Z" fill="#ffd97a" stroke="#b9822d" strokeWidth="1.2" strokeLinejoin="round" />
    </>
  );
}

function Pine({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M0 -60 L-13 -38 H-8 L-20 -19 H-13 L-27 0 H27 L13 -19 H20 L8 -38 H13 Z" fill="#17392f" />
      <path d="M0 -60 L-13 -38 L-5 -42 L0 -37 L5 -42 L13 -38 Z M-20 -19 L-11 -31 L-5 -24 Z M20 -19 L11 -31 L5 -24 Z" fill="#c9d8ea" opacity=".8" />
    </g>
  );
}

function Gift({ x, y, w, h, paper, ribbon }: { x: number; y: number; w: number; h: number; paper: string; ribbon: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y={-h} width={w} height={h} rx="1.5" fill={paper} />
      <rect x={-w / 2 - 2} y={-h - 5} width={w + 4} height="7" rx="1.5" fill={paper} />
      <path d={`M${-w / 2} ${-h + 2} H${w / 2}`} stroke="#000" strokeOpacity=".25" strokeWidth="1.5" />
      <path d={`M0 0 V${-h - 5}`} stroke={ribbon} strokeWidth="4.5" />
      <path d={`M0 ${-h - 5} Q-12 ${-h - 17} -11 ${-h - 7} Q-8 ${-h - 3} 0 ${-h - 5} Q12 ${-h - 17} 11 ${-h - 7} Q8 ${-h - 3} 0 ${-h - 5}`} fill="none" stroke={ribbon} strokeWidth="2.6" strokeLinejoin="round" />
    </g>
  );
}

/** Stands in for the title on the start page. */
export function ChristmasScene() {
  return (
    <svg className="xmas-scene" viewBox="0 0 420 216" role="img" aria-label="AnalyzeForever">
      <defs>
        <radialGradient id="xmas-glow"><stop offset="0" stopColor="#ffdf9a" stopOpacity=".34" /><stop offset=".6" stopColor="#ffdf9a" stopOpacity=".1" /><stop offset="1" stopColor="#ffdf9a" stopOpacity="0" /></radialGradient>
        <linearGradient id="xmas-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6f9ff" /><stop offset="1" stopColor="#a9bcd6" /></linearGradient>
      </defs>
      <circle cx="210" cy="104" r="112" fill="url(#xmas-glow)" />
      <g fill="#fff">
        <circle cx="62" cy="40" r="1.5" /><circle cx="104" cy="70" r="1.2" /><circle cx="128" cy="24" r="1.8" /><circle cx="296" cy="30" r="1.4" /><circle cx="330" cy="64" r="1.8" /><circle cx="372" cy="36" r="1.3" />
      </g>
      <path d="M16 206 Q86 150 176 180 T404 206 Z" fill="#6f86a6" />
      <Pine x={74} y={182} size={1.05} /><Pine x={116} y={178} size={0.75} /><Pine x={318} y={184} size={0.8} /><Pine x={356} y={190} size={1.1} />
      <path d="M4 210 Q60 178 128 188 Q206 166 290 187 Q362 178 416 210 Q210 220 4 210 Z" fill="url(#xmas-snow)" />
      <g transform="translate(210 188) scale(1.28)"><Tree /></g>
      <Gift x={140} y={198} w={30} h={24} paper="#b3303f" ribbon="#ffd97a" /><Gift x={272} y={198} w={24} h={32} paper="#2d6fa8" ribbon="#f4f8ff" /><Gift x={300} y={201} w={28} h={18} paper="#e4b66b" ribbon="#a5273a" />
    </svg>
  );
}

/** Stands in for the ◭ in the top bar. */
export function ChristmasLogo() {
  return <svg className="xmas-logo" viewBox="-58 -140 116 146" aria-hidden="true"><Tree /></svg>;
}

const BULBS = ['#e5484d', '#ffd166', '#4cc38a', '#5cb8ff', '#e07ad0', '#ff9f43'];

/** The strip under the top bar, as a string of lights: two sagging loops of three bulbs, repeated across the page. */
export function ChristmasLights() {
  return (
    <svg className="xmas-string" width="100%" height="30" aria-hidden="true">
      <defs>
        <pattern id="xmas-string" width="240" height="30" patternUnits="userSpaceOnUse">
          <path d="M0 0 Q60 22 120 0 Q180 22 240 0" fill="none" stroke="#3c7a5b" strokeWidth="2" />
          {BULBS.map((color, i) => {
            const x = 24 + (i % 3) * 36 + (i > 2 ? 120 : 0), y = i % 3 === 1 ? 11 : 7;
            return (
              <g key={color} className="xmas-bulb" style={{ animationDelay: `${-0.7 * i}s` }}>
                <circle cx={x} cy={y + 9} r="9" fill={color} opacity=".2" />
                <rect x={x - 2.5} y={y} width="5" height="4" rx="1" fill="#2c5a43" />
                <path d={`M${x - 3.5} ${y + 4} Q${x - 5} ${y + 10} ${x} ${y + 14.5} Q${x + 5} ${y + 10} ${x + 3.5} ${y + 4} Z`} fill={color} />
              </g>
            );
          })}
        </pattern>
      </defs>
      <rect width="100%" height="30" fill="url(#xmas-string)" />
    </svg>
  );
}

/** A six-armed flake, drawn once and then copied for every large flake. */
function flakeImage() {
  const image = document.createElement('canvas');
  image.width = image.height = 48;
  const ctx = image.getContext('2d');
  if (!ctx) return image;
  ctx.translate(24, 24);
  ctx.strokeStyle = '#eef5ff';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let arm = 0; arm < 6; arm++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, -21);
    ctx.moveTo(-6, -18); ctx.lineTo(0, -12); ctx.lineTo(6, -18);
    ctx.stroke();
  }
  return image;
}

/**
 * Snow over the whole page. It never takes a click. `calm` is for pages with results:
 * fewer, fainter flakes, so tables and the replay stay readable.
 */
export function Snow({ calm }: { calm: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const image = flakeImage();
    let width = 0, height = 0, frame = 0, last = 0;
    const flakes = Array.from({ length: calm ? 70 : 170 }, (_, i) => {
      // Nearer flakes are larger, faster and brighter. Every eighth one shows its arms.
      const near = Math.random(), star = i % 8 === 0;
      return { x: Math.random(), y: Math.random(), near, star, size: star ? 7 + near * 9 : 1 + near * 2.4, fall: 22 + near * 58, sway: 8 + Math.random() * 20, phase: Math.random() * 6.28 };
    });
    const resize = () => {
      const ratio = Math.min(devicePixelRatio, 2);
      width = innerWidth; height = innerHeight;
      canvas.width = width * ratio; canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const draw = (now: number) => {
      const seconds = last ? Math.min(now - last, 50) / 1000 : 0;
      last = now;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#fff';
      for (const flake of flakes) {
        flake.y += (flake.fall * seconds) / height;
        if (flake.y > 1.03) { flake.y = -0.03; flake.x = Math.random(); }
        const x = flake.x * width + Math.sin(now / 1600 + flake.phase) * flake.sway, y = flake.y * height;
        ctx.globalAlpha = (0.35 + flake.near * 0.55) * (calm ? 0.45 : 1);
        if (flake.star) ctx.drawImage(image, x - flake.size / 2, y - flake.size / 2, flake.size, flake.size);
        else { ctx.beginPath(); ctx.arc(x, y, flake.size, 0, 6.29); ctx.fill(); }
      }
      frame = requestAnimationFrame(draw);
    };
    resize();
    frame = requestAnimationFrame(draw);
    addEventListener('resize', resize);
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', resize); };
  }, [calm]);
  return <canvas ref={ref} className="snow" aria-hidden="true" />;
}

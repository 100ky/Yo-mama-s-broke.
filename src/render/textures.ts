import * as THREE from 'three';
import { createPrng } from '../sim/prng';

/** All textures are drawn in code, so the game has no images to download. */
function createTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Herringbone parquet, one tile is 8 x 8 plank widths. */
export function createParquetTexture(): THREE.CanvasTexture {
  const size = 512;
  const cell = size / 8;
  const length = 4;
  const prng = createPrng(3);

  return createTexture(size, size, (ctx) => {
    const drawPlank = (column: number, row: number, isUpright: boolean) => {
      const width = (isUpright ? 1 : length) * cell;
      const height = (isUpright ? length : 1) * cell;
      const fill = `hsl(${prng.range(26, 31)} 47% ${prng.range(43, 52)}%)`;
      const grain = Array.from({ length: 5 }, () => prng.range(0.1, 0.9));
      // Planks that leave the tile on one side come back on the other
      for (const shiftX of [-size, 0, size]) {
        for (const shiftY of [-size, 0, size]) {
          const x = column * cell + shiftX;
          const y = row * cell + shiftY;
          ctx.fillStyle = fill;
          ctx.fillRect(x, y, width, height);
          ctx.strokeStyle = 'rgb(70 38 14 / 0.12)';
          ctx.lineWidth = 2;
          for (const at of grain) {
            ctx.beginPath();
            if (isUpright) {
              ctx.moveTo(x + at * width, y);
              ctx.lineTo(x + at * width, y + height);
            } else {
              ctx.moveTo(x, y + at * height);
              ctx.lineTo(x + width, y + at * height);
            }
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgb(60 32 12 / 0.55)';
          ctx.strokeRect(x, y, width, height);
        }
      }
    };

    for (let step = 0; step < length * 2; step += 1) {
      drawPlank(step, step, false);
      drawPlank(step, step - length * 2 + 1, true);
    }
  });
}

/** Rug from the seventies: rings in brown, orange and mustard. */
export function createRugTexture(): THREE.CanvasTexture {
  const size = 256;
  return createTexture(size, size, (ctx) => {
    ctx.fillStyle = '#5a3524';
    ctx.fillRect(0, 0, size, size);
    const rings: readonly [radius: number, color: string][] = [
      [0.47, '#c8602b'],
      [0.36, '#ecd9a8'],
      [0.28, '#7a3d22'],
      [0.19, '#dd9a34'],
      [0.09, '#5a3524'],
    ];
    for (const [radius, color] of rings) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, radius * size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#dd9a34';
    for (const x of [0, size]) {
      for (const y of [0, size]) {
        ctx.beginPath();
        ctx.arc(x, y, size * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/** Striped wallpaper with a column of ovals. */
export function createWallpaperTexture(): THREE.CanvasTexture {
  const size = 256;
  return createTexture(size, size, (ctx) => {
    ctx.fillStyle = '#e6d5a6';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#d8bd80';
    ctx.fillRect(0, 0, size * 0.42, size);
    ctx.fillStyle = '#b9793f';
    ctx.fillRect(size * 0.4, 0, size * 0.03, size);
    ctx.fillRect(size * 0.97, 0, size * 0.03, size);
    for (const [radius, color] of [
      [0.15, '#c17a3c'],
      [0.1, '#ecdcb0'],
      [0.05, '#8d5630'],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(
        size * 0.7,
        size * 0.5,
        radius * size,
        radius * size * 1.5,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  });
}

/** Kitchen linoleum, 2 x 2 tiles. */
export function createLinoTexture(): THREE.CanvasTexture {
  const size = 128;
  return createTexture(size, size, (ctx) => {
    ctx.fillStyle = '#e4dcc3';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#8f4a35';
    ctx.fillRect(0, 0, size / 2, size / 2);
    ctx.fillRect(size / 2, size / 2, size / 2, size / 2);
  });
}

/** One piece of a slot-car track: four slots with metal rails, worn plastic. */
export function createSlotTrackTexture(): THREE.CanvasTexture {
  const size = 512;
  const prng = createPrng(8);
  return createTexture(size, size, (ctx) => {
    ctx.fillStyle = '#4a4b50';
    ctx.fillRect(0, 0, size, size);

    ctx.lineWidth = 1.5;
    for (let i = 0; i < 90; i += 1) {
      const x = prng.range(0, size);
      const y = prng.range(0, size);
      ctx.strokeStyle = `rgb(235 230 215 / ${prng.range(0.03, 0.12)})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + prng.range(-14, 14), y + prng.range(20, 110));
      ctx.stroke();
    }

    for (const lane of [0.14, 0.38, 0.62, 0.86]) {
      const x = lane * size;
      ctx.fillStyle = '#a9a9a4';
      ctx.fillRect(x - 9, 0, 18, size);
      ctx.fillStyle = '#1d1d20';
      ctx.fillRect(x - 4, 0, 8, size);
    }

    // Joint where the next piece clicks in
    ctx.fillStyle = '#232327';
    ctx.fillRect(0, 0, size, 5);
    ctx.fillStyle = '#6a6b70';
    ctx.fillRect(0, 5, size, 3);
  });
}

/** Test card on the television. */
export function createTestCardTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 192;
  return createTexture(width, height, (ctx) => {
    ctx.fillStyle = '#6f7277';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#e8e8e4';
    ctx.lineWidth = 2;
    for (let x = 0; x <= width; x += 16) {
      ctx.strokeRect(x, -2, 0, height + 4);
    }
    for (let y = 0; y <= height; y += 16) {
      ctx.strokeRect(-2, y, width + 4, 0);
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 84, 0, Math.PI * 2);
    ctx.clip();
    const bars = ['#e9e6df', '#d8c53a', '#4fb9bd', '#4da650', '#b04a9c'];
    bars.push('#c23b32', '#3a4fa3');
    const barWidth = 168 / bars.length;
    bars.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(width / 2 - 84 + i * barWidth, 12, barWidth + 1, 100);
    });
    for (let i = 0; i < 6; i += 1) {
      const gray = i * 51;
      ctx.fillStyle = `rgb(${gray} ${gray} ${gray})`;
      ctx.fillRect(width / 2 - 84 + i * 28, 112, 29, 36);
    }
    ctx.fillStyle = '#202226';
    ctx.fillRect(0, 148, width, 44);
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 84, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/**
 * Printed sheet of the tin car. It covers 2.6 x 2.6 car units with the bonnet to
 * the right: the side view on top (0.975 units high, starting at y = 0.24), the
 * view from above below it (1.3 units) and a white strip at the bottom for parts
 * that only have a paint colour. The number 8 reads the same on both sides.
 */
export function createTinCarTexture(paint: THREE.Color): THREE.CanvasTexture {
  const size = 512;
  const unit = size / 2.6;
  const sideBottom = 192;
  const roofMiddle = sideBottom + 0.65 * unit;
  const printBottom = sideBottom + 1.3 * unit;
  const cream = '#eadbb4';
  const glass = '#4f6b78';
  const prng = createPrng(11);

  const texture = createTexture(size, size, (ctx) => {
    const drawNumber = (x: number, y: number, radius: number, turn: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      ctx.fillStyle = '#f6eed6';
      ctx.strokeStyle = '#2b2622';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2b2622';
      ctx.font = `900 ${radius * 1.6}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('8', 0, radius * 0.08);
      ctx.restore();
    };

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = paint.getStyle();
    ctx.fillRect(0, 0, size, printBottom);

    // Side view in car units: x forwards, y upwards
    ctx.save();
    ctx.setTransform(unit, 0, 0, -unit, size / 2, sideBottom + 0.24 * unit);
    ctx.fillStyle = cream;
    ctx.fillRect(-1, 0.8, 1.6, 0.415);
    ctx.beginPath();
    ctx.moveTo(-1.3, 0.64);
    ctx.lineTo(0.2, 0.64);
    ctx.quadraticCurveTo(0.9, 0.62, 1.2, 0.52);
    ctx.quadraticCurveTo(0.7, 0.48, 0.2, 0.42);
    ctx.lineTo(-1.3, 0.38);
    ctx.fill();
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(0.26, 0.86);
    ctx.lineTo(0.07, 1.06);
    ctx.lineTo(-0.2, 1.08);
    ctx.lineTo(-0.2, 0.86);
    ctx.moveTo(-0.28, 0.86);
    ctx.lineTo(-0.28, 1.08);
    ctx.lineTo(-0.5, 1.04);
    ctx.lineTo(-0.7, 0.86);
    ctx.fill();
    // The driver is printed on the window as well
    ctx.fillStyle = '#e0ad84';
    ctx.beginPath();
    ctx.arc(-0.02, 0.94, 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2c25';
    ctx.beginPath();
    ctx.arc(-0.02, 0.96, 0.065, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#d8d4c8';
    ctx.fillRect(-1.3, 0.785, 2.6, 0.025);
    ctx.fillRect(-0.2, 0.7, 0.12, 0.025);
    ctx.strokeStyle = 'rgb(50 18 12 / 0.8)';
    ctx.lineWidth = 0.014;
    ctx.strokeRect(-0.24, 0.29, 0.56, 0.5);
    ctx.restore();
    drawNumber(size / 2 + 8, sideBottom - 0.3 * unit, 0.19 * unit, 0);

    // View from above in car units: x forwards, y to the right
    ctx.save();
    ctx.setTransform(unit, 0, 0, unit, size / 2, roofMiddle);
    ctx.fillStyle = cream;
    ctx.fillRect(-1.3, -0.17, 2.6, 0.34);
    ctx.fillRect(-0.92, -0.65, 1.33, 1.3);
    ctx.fillStyle = glass;
    ctx.fillRect(0.11, -0.5, 0.25, 0.47);
    ctx.fillRect(0.11, 0.03, 0.25, 0.47);
    for (const y of [-0.25, 0.25]) {
      ctx.beginPath();
      ctx.ellipse(-0.74, y, 0.1, 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgb(50 18 12 / 0.8)';
    ctx.lineWidth = 0.014;
    ctx.strokeRect(0.46, -0.46, 0.62, 0.92);
    ctx.strokeRect(-1.16, -0.46, 0.2, 0.92);
    ctx.restore();
    drawNumber(size / 2 - 0.22 * unit, roofMiddle, 0.26 * unit, Math.PI / 2);

    // Paint chipped down to bare metal and rust
    for (let i = 0; i < 90; i += 1) {
      ctx.fillStyle = prng.next() < 0.6 ? '#a9a69c' : '#6d3a22';
      ctx.beginPath();
      ctx.ellipse(
        prng.range(0, size),
        prng.range(0, printBottom - 6),
        prng.range(1, 6),
        prng.range(0.8, 2.6),
        prng.range(0, Math.PI),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  });
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

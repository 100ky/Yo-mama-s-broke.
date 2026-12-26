import * as THREE from 'three';
import type { ItemKind, WorldSnapshot } from '../sim/types';
import type { CarVisualRig } from './CarVisualRig';

const BADGE_WIDTH = 256;
const BADGE_HEIGHT = 116;
const BADGE_ASPECT = BADGE_HEIGHT / BADGE_WIDTH;
const HUMAN_WORLD_WIDTH = 2.65;
const BOT_WORLD_WIDTH = 2.15;
const ABOVE_CAR = 0.9;
const FADE_NEAR_START = 3.5;
const FADE_NEAR_END = 5.0;
const FADE_FAR_START = 50;
const FADE_FAR_END = 78;

const ITEM_LABELS: Readonly<Record<ItemKind, string>> = {
  marble: 'Skleněnka',
  'homing-marble': 'Magnetka',
  lego: 'Kostka',
  'spring-boost': 'Pružina',
  'magnet-wrench': 'Šroubovák',
};

interface BadgeSlot {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D | null;
  readonly texture: THREE.CanvasTexture;
  readonly material: THREE.SpriteMaterial;
  readonly sprite: THREE.Sprite;
  readonly baseWidth: number;
  readonly baseHeight: number;
  readonly borderColor: string;
  lastHp: number;
  lastMaxHp: number;
  lastItem: ItemKind | null;
  itemPop: number;
  baseVisible: boolean;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawHeartIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.42);
  ctx.bezierCurveTo(
    -size * 0.58,
    size * 0.05,
    -size * 0.58,
    -size * 0.42,
    0,
    -size * 0.14,
  );
  ctx.bezierCurveTo(
    size * 0.58,
    -size * 0.42,
    size * 0.58,
    size * 0.05,
    0,
    size * 0.42,
  );
  ctx.fill();
  ctx.restore();
}

function drawItemIcon(
  ctx: CanvasRenderingContext2D,
  item: ItemKind,
  cx: number,
  cy: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (item === 'marble') {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-5, -5, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'homing-marble') {
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(16, 0);
    ctx.moveTo(0, -16);
    ctx.lineTo(0, 16);
    ctx.stroke();
  } else if (item === 'lego') {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-10, -13, 7, 6);
    ctx.fillRect(3, -13, 7, 6);
    ctx.fillStyle = '#ef4444';
    roundedRectPath(ctx, -15, -8, 30, 20, 4);
    ctx.fill();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (item === 'spring-boost') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(4, -16);
    ctx.lineTo(-10, 2);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, 16);
    ctx.lineTo(11, -3);
    ctx.lineTo(1, -3);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.rotate(-0.6);
    ctx.fillStyle = '#5eead4';
    roundedRectPath(ctx, -4, -5, 8, 22, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -9, 10, 0.55, Math.PI * 2 - 0.55);
    ctx.lineTo(0, -5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function redrawBadge(
  slot: BadgeSlot,
  hp: number,
  maxHp: number,
  heldItem: ItemKind | null,
): void {
  const { ctx } = slot;
  if (!ctx) return;

  ctx.clearRect(0, 0, BADGE_WIDTH, BADGE_HEIGHT);

  // Top pill: item rolled from a mystery box
  if (heldItem !== null) {
    roundedRectPath(ctx, 16, 4, 224, 54, 16);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();

    drawItemIcon(ctx, heldItem, 52, 31);

    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(ITEM_LABELS[heldItem], 78, 32);
  }

  // Bottom pill: HP bar and numeric value
  roundedRectPath(ctx, 20, 66, 216, 44, 14);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = slot.borderColor;
  ctx.stroke();

  drawHeartIcon(ctx, 48, 88, 24);

  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  const barX = 72;
  const barY = 79;
  const barW = 110;
  const barH = 18;
  roundedRectPath(ctx, barX, barY, barW, barH, 9);
  ctx.fillStyle = '#334155';
  ctx.fill();

  if (ratio > 0) {
    roundedRectPath(ctx, barX, barY, Math.max(10, barW * ratio), barH, 9);
    ctx.fillStyle =
      ratio > 0.6 ? '#34d399' : ratio > 0.3 ? '#fbbf24' : '#f43f5e';
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.max(0, Math.round(hp))), 222, 89);

  slot.texture.needsUpdate = true;
  slot.lastHp = hp;
  slot.lastMaxHp = maxHp;
  slot.lastItem = heldItem;
}

/** 3D overhead sprites showing each car's HP and rolled mystery-box item. */
export class OverheadBadges {
  readonly root = new THREE.Group();
  private readonly slots: BadgeSlot[] = [];

  constructor(carCount: number, playerIndices: readonly number[]) {
    this.root.name = 'overhead_badges';
    const isSplit = playerIndices.length >= 2;

    for (let i = 0; i < carCount; i += 1) {
      const playerSlot = playerIndices.indexOf(i);
      const isHuman = playerSlot >= 0;
      const baseWidth = isHuman ? HUMAN_WORLD_WIDTH : BOT_WORLD_WIDTH;
      const baseHeight = baseWidth * BADGE_ASPECT;
      const borderColor = isSplit
        ? playerSlot === 0
          ? '#ef4444'
          : playerSlot === 1
            ? '#3b82f6'
            : 'rgba(255, 255, 255, 0.3)'
        : 'rgba(255, 255, 255, 0.3)';

      const canvas = document.createElement('canvas');
      canvas.width = BADGE_WIDTH;
      canvas.height = BADGE_HEIGHT;
      const ctx = canvas.getContext('2d');
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;

      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: true,
      });

      const sprite = new THREE.Sprite(material);
      sprite.name = `overhead_badge_${i}`;
      sprite.center.set(0.5, 0);
      sprite.scale.set(baseWidth, baseHeight, 1);
      sprite.renderOrder = 5;
      sprite.visible = false;
      this.root.add(sprite);

      this.slots.push({
        canvas,
        ctx,
        texture,
        material,
        sprite,
        baseWidth,
        baseHeight,
        borderColor,
        lastHp: -1,
        lastMaxHp: -1,
        lastItem: null,
        itemPop: 0,
        baseVisible: false,
      });
    }
  }

  sync(
    snapshot: WorldSnapshot,
    rigs: readonly CarVisualRig[],
    dt: number,
  ): void {
    const show = snapshot.race.countdownTicks === 0;
    this.root.visible = show;
    if (!show) return;

    const count = Math.min(
      this.slots.length,
      snapshot.cars.length,
      rigs.length,
    );
    for (let i = 0; i < count; i += 1) {
      const slot = this.slots[i];
      const car = snapshot.cars[i];
      const rig = rigs[i];
      const visible = !car.isHeld;
      slot.baseVisible = visible;
      slot.sprite.visible = visible;
      if (!visible) continue;

      slot.sprite.position
        .copy(rig.root.position)
        .addScaledVector(rig.up, rig.gripHeight + ABOVE_CAR);

      if (car.heldItem !== slot.lastItem && car.heldItem !== null) {
        slot.itemPop = 1;
      }
      if (
        car.hp !== slot.lastHp ||
        car.maxHp !== slot.lastMaxHp ||
        car.heldItem !== slot.lastItem
      ) {
        redrawBadge(slot, car.hp, car.maxHp, car.heldItem);
      }

      if (slot.itemPop > 0) {
        slot.itemPop = Math.max(0, slot.itemPop - dt * 2.4);
      }
      const kick = 1 + Math.sin(slot.itemPop * Math.PI) * 0.32;
      slot.sprite.scale.set(slot.baseWidth * kick, slot.baseHeight * kick, 1);
    }
  }

  adaptToCamera(camera: THREE.Vector3): void {
    if (!this.root.visible) return;
    for (const slot of this.slots) {
      if (!slot.baseVisible) {
        slot.sprite.visible = false;
        continue;
      }
      const dist = camera.distanceTo(slot.sprite.position);
      const nearFade = THREE.MathUtils.smoothstep(
        dist,
        FADE_NEAR_START,
        FADE_NEAR_END,
      );
      const farFade =
        1 - THREE.MathUtils.smoothstep(dist, FADE_FAR_START, FADE_FAR_END);
      const opacity = nearFade * farFade;
      slot.material.opacity = opacity;
      slot.sprite.visible = opacity > 0.02;
    }
  }

  reset(): void {
    for (const slot of this.slots) {
      slot.lastHp = -1;
      slot.lastMaxHp = -1;
      slot.lastItem = null;
      slot.itemPop = 0;
      slot.baseVisible = false;
      slot.sprite.visible = false;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const slot of this.slots) {
      slot.texture.dispose();
      slot.material.dispose();
    }
  }
}

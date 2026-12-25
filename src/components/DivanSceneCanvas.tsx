import React, { useEffect, useRef } from 'react';
import { GameState } from '../types/game';
import { getRankDef, SCENE_ASSETS } from '../data/worldData';

interface DivanSceneCanvasProps {
  state: GameState;
  speakerName: string;
  speakerRole: string;
  guestTag?: string;
  fullscreen?: boolean;
  expanded?: boolean;
  hasActiveGuest?: boolean;
}

interface SeatedFigureOpts {
  x: number;
  y: number;
  s: number; // scale factor relative to image scale
  facing: 1 | -1; // 1 = facing right (toward center/throne), -1 = facing left
  robeMain: string;
  robeDark: string;
  trimColor: string;
  innerColor: string;
  skinColor: string;
  headgear: 'bork' | 'turban' | 'hatun' | 'archer' | 'kadi' | 'bey_crown';
  beard: 'none' | 'short' | 'mustache' | 'long_white';
  prop: 'none' | 'scroll' | 'staff' | 'bow' | 'sword_lap' | 'cup';
  isSpeaking?: boolean;
  fireDir: 1 | -1; // direction toward hearth for warm rim lighting
  firePulse: number;
  t: number;
  phase: number;
}

interface StandingGuardOpts {
  x: number;
  y: number;
  s: number;
  facing: 1 | -1;
  fireDir: 1 | -1;
  firePulse: number;
  t: number;
  phase: number;
}

/**
 * Draw a painterly, fire-lit seated Anatolian council member (Bey, Aksakallı, Hatun, Envoy, or Alp)
 * anchored seamlessly onto the painted yurt cushions & throne.
 */
function drawSeatedCouncilMember(ctx: CanvasRenderingContext2D, o: SeatedFigureOpts) {
  const { x, y, s, facing, t, phase, firePulse, fireDir, isSpeaking } = o;
  const breath = Math.sin(t * 1.85 + phase) * 1.1 * s;
  const speakNod = isSpeaking ? Math.sin(t * 4.4 + phase) * 1.8 * s : Math.sin(t * 0.9 + phase) * 0.55 * s;
  const gesture = isSpeaking ? Math.sin(t * 3.8 + phase) * 3.6 * s : Math.sin(t * 1.1 + phase) * 0.7 * s;

  ctx.save();
  ctx.translate(x, y);

  // 1. Soft grounded contact shadow on cushion/carpet
  const shadowGrad = ctx.createRadialGradient(0, 6 * s, 4 * s, 0, 7 * s, 32 * s);
  shadowGrad.addColorStop(0, 'rgba(8, 4, 2, 0.72)');
  shadowGrad.addColorStop(0.65, 'rgba(8, 4, 2, 0.34)');
  shadowGrad.addColorStop(1, 'rgba(8, 4, 2, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, 7 * s, 31 * s, 10.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle warm golden focus aura behind actively speaking council guest
  if (isSpeaking) {
    const aura = ctx.createRadialGradient(0, -24 * s, 4 * s, 0, -24 * s, 36 * s);
    aura.addColorStop(0, `rgba(251, 191, 36, ${0.18 + Math.sin(t * 3.2) * 0.05})`);
    aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -24 * s, 36 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Cross-legged lower caftan drape resting over the kilim cushion
  const lapGrad = ctx.createLinearGradient(-22 * s * fireDir, -6 * s, 22 * s * fireDir, 10 * s);
  lapGrad.addColorStop(0, o.robeDark);
  lapGrad.addColorStop(0.55, o.robeMain);
  lapGrad.addColorStop(1, o.robeMain);
  ctx.fillStyle = lapGrad;
  ctx.beginPath();
  ctx.moveTo(-25 * s, 6 * s);
  ctx.quadraticCurveTo(-22 * s, -8 * s, -10 * s, -12 * s);
  ctx.lineTo(10 * s, -12 * s);
  ctx.quadraticCurveTo(23 * s, -8 * s, 26 * s, 6 * s);
  ctx.quadraticCurveTo(0, 12 * s, -25 * s, 6 * s);
  ctx.closePath();
  ctx.fill();

  // Subtle dark fold crease across crossed knees
  ctx.strokeStyle = 'rgba(10, 5, 3, 0.42)';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(-16 * s, 3 * s);
  ctx.quadraticCurveTo(0, -1 * s, 16 * s, 4 * s);
  ctx.stroke();

  // Optional bow resting beside archer companion
  if (o.prop === 'bow') {
    ctx.save();
    ctx.translate(-facing * 20 * s, -8 * s);
    ctx.rotate(-facing * 0.25);
    ctx.strokeStyle = '#7c4a21';
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.arc(0, 0, 19 * s, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(229, 213, 185, 0.55)';
    ctx.lineWidth = 0.9 * s;
    ctx.beginPath();
    ctx.moveTo(4 * s, -18 * s);
    ctx.lineTo(4 * s, 18 * s);
    ctx.stroke();
    ctx.restore();
  }

  // Optional wooden staff resting beside elder
  if (o.prop === 'staff') {
    ctx.strokeStyle = '#5c3a1e';
    ctx.lineWidth = 2.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-facing * 17 * s, 6 * s);
    ctx.lineTo(-facing * 21 * s, -48 * s);
    ctx.stroke();
    ctx.fillStyle = '#c8963e';
    ctx.beginPath();
    ctx.arc(-facing * 21 * s, -49 * s, 2.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Upper torso & layered Seljuk kaftan / mantle
  const torsoTopY = -36 * s + breath;
  const torsoGrad = ctx.createLinearGradient(-16 * s * fireDir, torsoTopY, 16 * s * fireDir, -6 * s);
  torsoGrad.addColorStop(0, o.robeDark);
  torsoGrad.addColorStop(0.55, o.robeMain);
  torsoGrad.addColorStop(1, o.robeMain);
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.moveTo(-17 * s, -5 * s);
  ctx.quadraticCurveTo(-18 * s, torsoTopY + 8 * s, -11 * s, torsoTopY);
  ctx.lineTo(11 * s, torsoTopY);
  ctx.quadraticCurveTo(18 * s, torsoTopY + 8 * s, 17 * s, -5 * s);
  ctx.closePath();
  ctx.fill();

  // Inner tunic V-panel & embroidered gold border
  ctx.fillStyle = o.innerColor;
  ctx.beginPath();
  ctx.moveTo(-5.5 * s, torsoTopY + 1 * s);
  ctx.lineTo(5.5 * s, torsoTopY + 1 * s);
  ctx.lineTo(3.5 * s, -6 * s);
  ctx.lineTo(-3.5 * s, -6 * s);
  ctx.closePath();
  ctx.fill();

  // Gold Seljuk lapel embroidery
  ctx.strokeStyle = o.trimColor;
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(-6.2 * s, torsoTopY + 1 * s);
  ctx.lineTo(-4.2 * s, -6 * s);
  ctx.moveTo(6.2 * s, torsoTopY + 1 * s);
  ctx.lineTo(4.2 * s, -6 * s);
  ctx.stroke();

  // Fur-trimmed noble shoulder mantle (for Beys / commanders / elders)
  if (o.headgear === 'bey_crown' || o.headgear === 'bork' || o.headgear === 'kadi') {
    const furGrad = ctx.createLinearGradient(-16 * s, torsoTopY - 2 * s, 16 * s, torsoTopY + 10 * s);
    furGrad.addColorStop(0, '#2a1a12');
    furGrad.addColorStop(0.5, '#4b3222');
    furGrad.addColorStop(1, '#26170f');
    ctx.fillStyle = furGrad;
    ctx.beginPath();
    ctx.moveTo(-15.5 * s, torsoTopY + 6 * s);
    ctx.quadraticCurveTo(-11 * s, torsoTopY - 2.5 * s, -4.5 * s, torsoTopY + 1 * s);
    ctx.lineTo(-4 * s, torsoTopY + 9 * s);
    ctx.quadraticCurveTo(-10 * s, torsoTopY + 11 * s, -15.5 * s, torsoTopY + 6 * s);
    ctx.moveTo(15.5 * s, torsoTopY + 6 * s);
    ctx.quadraticCurveTo(11 * s, torsoTopY - 2.5 * s, 4.5 * s, torsoTopY + 1 * s);
    ctx.lineTo(4 * s, torsoTopY + 9 * s);
    ctx.quadraticCurveTo(10 * s, torsoTopY + 11 * s, 15.5 * s, torsoTopY + 6 * s);
    ctx.fill();
  }

  // Woven waist sash / belt
  ctx.fillStyle = o.trimColor;
  ctx.fillRect(-13 * s, -12 * s + breath * 0.4, 26 * s, 4.2 * s);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(-13 * s, -9.2 * s + breath * 0.4, 26 * s, 1.4 * s);

  // Curved sword hilt across lap (for the seated Bey on the throne)
  if (o.prop === 'sword_lap') {
    ctx.save();
    ctx.strokeStyle = '#3b2416';
    ctx.lineWidth = 3.2 * s;
    ctx.beginPath();
    ctx.moveTo(-18 * s, 2 * s);
    ctx.quadraticCurveTo(0, -1.5 * s, 19 * s, 0.5 * s);
    ctx.stroke();
    // Brass crossguard & pommel
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 2.1 * s;
    ctx.beginPath();
    ctx.moveTo(11 * s, -4 * s);
    ctx.lineTo(13 * s, 4 * s);
    ctx.stroke();
    ctx.fillStyle = '#e5b85c';
    ctx.beginPath();
    ctx.arc(19.5 * s, 0.5 * s, 2.3 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Arms & gesturing hand / ferman scroll
  const armY = torsoTopY + 11 * s;
  ctx.strokeStyle = o.robeMain;
  ctx.lineWidth = 5.4 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Back arm resting on knee
  ctx.beginPath();
  ctx.moveTo(-facing * 12 * s, armY);
  ctx.quadraticCurveTo(-facing * 15 * s, armY + 10 * s, -facing * 9 * s, -4 * s);
  ctx.stroke();

  // Front arm (holding scroll or gesturing toward council)
  const handX = facing * (13 * s + (o.prop === 'scroll' ? 3 * s : 0));
  const handY = armY + 10 * s - gesture * 0.6;
  ctx.beginPath();
  ctx.moveTo(facing * 12 * s, armY);
  ctx.quadraticCurveTo(facing * 16 * s, armY + 8 * s, handX, handY);
  ctx.stroke();

  // Hand
  ctx.fillStyle = o.skinColor;
  ctx.beginPath();
  ctx.arc(handX, handY, 2.8 * s, 0, Math.PI * 2);
  ctx.fill();

  // Unrolled wax-sealed ferman parchment scroll
  if (o.prop === 'scroll') {
    ctx.save();
    ctx.translate(handX + facing * 3 * s, handY - 1 * s);
    ctx.rotate(facing * -0.18);
    ctx.fillStyle = '#ead6b3';
    ctx.strokeStyle = '#9c7847';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.roundRect(-6.5 * s, -5 * s, 13 * s, 11 * s, 1.5 * s);
    ctx.fill();
    ctx.stroke();
    // Script lines
    ctx.strokeStyle = 'rgba(72, 46, 24, 0.55)';
    ctx.lineWidth = 0.8 * s;
    ctx.beginPath();
    ctx.moveTo(-4 * s, -2 * s);
    ctx.lineTo(4 * s, -2 * s);
    ctx.moveTo(-4 * s, 0.8 * s);
    ctx.lineTo(3 * s, 0.8 * s);
    ctx.stroke();
    // Crimson wax seal
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.arc(2.5 * s, 3.3 * s, 1.8 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Neck & Head with directional hearth lighting
  const headX = facing * 0.8 * s;
  const headY = torsoTopY - 8.5 * s + speakNod * 0.5;

  // Neck
  ctx.fillStyle = '#8b5e42';
  ctx.fillRect(headX - 3.4 * s, torsoTopY - 3.5 * s, 6.8 * s, 5.5 * s);

  // Flowing headscarf veil behind neck for Hatun
  if (o.headgear === 'hatun') {
    ctx.fillStyle = '#e7dcc8';
    ctx.beginPath();
    ctx.moveTo(headX - 9 * s, headY - 3 * s);
    ctx.quadraticCurveTo(headX - 13 * s, torsoTopY + 12 * s, headX - 6 * s, torsoTopY + 16 * s);
    ctx.lineTo(headX + 7 * s, torsoTopY + 14 * s);
    ctx.quadraticCurveTo(headX + 12 * s, torsoTopY + 6 * s, headX + 8.5 * s, headY - 3 * s);
    ctx.closePath();
    ctx.fill();
  }

  // Face oval with warm directional shading
  const faceGrad = ctx.createRadialGradient(
    headX + fireDir * 3.2 * s,
    headY + 1 * s,
    1.5 * s,
    headX,
    headY,
    9.5 * s
  );
  faceGrad.addColorStop(0, o.skinColor);
  faceGrad.addColorStop(0.75, '#9d6b4b');
  faceGrad.addColorStop(1, '#6c452d');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(headX, headY, 7.6 * s, 8.8 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle brow & eyes (painterly, understated — never cartoony)
  ctx.fillStyle = 'rgba(32, 18, 12, 0.78)';
  ctx.beginPath();
  ctx.ellipse(headX + facing * 2.8 * s, headY - 0.8 * s, 1.2 * s, 0.9 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(headX - facing * 1.4 * s, headY - 0.8 * s, 1.1 * s, 0.9 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Facial hair (authentic Anatolian styles)
  if (o.beard === 'long_white') {
    const bGrad = ctx.createLinearGradient(headX, headY + 2 * s, headX, headY + 17 * s);
    bGrad.addColorStop(0, '#e5e0d5');
    bGrad.addColorStop(1, '#a8a29e');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.moveTo(headX - 6.5 * s, headY + 2 * s);
    ctx.quadraticCurveTo(headX, headY + 18 * s, headX + 6.5 * s, headY + 2 * s);
    ctx.closePath();
    ctx.fill();
  } else if (o.beard === 'short') {
    ctx.fillStyle = '#2d1c14';
    ctx.beginPath();
    ctx.moveTo(headX - 6.8 * s, headY + 2.5 * s);
    ctx.quadraticCurveTo(headX, headY + 11.5 * s, headX + 6.8 * s, headY + 2.5 * s);
    ctx.closePath();
    ctx.fill();
  } else if (o.beard === 'mustache') {
    ctx.strokeStyle = '#261710';
    ctx.lineWidth = 2.0 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(headX + facing * 1 * s, headY + 3.2 * s);
    ctx.quadraticCurveTo(headX + facing * 4.5 * s, headY + 3.5 * s, headX + facing * 6 * s, headY + 5 * s);
    ctx.moveTo(headX + facing * 1 * s, headY + 3.2 * s);
    ctx.quadraticCurveTo(headX - facing * 2.5 * s, headY + 3.5 * s, headX - facing * 4 * s, headY + 4.8 * s);
    ctx.stroke();
  }

  // 6. Authentic 13th-century Anatolian Headgear
  if (o.headgear === 'turban') {
    // Layered cream-and-gold Aksakallı sarık
    const tGrad = ctx.createRadialGradient(headX + fireDir * 3 * s, headY - 8 * s, 2 * s, headX, headY - 7 * s, 13 * s);
    tGrad.addColorStop(0, '#efe4cc');
    tGrad.addColorStop(0.7, '#c4b18e');
    tGrad.addColorStop(1, '#7c6b50');
    ctx.fillStyle = tGrad;
    ctx.beginPath();
    ctx.ellipse(headX, headY - 7.5 * s, 10.8 * s, 7.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 92, 54, 0.45)';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.arc(headX, headY - 7.5 * s, 8.2 * s, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (o.headgear === 'hatun') {
    // Seljuk noblewoman embroidered headpiece with gold forehead band
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(headX - 8 * s, headY - 4 * s);
    ctx.lineTo(headX - 6 * s, headY - 14.5 * s);
    ctx.lineTo(headX + 6 * s, headY - 14.5 * s);
    ctx.lineTo(headX + 8 * s, headY - 4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e5b85c';
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.moveTo(headX - 8 * s, headY - 4.5 * s);
    ctx.lineTo(headX + 8 * s, headY - 4.5 * s);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(headX, headY - 5 * s, 2 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (o.headgear === 'archer') {
    // Dark braided hair + embossed leather archer brow-band
    ctx.fillStyle = '#241812';
    ctx.beginPath();
    ctx.arc(headX, headY - 3 * s, 8.6 * s, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.strokeStyle = '#c8963e';
    ctx.lineWidth = 2.0 * s;
    ctx.beginPath();
    ctx.moveTo(headX - 7.8 * s, headY - 4.5 * s);
    ctx.lineTo(headX + 7.8 * s, headY - 4.5 * s);
    ctx.stroke();
  } else if (o.headgear === 'bey_crown') {
    // Gilded Anatolian Bey börk / ceremonial crest cap
    ctx.fillStyle = '#7c1d18';
    ctx.beginPath();
    ctx.moveTo(headX - 7.8 * s, headY - 5 * s);
    ctx.quadraticCurveTo(headX, headY - 19 * s, headX + 7.8 * s, headY - 5 * s);
    ctx.closePath();
    ctx.fill();
    // Plush dark fur rim
    ctx.fillStyle = '#362216';
    ctx.beginPath();
    ctx.roundRect(headX - 9.4 * s, headY - 8.5 * s, 18.8 * s, 5.2 * s, 2.6 * s);
    ctx.fill();
    // Golden front crest brooch + feather plume
    ctx.fillStyle = '#f5c249';
    ctx.beginPath();
    ctx.arc(headX, headY - 7.5 * s, 2.3 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8e6be';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(headX, headY - 9.5 * s);
    ctx.quadraticCurveTo(headX + 3 * s, headY - 19 * s, headX + 5.5 * s, headY - 22 * s);
    ctx.stroke();
  } else {
    // Classic Anatolian Turkmen fur-rimmed börk (bork / kadi)
    ctx.fillStyle = o.headgear === 'kadi' ? '#2c3d4f' : '#5c261c';
    ctx.beginPath();
    ctx.moveTo(headX - 7.5 * s, headY - 5 * s);
    ctx.quadraticCurveTo(headX, headY - 17 * s, headX + 7.5 * s, headY - 5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3c2619';
    ctx.beginPath();
    ctx.roundRect(headX - 9 * s, headY - 8 * s, 18 * s, 4.6 * s, 2.2 * s);
    ctx.fill();
  }

  // 7. Live flickering hearth rim-light tying the person naturally into the oil painting
  const rimGrad = ctx.createRadialGradient(
    fireDir * 14 * s,
    -14 * s,
    2 * s,
    fireDir * 6 * s,
    -14 * s,
    28 * s
  );
  rimGrad.addColorStop(0, `rgba(255, 175, 72, ${0.22 * firePulse})`);
  rimGrad.addColorStop(0.55, `rgba(245, 130, 35, ${0.09 * firePulse})`);
  rimGrad.addColorStop(1, 'rgba(245, 120, 25, 0)');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.ellipse(0, -14 * s, 26 * s, 30 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw a standing armored Turkish Alp guard flanking the Bey's throne & Seljuk banners.
 */
function drawStandingAlpGuard(ctx: CanvasRenderingContext2D, o: StandingGuardOpts) {
  const { x, y, s, facing, fireDir, firePulse, t, phase } = o;
  const breath = Math.sin(t * 1.5 + phase) * 0.8 * s;
  const spearSway = Math.sin(t * 1.1 + phase) * 0.9 * s;

  ctx.save();
  ctx.translate(x, y);

  // Ground shadow
  const sh = ctx.createRadialGradient(0, 2 * s, 2 * s, 0, 2 * s, 18 * s);
  sh.addColorStop(0, 'rgba(8, 4, 2, 0.7)');
  sh.addColorStop(1, 'rgba(8, 4, 2, 0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(0, 2 * s, 17 * s, 5.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tall wooden spear & crimson pennant held vertically
  const spearX = facing * 13 * s;
  ctx.strokeStyle = '#5c3c20';
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.moveTo(spearX, 2 * s);
  ctx.lineTo(spearX + spearSway, -88 * s);
  ctx.stroke();

  // Steel spearhead
  ctx.fillStyle = '#c4c2bc';
  ctx.beginPath();
  ctx.moveTo(spearX + spearSway, -99 * s);
  ctx.lineTo(spearX + spearSway - 3 * s, -86 * s);
  ctx.lineTo(spearX + spearSway + 3 * s, -86 * s);
  ctx.closePath();
  ctx.fill();

  // Fluttering crimson pennant below spearhead
  const wave = Math.sin(t * 2.6 + phase) * 2.4 * s;
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.moveTo(spearX + spearSway, -84 * s);
  ctx.lineTo(spearX + spearSway - facing * 13 * s, -80 * s + wave);
  ctx.lineTo(spearX + spearSway - facing * 8 * s, -75 * s + wave * 0.7);
  ctx.lineTo(spearX + spearSway, -73 * s);
  ctx.closePath();
  ctx.fill();

  // Boots & dark shalwar
  ctx.fillStyle = '#241812';
  ctx.fillRect(-7.5 * s, -22 * s, 5.5 * s, 23 * s);
  ctx.fillRect(2 * s, -22 * s, 5.5 * s, 23 * s);

  // Armored lamellar coat & crimson cloak
  const bodyGrad = ctx.createLinearGradient(-12 * s * fireDir, -56 * s, 12 * s * fireDir, -18 * s);
  bodyGrad.addColorStop(0, '#2a2420');
  bodyGrad.addColorStop(0.55, '#4b433b');
  bodyGrad.addColorStop(1, '#6b5e50');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-12.5 * s, -16 * s);
  ctx.lineTo(-10.5 * s, -55 * s + breath);
  ctx.lineTo(10.5 * s, -55 * s + breath);
  ctx.lineTo(12.5 * s, -16 * s);
  ctx.closePath();
  ctx.fill();

  // Crimson chest trim & leather belt
  ctx.fillStyle = '#7c1f1a';
  ctx.fillRect(-10.5 * s, -34 * s + breath * 0.4, 21 * s, 3.8 * s);
  ctx.strokeStyle = '#c8963e';
  ctx.lineWidth = 1.2 * s;
  ctx.strokeRect(-7.5 * s, -50 * s + breath, 15 * s, 15 * s);

  // Round brass-bossed Alp shield slung at outer hip
  ctx.fillStyle = '#5c4427';
  ctx.strokeStyle = '#b48a46';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.ellipse(-facing * 11 * s, -28 * s, 5.8 * s, 10.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d4a94e';
  ctx.beginPath();
  ctx.arc(-facing * 11 * s, -28 * s, 2.2 * s, 0, Math.PI * 2);
  ctx.fill();

  // Spear-holding hand
  ctx.fillStyle = '#a87855';
  ctx.beginPath();
  ctx.arc(spearX * 0.9, -42 * s + breath, 2.4 * s, 0, Math.PI * 2);
  ctx.fill();

  // Head & conical iron Seljuk tolga helmet with mail aventail
  const headY = -62 * s + breath;
  // Mail aventail around neck
  ctx.fillStyle = '#524f4a';
  ctx.beginPath();
  ctx.ellipse(0, headY + 3 * s, 7.6 * s, 6.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Face
  ctx.fillStyle = '#a67653';
  ctx.beginPath();
  ctx.ellipse(facing * 0.8 * s, headY, 5.5 * s, 6.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Conical steel tolga
  const helmGrad = ctx.createLinearGradient(-7 * s, headY - 12 * s, 7 * s, headY - 2 * s);
  helmGrad.addColorStop(0, '#44413c');
  helmGrad.addColorStop(0.55, '#928d84');
  helmGrad.addColorStop(1, '#4f4a43');
  ctx.fillStyle = helmGrad;
  ctx.beginPath();
  ctx.moveTo(-7.2 * s, headY - 2.5 * s);
  ctx.quadraticCurveTo(0, headY - 16 * s, 7.2 * s, headY - 2.5 * s);
  ctx.closePath();
  ctx.fill();
  // Helmet spike
  ctx.strokeStyle = '#c8963e';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(0, headY - 13 * s);
  ctx.lineTo(0, headY - 18.5 * s);
  ctx.stroke();

  // Subtle hearth & lantern warm rim light
  const glow = ctx.createRadialGradient(fireDir * 8 * s, -40 * s, 2 * s, 0, -40 * s, 24 * s);
  glow.addColorStop(0, `rgba(255, 180, 82, ${0.18 * firePulse})`);
  glow.addColorStop(1, 'rgba(255, 160, 50, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, -40 * s, 18 * s, 32 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Realistic, Living Bey Otağı Interior Canvas
 * Frames the heart of the grand Anatolian Bey Otağı (throne, banners, cushions, hearth & skylight)
 * and populates the chamber with the seated Bey, Aksakallı elders, companions, visiting envoy,
 * standing Alp guards, flickering firelight, embers, and sunlit dust motes.
 */
export const DivanSceneCanvas: React.FC<DivanSceneCanvasProps> = ({
  state,
  speakerName,
  speakerRole,
  guestTag,
  fullscreen = false,
  expanded = false,
  hasActiveGuest = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = SCENE_ASSETS.otagInterior;
    img.onload = () => {
      imgRef.current = img;
    };
    return () => {
      img.onload = null;
    };
  }, []);

  const companionsKey = (state.companions || []).join(',');
  const rankTier = getRankDef(state.rank).tier;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const p = canvas.parentElement;
      if (!p) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(p.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(p.clientHeight * dpr));
      canvas.style.width = `${p.clientWidth}px`;
      canvas.style.height = `${p.clientHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const hasGokce = state.companions?.includes('gokce');
    const hasYunus = state.companions?.includes('yunus');
    const hasLokman = state.companions?.includes('lokman');
    const showGuestHighlight = hasActiveGuest || !!state.pendingDivan;
    const isHighRank = rankTier >= 3;

    let raf = 0;

    const render = (now: number) => {
      const t = now * 0.001;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) {
        raf = requestAnimationFrame(render);
        return;
      }

      // Compute smart focal framing for the 756x1344 Bey Otağı painting:
      // Always keeps the full council width (left cushions, blazing hearth, Bey throne, right cushions)
      // visible inside the stage, anchoring vertically around the living council room (ny ≈ 0.65)
      // instead of wasting the frame on the empty upper ceiling!
      const bg = imgRef.current;
      let dx = 0;
      let dy = 0;
      let dw = w;
      let dh = h;

      if (bg && bg.complete && bg.naturalWidth > 0) {
        const imgAspect = bg.naturalWidth / bg.naturalHeight; // ~0.5625
        const boxAspect = w / h;

        if (boxAspect > imgAspect) {
          // Stage is wider than the tall yurt image: fit full width, position vertically on the council room
          dw = w;
          dh = w / imgAspect;
          const focalImgY = expanded ? 0.56 : 0.655;
          const focalScreenY = expanded ? 0.54 : 0.57;
          const desiredDy = h * focalScreenY - dh * focalImgY;
          dy = Math.max(h - dh, Math.min(0, desiredDy));
          dx = 0;
        } else {
          dh = h;
          dw = h * imgAspect;
          dx = (w - dw) * 0.5;
          dy = 0;
        }
        ctx.drawImage(bg, dx, dy, dw, dh);
      } else {
        const fallback = ctx.createRadialGradient(w * 0.5, h * 0.3, 16, w * 0.5, h * 0.55, Math.max(w, h) * 0.75);
        fallback.addColorStop(0, '#5a2e18');
        fallback.addColorStop(0.55, '#2b150c');
        fallback.addColorStop(1, '#120805');
        ctx.fillStyle = fallback;
        ctx.fillRect(0, 0, w, h);
      }

      // Helper mapping normalized image coordinates (nx, ny) -> screen pixels
      const toX = (nx: number) => dx + nx * dw;
      const toY = (ny: number) => dy + ny * dh;
      // Uniform figure scale tied directly to painted yurt width so proportions always match throne & cushions
      const figScale = Math.max(0.55, dw / 390);

      // 2. Subtle skylight sunbeam pouring down from the tündük dome onto the council
      const beamAlpha = 0.08 + Math.sin(t * 0.7) * 0.022;
      const beam = ctx.createLinearGradient(toX(0.5), toY(0.18), toX(0.5), toY(0.8));
      beam.addColorStop(0, `rgba(255, 240, 200, ${beamAlpha * 1.4})`);
      beam.addColorStop(0.55, `rgba(255, 224, 165, ${beamAlpha * 0.6})`);
      beam.addColorStop(1, 'rgba(255, 210, 140, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(toX(0.32), toY(0.16));
      ctx.lineTo(toX(0.68), toY(0.16));
      ctx.lineTo(toX(0.84), toY(0.82));
      ctx.lineTo(toX(0.16), toY(0.82));
      ctx.closePath();
      ctx.fill();

      // 3. Flickering brass lantern halos (anchored exactly to painted left & right hanging lanterns)
      const lanternPulse = 0.86 + Math.sin(t * 5.2) * 0.11 + Math.sin(t * 8.9) * 0.04;
      const lanterns = [
        { nx: 0.282, ny: 0.448, r: dw * 0.145 },
        { nx: 0.955, ny: 0.442, r: dw * 0.135 },
      ];
      for (const ln of lanterns) {
        const lx = toX(ln.nx);
        const ly = toY(ln.ny);
        const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, ln.r * lanternPulse);
        lg.addColorStop(0, 'rgba(255, 214, 120, 0.36)');
        lg.addColorStop(0.5, 'rgba(245, 140, 32, 0.13)');
        lg.addColorStop(1, 'rgba(245, 130, 20, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly, ln.r * lanternPulse, 0, Math.PI * 2);
        ctx.fill();
      }

      const firePulse = 0.86 + Math.sin(t * 7.4) * 0.11 + Math.cos(t * 12.6) * 0.05;

      // 4. LIVING COUNCIL MEMBERS — Drawn back-to-front in exact yurt perspective!
      // 4A. Left & Right Standing Armored Alp Guards flanking the crimson banners & tuğs
      drawStandingAlpGuard(ctx, {
        x: toX(0.395),
        y: toY(0.658),
        s: figScale * 0.82,
        facing: 1,
        fireDir: 1,
        firePulse,
        t,
        phase: 0.4,
      });
      drawStandingAlpGuard(ctx, {
        x: toX(0.855),
        y: toY(0.662),
        s: figScale * 0.82,
        facing: -1,
        fireDir: -1,
        firePulse,
        t,
        phase: 2.3,
      });

      // 4B. Player Bey seated regally on the carved wooden Bey Throne!
      drawSeatedCouncilMember(ctx, {
        x: toX(0.618),
        y: toY(0.664),
        s: figScale * 0.92,
        facing: -1,
        robeMain: isHighRank ? '#7f1d1d' : '#6c241b',
        robeDark: '#3f0e0e',
        trimColor: '#d9a441',
        innerColor: '#291a14',
        skinColor: '#c4916a',
        headgear: isHighRank ? 'bey_crown' : 'bork',
        beard: 'short',
        prop: 'sword_lap',
        isSpeaking: false,
        fireDir: -1,
        firePulse,
        t,
        phase: 0.0,
      });

      // 4C. Optional Extra Veteran Bey on mid-left carpet when player's Beylik has grown (tier >= 3)
      if (isHighRank) {
        drawSeatedCouncilMember(ctx, {
          x: toX(0.315),
          y: toY(0.715),
          s: figScale * 0.86,
          facing: 1,
          robeMain: '#283848',
          robeDark: '#16202a',
          trimColor: '#c8963e',
          innerColor: '#3f281b',
          skinColor: '#ba8862',
          headgear: 'bork',
          beard: 'mustache',
          prop: 'none',
          isSpeaking: false,
          fireDir: 1,
          firePulse,
          t,
          phase: 1.4,
        });
      }

      // 4D. Back-Left Cushion — Aksakallı Bilge Elder offering wise counsel
      drawSeatedCouncilMember(ctx, {
        x: toX(0.205),
        y: toY(0.742),
        s: figScale * 0.96,
        facing: 1,
        robeMain: '#234c4f',
        robeDark: '#132b2d',
        trimColor: '#d4a652',
        innerColor: '#5c3c24',
        skinColor: '#c1906d',
        headgear: 'turban',
        beard: 'long_white',
        prop: 'staff',
        isSpeaking: showGuestHighlight && speakerName.toLowerCase().includes('aksakal'),
        fireDir: 1,
        firePulse,
        t,
        phase: 1.9,
      });

      // 4E. Back-Right Cushion — Visiting Envoy / Divan Speaker (or Oba Kâtibi when calm)
      drawSeatedCouncilMember(ctx, {
        x: toX(0.812),
        y: toY(0.758),
        s: figScale * 0.98,
        facing: -1,
        robeMain: showGuestHighlight ? '#74311e' : '#3a422b',
        robeDark: showGuestHighlight ? '#421a0f' : '#202617',
        trimColor: '#e2b352',
        innerColor: '#261b15',
        skinColor: '#c08f69',
        headgear: showGuestHighlight ? 'kadi' : 'bork',
        beard: 'short',
        prop: 'scroll',
        isSpeaking: showGuestHighlight,
        fireDir: -1,
        firePulse,
        t,
        phase: 3.1,
      });

      // 4F. Front-Left Cushion — Oba Hatunu (Selcan Hatun) in crimson-gold başlık & veil!
      drawSeatedCouncilMember(ctx, {
        x: toX(0.118),
        y: toY(0.822),
        s: figScale * 1.04,
        facing: 1,
        robeMain: '#832128',
        robeDark: '#4a1015',
        trimColor: '#e5b85c',
        innerColor: '#d6c29f',
        skinColor: '#cf9e7a',
        headgear: 'hatun',
        beard: 'none',
        prop: 'none',
        isSpeaking: showGuestHighlight && speakerName.toLowerCase().includes('hatun'),
        fireDir: 1,
        firePulse,
        t,
        phase: 4.2,
      });

      // 4G. Front-Right Cushion — Recruited Companion (Kemankeş Gökçe / Yunus / Lokman) or Veteran Alp Commander
      if (hasGokce) {
        drawSeatedCouncilMember(ctx, {
          x: toX(0.905),
          y: toY(0.842),
          s: figScale * 1.06,
          facing: -1,
          robeMain: '#284735',
          robeDark: '#16291e',
          trimColor: '#c8963e',
          innerColor: '#4c3222',
          skinColor: '#cc9b77',
          headgear: 'archer',
          beard: 'none',
          prop: 'bow',
          isSpeaking: showGuestHighlight && speakerName.toLowerCase().includes('gökçe'),
          fireDir: -1,
          firePulse,
          t,
          phase: 5.1,
        });
      } else {
        drawSeatedCouncilMember(ctx, {
          x: toX(0.905),
          y: toY(0.842),
          s: figScale * 1.06,
          facing: -1,
          robeMain: hasYunus || hasLokman ? '#3d4c3b' : '#312b42',
          robeDark: '#1a1624',
          trimColor: '#d4a652',
          innerColor: '#472f20',
          skinColor: '#bd8b65',
          headgear: hasYunus || hasLokman ? 'turban' : 'bork',
          beard: 'short',
          prop: 'none',
          isSpeaking:
            showGuestHighlight &&
            ((hasYunus && speakerName.toLowerCase().includes('yunus')) ||
              (hasLokman && speakerName.toLowerCase().includes('lokman'))),
          fireDir: -1,
          firePulse,
          t,
          phase: 5.1,
        });
      }

      // 5. Live Animated Sunken Hearth Firelight, Soft Flame Tongues & Rising Embers (in front of council!)
      const hearthX = toX(0.462);
      const hearthY = toY(0.794);
      const hearthRad = dw * 0.29 * firePulse;
      const fg = ctx.createRadialGradient(hearthX, hearthY, 3, hearthX, hearthY, hearthRad);
      fg.addColorStop(0, 'rgba(255, 204, 96, 0.42)');
      fg.addColorStop(0.42, 'rgba(234, 88, 12, 0.2)');
      fg.addColorStop(1, 'rgba(180, 40, 8, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(hearthX, hearthY, hearthRad, 0, Math.PI * 2);
      ctx.fill();

      // Subtle dancing flame tips inside stone pit
      for (let f = 0; f < 3; f++) {
        const fx = hearthX + (f - 1) * 9 * figScale + Math.sin(t * 9 + f * 2.1) * 2 * figScale;
        const fh = (13 + (f === 1 ? 5 : 0) + Math.sin(t * 11 + f * 3) * 3.5) * figScale;
        const flameGrad = ctx.createLinearGradient(fx, hearthY + 3 * figScale, fx, hearthY - fh);
        flameGrad.addColorStop(0, 'rgba(234, 88, 12, 0.55)');
        flameGrad.addColorStop(0.55, 'rgba(251, 191, 36, 0.45)');
        flameGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.moveTo(fx - 5.5 * figScale, hearthY + 2 * figScale);
        ctx.quadraticCurveTo(fx - 2 * figScale, hearthY - fh * 0.6, fx, hearthY - fh);
        ctx.quadraticCurveTo(fx + 3 * figScale, hearthY - fh * 0.55, fx + 5.5 * figScale, hearthY + 2 * figScale);
        ctx.closePath();
        ctx.fill();
      }

      // Soft rising embers
      for (let i = 0; i < 12; i++) {
        const phase = (t * 0.26 + i * 0.19) % 1;
        const ex = hearthX + Math.sin(t * 1.9 + i * 2.4) * (dw * 0.055);
        const ey = hearthY - phase * (dh * 0.18);
        const alpha = Math.sin(phase * Math.PI) * 0.72;
        ctx.fillStyle = i % 2 === 0 ? `rgba(254, 215, 102, ${alpha})` : `rgba(251, 146, 60, ${alpha})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 1.2 + (1 - phase) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. Sunlit floating dust motes
      for (let m = 0; m < 14; m++) {
        const mx = w * (0.22 + ((m * 0.071 + t * 0.007) % 0.56));
        const my = h * (0.1 + ((m * 0.097 + Math.sin(t * 0.6 + m) * 0.03) % 0.68));
        const ma = 0.15 + 0.22 * Math.abs(Math.sin(t * 1.4 + m * 1.7));
        ctx.fillStyle = `rgba(255, 243, 205, ${ma})`;
        ctx.beginPath();
        ctx.arc(mx, my, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Ultra-gentle edge framing vignette (keeps entire council crystal clear, zero dark blackout!)
      const vig = ctx.createLinearGradient(0, 0, 0, h);
      vig.addColorStop(0, 'rgba(12, 6, 4, 0.44)');
      vig.addColorStop(0.18, 'rgba(12, 6, 4, 0)');
      vig.addColorStop(0.84, 'rgba(12, 6, 4, 0.04)');
      vig.addColorStop(1, 'rgba(10, 5, 3, 0.48)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // Non-fullscreen compact card badge fallback
      if (!fullscreen) {
        const badgeText = guestTag || `🏛️ ${getRankDef(state.rank).title.toLocaleUpperCase('tr-TR')} OTAĞI`;
        ctx.font = '700 10.5px Inter, sans-serif';
        const tw = ctx.measureText(badgeText).width;
        const bw = Math.min(w - 24, tw + 22);
        const bx = (w - bw) / 2;
        ctx.fillStyle = 'rgba(18, 10, 6, 0.76)';
        ctx.beginPath();
        ctx.roundRect(bx, 8, bw, 22, 999);
        ctx.fill();
        ctx.strokeStyle = 'rgba(234, 179, 8, 0.58)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, w / 2, 22.5, bw - 14);
        if (speakerRole) {
          ctx.font = '600 10px Inter, sans-serif';
          ctx.fillStyle = 'rgba(254, 243, 199, 0.86)';
          ctx.fillText(`${speakerName} • ${speakerRole}`, w / 2, h - 10, w - 24);
        }
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [state.rank, companionsKey, rankTier, speakerName, speakerRole, guestTag, fullscreen, expanded, hasActiveGuest, !!state.pendingDivan]);

  return (
    <div className={fullscreen ? 'divan-stage-canvas-wrap' : 'divan-stage-box'}>
      <canvas ref={canvasRef} className="divan-stage-canvas" />
    </div>
  );
};

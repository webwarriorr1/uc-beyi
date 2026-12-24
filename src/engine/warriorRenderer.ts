// Crafted multi-part medieval Anatolian character & warrior renderer for Battle Arena and Walkable Scenes
// Replaces generic circles/emojis with articulated riders, footmen, archers, banners, weapons, and NPCs!

export interface WarriorDrawOpts {
  x: number;
  y: number;
  scale?: number;
  facing: 1 | -1; // 1 = facing right, -1 = facing left
  mounted?: boolean;
  ranged?: boolean;
  isHero?: boolean;
  isEnemy?: boolean;
  primaryColor: string;
  trimColor?: string;
  walkPhase: number;
  bannerPhase?: number; // Separate gentle wind phase so banner waves even when standing still!
  attackSwing: number; // 0..1 swing animation
  hitFlash: number; // 0..1 flash white
  hasBanner?: boolean;
  shieldWall?: boolean; // Raised braced shield wall stance
  guardAura?: boolean; // Active Kalkan Keneti defensive buff glow
}

export function drawAnimatedWarrior(ctx: CanvasRenderingContext2D, opts: WarriorDrawOpts) {
  const {
    x,
    y,
    scale = 1,
    facing,
    mounted,
    ranged,
    isHero,
    isEnemy,
    primaryColor,
    trimColor = '#fbbf24',
    walkPhase,
    bannerPhase,
    attackSwing,
    hitFlash,
    hasBanner,
    shieldWall,
    guardAura,
  } = opts;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);

  const isMoving = Math.abs(walkPhase) > 0.0001;
  const bob = isMoving ? Math.abs(Math.sin(walkPhase)) * (mounted ? 2.5 : 1.8) : 0;
  const stride = isMoving ? Math.sin(walkPhase) : 0;
  const windT = bannerPhase !== undefined ? bannerPhase : walkPhase;

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 2, mounted ? 19 : 11, mounted ? 5.5 : 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const bodyFill = hitFlash > 0.05 ? '#ffffff' : primaryColor;
  const cloakFill = hitFlash > 0.05 ? '#fff7ed' : isEnemy ? '#450a0a' : isHero ? '#991b1b' : '#292524';
  const skinFill = hitFlash > 0.05 ? '#ffffff' : '#e6be98';
  const steelFill = hitFlash > 0.05 ? '#ffffff' : '#cbd5e1';
  const darkIron = '#334155';

  let riderOffsetY = 0;

  if (mounted) {
    riderOffsetY = -14 - bob * 0.8;
    const horseCoat = isHero ? '#7c2d12' : isEnemy ? '#3b3532' : '#784828';
    const horseDark = isHero ? '#431407' : '#26211e';

    // Flowing tail
    ctx.strokeStyle = horseDark;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -14 - bob * 0.5);
    ctx.quadraticCurveTo(-22, -10, -21 + Math.sin(walkPhase * 1.4) * 3, -3);
    ctx.stroke();

    // Articulated 4 legs (completely stationary when standing still!)
    ctx.strokeStyle = horseDark;
    ctx.lineWidth = 2.8;
    const drawLeg = (ox: number, phaseOffset: number) => {
      const ang = isMoving ? Math.sin(walkPhase + phaseOffset) * 7 : 0;
      ctx.beginPath();
      ctx.moveTo(ox, -11 - bob * 0.4);
      ctx.lineTo(ox + ang * 0.55, -5);
      ctx.lineTo(ox + ang, 1);
      ctx.stroke();
    };
    drawLeg(-10, 0.4);
    drawLeg(9, Math.PI + 0.4);

    // Horse torso
    ctx.fillStyle = hitFlash > 0.05 ? '#ffffff' : horseCoat;
    ctx.beginPath();
    ctx.ellipse(0, -13 - bob * 0.5, 14.5, 6.8, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Saddle cloth
    ctx.fillStyle = bodyFill;
    ctx.fillRect(-6, -19 - bob * 0.5, 12, 7);
    ctx.fillStyle = trimColor;
    ctx.fillRect(-6, -13.5 - bob * 0.5, 12, 1.5);

    // Front legs
    ctx.strokeStyle = horseCoat;
    drawLeg(-7, Math.PI);
    drawLeg(11, 0);

    // Horse neck & head
    ctx.fillStyle = hitFlash > 0.05 ? '#ffffff' : horseCoat;
    ctx.beginPath();
    ctx.moveTo(8, -16 - bob * 0.5);
    ctx.lineTo(15, -26 - bob * 0.6);
    ctx.lineTo(22, -23 - bob * 0.5);
    ctx.lineTo(19, -19 - bob * 0.5);
    ctx.lineTo(12, -11 - bob * 0.5);
    ctx.closePath();
    ctx.fill();

    // Horse mane & bridle
    ctx.strokeStyle = horseDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, -18 - bob * 0.5);
    ctx.lineTo(14.5, -26.5 - bob * 0.6);
    ctx.stroke();
  } else {
    // Foot warrior legs (articulated boots)
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -10 - bob);
    ctx.lineTo(-3 - stride * 5, 1);
    ctx.moveTo(2, -10 - bob);
    ctx.lineTo(3 + stride * 5, 1);
    ctx.stroke();
  }

  // Flowing Cloak behind warrior
  ctx.fillStyle = cloakFill;
  ctx.beginPath();
  ctx.moveTo(-3, -22 + riderOffsetY - bob);
  ctx.quadraticCurveTo(
    -13 - Math.abs(stride) * 3,
    -14 + riderOffsetY,
    -11 - Math.sin(walkPhase) * 2,
    -4 + riderOffsetY
  );
  ctx.lineTo(-1, -8 + riderOffsetY);
  ctx.closePath();
  ctx.fill();

  // Optional Tall Sancak / Crescent Banner for Hero & Leaders
  if (hasBanner) {
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -8 + riderOffsetY);
    ctx.lineTo(-7, -46 + riderOffsetY);
    ctx.stroke();

    const wave = Math.sin(windT * 1.8) * 2.8;
    ctx.fillStyle = isEnemy ? '#7f1d1d' : '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-7, -46 + riderOffsetY);
    ctx.lineTo(-24, -42 + riderOffsetY + wave);
    ctx.lineTo(-20, -36 + riderOffsetY + wave * 0.5);
    ctx.lineTo(-7, -34 + riderOffsetY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Warrior Torso (Kaftan / Lamellar Armor)
  ctx.fillStyle = bodyFill;
  ctx.beginPath();
  ctx.roundRect(-5.5, -23 + riderOffsetY - bob, 11, 14, 3);
  ctx.fill();

  // Belt & Chest Trim
  ctx.fillStyle = trimColor;
  ctx.fillRect(-5.5, -14 + riderOffsetY - bob, 11, 2.2);

  // Head
  ctx.fillStyle = skinFill;
  ctx.beginPath();
  ctx.arc(0.5, -27 + riderOffsetY - bob, 4.3, 0, Math.PI * 2);
  ctx.fill();

  // Helmet / Turkmen Fur Börk
  if (isHero) {
    // Fur-trimmed Anatolian steel helmet with plume
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-4.8, -30.5 + riderOffsetY - bob, 10.6, 3);
    ctx.fillStyle = steelFill;
    ctx.beginPath();
    ctx.moveTo(-4, -30 + riderOffsetY - bob);
    ctx.lineTo(0.5, -36.5 + riderOffsetY - bob);
    ctx.lineTo(5, -30 + riderOffsetY - bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else {
    ctx.fillStyle = isEnemy ? darkIron : '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(-4.2, -28.5 + riderOffsetY - bob);
    ctx.quadraticCurveTo(0.5, -35.5 + riderOffsetY - bob, 5.2, -28.5 + riderOffsetY - bob);
    ctx.closePath();
    ctx.fill();
  }

  // Weapon & Shield arm
  const swingAngle = attackSwing > 0 ? Math.sin(attackSwing * Math.PI) * 1.45 : 0;

  if (ranged) {
    // Drawn Turkish composite reflex bow
    ctx.save();
    ctx.translate(6, -19 + riderOffsetY - bob);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 9, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    // Bowstring
    ctx.strokeStyle = '#e7e5e4';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(2, -8.5);
    ctx.lineTo(-3 - attackSwing * 3, 0);
    ctx.lineTo(2, 8.5);
    ctx.stroke();
    ctx.restore();
  } else {
    // Curved Anatolian Yatağan / Kilij Sword
    ctx.save();
    ctx.translate(4, -18 + riderOffsetY - bob);
    ctx.rotate(-0.55 + swingAngle);
    ctx.strokeStyle = steelFill;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(9, -6, 15, -12);
    ctx.stroke();
    // Hilt
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-2, -1);
    ctx.lineTo(2, 2);
    ctx.stroke();
    // Slash arc flash during strike!
    if (attackSwing > 0.25 && attackSwing < 0.85) {
      ctx.strokeStyle = 'rgba(255, 245, 190, 0.78)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(4, -2, 16, -1.2, 0.35);
      ctx.stroke();
    }
    ctx.restore();

    // Round embossed steel shield (Kalkan) — raised larger and braced forward in Shield Wall!
    if (shieldWall) {
      // Defensive bracing aura behind shield
      ctx.save();
      ctx.strokeStyle = isEnemy ? 'rgba(248, 113, 113, 0.55)' : 'rgba(96, 165, 250, 0.78)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(9.5, -17 + riderOffsetY - bob, 10.5, -Math.PI * 0.48, Math.PI * 0.48);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = isEnemy ? '#571c0a' : '#92400e';
      ctx.beginPath();
      ctx.ellipse(9.2, -17 + riderOffsetY - bob, 5.4, 8.6, 0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isEnemy ? '#fca5a5' : '#fde047';
      ctx.lineWidth = 1.9;
      ctx.stroke();
      ctx.fillStyle = steelFill;
      ctx.beginPath();
      ctx.arc(10.2, -17 + riderOffsetY - bob, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = isEnemy ? '#451a03' : '#78350f';
      ctx.beginPath();
      ctx.ellipse(5.5, -15 + riderOffsetY - bob, 4.2, 6.2, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = trimColor;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = steelFill;
      ctx.beginPath();
      ctx.arc(6.2, -15 + riderOffsetY - bob, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Active army-wide Kalkan Keneti golden-azure protective ring
  if (guardAura) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -14 + riderOffsetY * 0.65, mounted ? 19 : 12, mounted ? 16 : 15, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawTownNPC(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  opts: {
    robeColor: string;
    trimColor: string;
    hasBeard?: boolean;
    hasTurban?: boolean;
    hasSword?: boolean;
    isFemale?: boolean;
    questIcon?: '!' | '?' | null;
    label: string;
    isNear: boolean;
  }
) {
  ctx.save();
  ctx.translate(x, y);
  const breathe = Math.sin(t * 2.5 + x * 0.05) * 1.2;

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 13, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Feet
  ctx.fillStyle = '#292524';
  ctx.fillRect(-5, -4, 4, 5);
  ctx.fillRect(1, -4, 4, 5);

  // Kaftan / Robe
  ctx.fillStyle = opts.robeColor;
  ctx.beginPath();
  ctx.moveTo(-9, -3);
  ctx.lineTo(-7, -28 + breathe);
  ctx.lineTo(7, -28 + breathe);
  ctx.lineTo(9, -3);
  ctx.closePath();
  ctx.fill();

  // Embroidered center & sash
  ctx.fillStyle = opts.trimColor;
  ctx.fillRect(-1.8, -27 + breathe, 3.6, 23);
  ctx.fillRect(-7.5, -17 + breathe, 15, 3);

  // Head
  ctx.fillStyle = '#e6be98';
  ctx.beginPath();
  ctx.arc(0, -33 + breathe, 5.5, 0, Math.PI * 2);
  ctx.fill();

  if (opts.isFemale) {
    // Graceful flowing ivory silk headscarf/veil draped behind shoulders (Türkmen Hatun)
    ctx.fillStyle = '#faf5e8';
    ctx.beginPath();
    ctx.moveTo(-5.5, -36 + breathe);
    ctx.quadraticCurveTo(-11, -24 + breathe, -9, -11 + breathe);
    ctx.lineTo(-4.5, -14 + breathe);
    ctx.lineTo(-4.5, -31 + breathe);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(5.5, -36 + breathe);
    ctx.quadraticCurveTo(10.5, -24 + breathe, 8.5, -12 + breathe);
    ctx.lineTo(4.5, -14 + breathe);
    ctx.lineTo(4.5, -31 + breathe);
    ctx.closePath();
    ctx.fill();
    // Long dark braids
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-4.6, -30 + breathe);
    ctx.lineTo(-5.6, -18 + breathe);
    ctx.moveTo(4.6, -30 + breathe);
    ctx.lineTo(5.6, -18 + breathe);
    ctx.stroke();
    // Ornate Turkmen Hatun cap (tepeliği) + gold alınlık forehead band
    ctx.fillStyle = opts.robeColor;
    ctx.beginPath();
    ctx.moveTo(-5.6, -37 + breathe);
    ctx.lineTo(-3.8, -44 + breathe);
    ctx.lineTo(3.8, -44 + breathe);
    ctx.lineTo(5.6, -37 + breathe);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-5.8, -37.5 + breathe, 11.6, 2);
    ctx.beginPath();
    ctx.arc(0, -36.5 + breathe, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    if (opts.hasBeard) {
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath();
      ctx.arc(0, -30 + breathe, 4.5, 0, Math.PI);
      ctx.fill();
    }

    if (opts.hasTurban) {
      ctx.fillStyle = '#f5f0e1';
      ctx.beginPath();
      ctx.ellipse(0, -37.5 + breathe, 7.2, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = opts.trimColor;
      ctx.fillRect(-5, -36 + breathe, 10, 1.8);
    } else {
      // Fur-trimmed Bey cap
      ctx.fillStyle = '#451a03';
      ctx.fillRect(-6, -37.5 + breathe, 12, 3.5);
      ctx.fillStyle = opts.robeColor;
      ctx.beginPath();
      ctx.arc(0, -38 + breathe, 5.2, Math.PI, 0);
      ctx.fill();
    }
  }

  // Optional sword at hip (for Arena / Tournament Master NPC!)
  if (opts.hasSword) {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(7.5, -16 + breathe);
    ctx.lineTo(14, -29 + breathe);
    ctx.stroke();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(5.5, -18 + breathe);
    ctx.lineTo(10, -15 + breathe);
    ctx.stroke();
  }

  // Quest Exclamation / Question marker floating overhead
  if (opts.questIcon) {
    const qBob = Math.sin(t * 5) * 3;
    const isMain = opts.questIcon === '!';
    ctx.fillStyle = isMain ? '#f59e0b' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -56 + qBob, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#1c1917';
    ctx.font = '800 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(opts.questIcon, 0, -51.5 + qBob);
  }

  // Crisp Nameplate
  ctx.font = '600 11px Inter, sans-serif';
  const tw = ctx.measureText(opts.label).width;
  const pw = tw + 14;
  ctx.fillStyle = opts.isNear ? 'rgba(180, 83, 9, 0.94)' : 'rgba(20, 16, 13, 0.82)';
  ctx.beginPath();
  ctx.roundRect(-pw / 2, 8, pw, 17, 6);
  ctx.fill();
  ctx.strokeStyle = opts.isNear ? '#fde047' : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fff7e6';
  ctx.textAlign = 'center';
  ctx.fillText(opts.label, 0, 20);

  ctx.restore();
}

export interface CivilianDrawOpts {
  x: number;
  y: number;
  t: number;
  scale?: number;
  alpha?: number;
  facing?: 1 | -1;
  robeColor: string;
  trimColor: string;
  isFemale?: boolean;
  hasTurban?: boolean;
  hasBeard?: boolean;
  walkPhase?: number;
  prop?: 'none' | 'basket' | 'jug' | 'staff';
  talking?: boolean;
  listening?: boolean;
  showChatDot?: boolean;
}

/**
 * Unarmed Anatolian civilian (townsperson / villager / merchant / woman / elder)
 * Designed for calm, non-distracting settlement background life and gentle strolling.
 */
export function drawCivilian(ctx: CanvasRenderingContext2D, opts: CivilianDrawOpts) {
  const {
    x,
    y,
    t,
    scale = 0.86,
    alpha = 0.9,
    facing = 1,
    robeColor,
    trimColor,
    isFemale = false,
    hasTurban = false,
    hasBeard = false,
    walkPhase = 0,
    prop = 'none',
    talking = false,
    listening = false,
    showChatDot = false,
  } = opts;

  const isWalking = walkPhase !== 0;
  const stride = isWalking ? Math.sin(walkPhase) * 3.8 : 0;
  const bob = isWalking ? Math.abs(Math.sin(walkPhase)) * 1.4 : Math.sin(t * 1.9 + x * 0.04) * 0.75;
  const headNod = talking
    ? Math.sin(t * 4.2 + x) * 1.1
    : listening
      ? Math.sin(t * 1.6 + x) * 0.65
      : 0;
  const handLift = talking ? Math.max(0, Math.sin(t * 3.4 + x * 0.07)) * 5.2 : 0;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 10.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(facing, 1);

  // Boots / feet
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(-4.5 - stride * 0.55, -4, 3.6, 5);
  ctx.fillRect(1 + stride * 0.55, -4, 3.6, 5);

  // Simple civilian tunic / entari / kaftan (soft, unarmed silhouette)
  ctx.fillStyle = robeColor;
  ctx.beginPath();
  ctx.moveTo(-8.5, -3);
  ctx.lineTo(-6.2, -26 - bob);
  ctx.lineTo(6.2, -26 - bob);
  ctx.lineTo(8.5, -3);
  ctx.closePath();
  ctx.fill();

  // Subtle woven sash & collar trim
  ctx.fillStyle = trimColor;
  ctx.globalAlpha = alpha * 0.85;
  ctx.fillRect(-6.8, -16 - bob, 13.6, 2.5);
  ctx.fillRect(-1.3, -25.5 - bob, 2.6, 10);
  ctx.globalAlpha = alpha;

  // Back arm / gesturing hand (subtle when talking or strolling)
  ctx.strokeStyle = robeColor;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4.5, -22 - bob);
  if (talking) {
    ctx.lineTo(10.5, -17 - bob - handLift);
  } else if (prop === 'staff') {
    ctx.lineTo(9.5, -15 - bob);
  } else {
    ctx.lineTo(6.8 + stride * 0.45, -13 - bob);
  }
  ctx.stroke();

  // Small hand tip
  ctx.fillStyle = '#e4bc96';
  ctx.beginPath();
  if (talking) {
    ctx.arc(10.8, -17 - bob - handLift, 2.0, 0, Math.PI * 2);
  } else if (prop === 'staff') {
    ctx.arc(9.5, -15 - bob, 1.9, 0, Math.PI * 2);
  } else {
    ctx.arc(6.8 + stride * 0.45, -13 - bob, 1.8, 0, Math.PI * 2);
  }
  ctx.fill();

  // Optional calm civilian props (no weapons!)
  if (prop === 'staff') {
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(10.5, -31 - bob);
    ctx.lineTo(9.2, 1);
    ctx.stroke();
  } else if (prop === 'basket') {
    ctx.fillStyle = '#a16207';
    ctx.beginPath();
    ctx.roundRect(-12, -16 - bob, 8.5, 7.2, 2.2);
    ctx.fill();
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(-7.7, -16 - bob, 3.2, Math.PI, 0);
    ctx.stroke();
  } else if (prop === 'jug') {
    ctx.fillStyle = '#9a4d2c';
    ctx.beginPath();
    ctx.ellipse(-8.5, -18 - bob, 3.4, 4.8, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7c3a1d';
    ctx.fillRect(-9.7, -23.5 - bob, 2.4, 2.2);
  }

  // Head
  const headY = -31.5 - bob + headNod;
  ctx.fillStyle = '#e5be98';
  ctx.beginPath();
  ctx.arc(0, headY, 5.0, 0, Math.PI * 2);
  ctx.fill();

  if (isFemale) {
    // Soft draped headscarf (yazma / başörtüsü)
    ctx.fillStyle = '#f3ead8';
    ctx.beginPath();
    ctx.arc(0, headY - 0.8, 5.4, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(4.6, headY + 11);
    ctx.lineTo(-5.8, headY + 12);
    ctx.closePath();
    ctx.fill();
    // Subtle decorative edge band
    ctx.fillStyle = trimColor;
    ctx.fillRect(-4.6, headY - 4.4, 9.2, 1.5);
  } else {
    if (hasBeard) {
      ctx.fillStyle = '#d6d3d1';
      ctx.beginPath();
      ctx.arc(0.8, headY + 2.4, 3.8, 0, Math.PI);
      ctx.fill();
    }
    if (hasTurban) {
      ctx.fillStyle = '#ede5d5';
      ctx.beginPath();
      ctx.ellipse(0, headY - 4.0, 6.4, 4.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = trimColor;
      ctx.fillRect(-4.4, headY - 2.6, 8.8, 1.4);
    } else {
      // Simple Anatolian felt cap (keçe külah / börk)
      ctx.fillStyle = '#573b26';
      ctx.beginPath();
      ctx.arc(0, headY - 3.0, 5.2, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#3f2818';
      ctx.fillRect(-5.4, headY - 3.6, 10.8, 2.2);
    }
  }

  ctx.restore();

  // Very gentle, low-contrast conversation bubble ("···") — calm & never eye-straining
  if (showChatDot) {
    const floatY = -47 - bob + Math.sin(t * 2.2) * 1.4;
    ctx.save();
    ctx.globalAlpha = alpha * 0.68;
    ctx.fillStyle = 'rgba(255, 248, 232, 0.82)';
    ctx.beginPath();
    ctx.roundRect(-10, floatY - 6, 20, 11, 5.5);
    ctx.fill();
    ctx.fillStyle = '#57534e';
    for (let i = -1; i <= 1; i++) {
      const dotPulse = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.6 + i * 0.9));
      ctx.globalAlpha = alpha * 0.68 * dotPulse;
      ctx.beginPath();
      ctx.arc(i * 4.2, floatY - 0.5, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

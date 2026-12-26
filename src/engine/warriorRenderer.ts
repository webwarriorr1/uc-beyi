// Crafted multi-part medieval Anatolian character & warrior renderer for Battle Arena and Walkable Scenes
// Supports full Hero equipment visuals (weapon, armor, helmet, mount, rank regalia),
// per-tier multi-variant soldier outfits (zero clone armies!), and future cosmetic visual profiles.

export type ArmorVisualStyle = 'leather' | 'scale' | 'chainmail' | 'royal_plate';
export type HelmetVisualStyle =
  | 'felt_cap'
  | 'hood'
  | 'fur_bork'
  | 'iron_cap'
  | 'steel_tolga'
  | 'royal_tolga'
  | 'enemy_helm';
export type WeaponVisualStyle =
  | 'short_sword'
  | 'iron_pala'
  | 'steel_yatagan'
  | 'royal_shamshir'
  | 'bow_basic'
  | 'bow_elite';
export type MountVisualStyle =
  | 'steppe_chestnut'
  | 'bay_stallion'
  | 'dapple_grey'
  | 'dark_warhorse'
  | 'armored_steed'
  | 'white_kuheylan';
export type ShieldVisualStyle =
  | 'none'
  | 'wood_buckler'
  | 'iron_round'
  | 'gilded_kalkan'
  | 'royal_kalkan';

export interface WarriorVisualProfile {
  armorStyle: ArmorVisualStyle;
  helmetStyle: HelmetVisualStyle;
  weaponStyle: WeaponVisualStyle;
  mountStyle: MountVisualStyle;
  shieldStyle: ShieldVisualStyle;
  tunicColor: string;
  cloakColor: string | null; // null = no cape (Tier 1 militia)
  trimColor: string;
  plumeColor?: string | null;
  shieldColor: string;
  hasPauldrons?: boolean;
  hasQuiver?: boolean;
  hasTugBanner?: boolean;
}

export interface EquippedVisualInput {
  weapon?: { id: string } | null;
  armor?: { id: string } | null;
  helmet?: { id: string } | null;
  mount?: { id: string } | null;
}

/** Deterministic small integer hash so each soldier keeps a consistent personal outfit across frames */
export function hashVariantSeed(key: string | number): number {
  const str = String(key);
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Builds the Hero Bey's exact visual profile from equipped gear + rank tier (foundation for future cosmetics!) */
export function buildHeroVisualProfile(
  equipped: EquippedVisualInput | undefined,
  rankTier: number,
  rankPrimaryColor: string,
  rankTrimColor: string
): WarriorVisualProfile {
  const wId = equipped?.weapon?.id || '';
  const aId = equipped?.armor?.id || '';
  const hId = equipped?.helmet?.id || '';
  const mId = equipped?.mount?.id || '';

  const weaponStyle: WeaponVisualStyle =
    wId === 'selcuklu_semsiri'
      ? 'royal_shamshir'
      : wId === 'celik_yatagan'
        ? 'steel_yatagan'
        : wId === 'demir_pala'
          ? 'iron_pala'
          : rankTier >= 4
            ? 'steel_yatagan'
            : 'short_sword';

  const armorStyle: ArmorVisualStyle =
    aId === 'bey_kugusu'
      ? 'royal_plate'
      : aId === 'orme_zincir'
        ? 'chainmail'
        : aId === 'pul_zirh'
          ? 'scale'
          : aId === 'deri_zırh'
            ? 'leather'
            : rankTier >= 5
              ? 'royal_plate'
              : rankTier >= 3
                ? 'chainmail'
                : rankTier >= 2
                  ? 'scale'
                  : 'leather';

  const helmetStyle: HelmetVisualStyle =
    hId === 'bey_tolgasi'
      ? 'royal_tolga'
      : hId === 'celik_tolga'
        ? 'steel_tolga'
        : hId === 'demir_migfer'
          ? 'iron_cap'
          : hId === 'kurt_bork'
            ? 'fur_bork'
            : rankTier >= 5
              ? 'royal_tolga'
              : rankTier >= 3
                ? 'steel_tolga'
                : rankTier >= 2
                  ? 'fur_bork'
                  : 'felt_cap';

  const mountStyle: MountVisualStyle =
    mId === 'rahvan_kulliyat'
      ? 'white_kuheylan'
      : mId === 'bozkir_kulliyat'
        ? 'armored_steed'
        : mId === 'savas_aygiri'
          ? 'dark_warhorse'
          : rankTier >= 5
            ? 'armored_steed'
            : 'steppe_chestnut';

  const shieldStyle: ShieldVisualStyle =
    armorStyle === 'royal_plate' || rankTier >= 5
      ? 'royal_kalkan'
      : armorStyle === 'chainmail' || rankTier >= 3
        ? 'gilded_kalkan'
        : armorStyle === 'scale' || rankTier >= 2
          ? 'iron_round'
          : 'wood_buckler';

  const tunicColor =
    armorStyle === 'royal_plate'
      ? rankTier >= 6
        ? '#0f5c5c'
        : '#7f1d1d'
      : armorStyle === 'chainmail'
        ? '#8f2420'
        : armorStyle === 'scale'
          ? '#7c2d12'
          : rankPrimaryColor;

  const cloakColor =
    armorStyle === 'royal_plate' || rankTier >= 4
      ? '#991b1b'
      : armorStyle === 'chainmail' || rankTier >= 2
        ? '#5b1916'
        : '#3b281c';

  const plumeColor =
    helmetStyle === 'royal_tolga'
      ? rankTier >= 6
        ? '#fef08a'
        : '#f8fafc'
      : helmetStyle === 'steel_tolga' && rankTier >= 4
        ? '#dc2626'
        : null;

  return {
    armorStyle,
    helmetStyle,
    weaponStyle,
    mountStyle,
    shieldStyle,
    tunicColor,
    cloakColor,
    trimColor: armorStyle === 'royal_plate' || helmetStyle === 'royal_tolga' ? '#fde047' : rankTrimColor,
    plumeColor,
    shieldColor: armorStyle === 'royal_plate' ? '#7f1d1d' : '#6c2b14',
    hasPauldrons: armorStyle === 'chainmail' || armorStyle === 'royal_plate' || rankTier >= 3,
    hasQuiver: false,
    hasTugBanner: rankTier >= 4,
  };
}

/** Resolves a grounded, multi-variant historical kit per tier so squads look diverse & authentic */
function resolveSoldierVisualProfile(opts: WarriorDrawOpts): WarriorVisualProfile {
  if (opts.visualProfile) return opts.visualProfile;

  const seed = Math.abs(Math.floor(opts.variantSeed ?? 0));
  const v = seed % 4;
  const tier = opts.unitTier ?? (opts.isHero ? 3 : 2);

  // Enemy varied historical warbands
  if (opts.isEnemy) {
    const enemyCoats = ['#44352f', '#362e2a', '#2b2928', '#52382b'];
    const enemyTunics = [opts.primaryColor, '#5a201b', '#3f342d', '#4c1d24'];
    const enemyMounts: MountVisualStyle[] = ['dark_warhorse', 'bay_stallion', 'steppe_chestnut', 'armored_steed'];
    const isEliteEnemy = tier >= 3;
    return {
      armorStyle: isEliteEnemy ? 'chainmail' : tier === 2 ? 'scale' : 'leather',
      helmetStyle: isEliteEnemy ? 'steel_tolga' : v === 2 ? 'fur_bork' : 'enemy_helm',
      weaponStyle: opts.ranged
        ? isEliteEnemy
          ? 'bow_elite'
          : 'bow_basic'
        : isEliteEnemy
          ? 'steel_yatagan'
          : v % 2 === 0
            ? 'iron_pala'
            : 'short_sword',
      mountStyle: isEliteEnemy ? 'armored_steed' : enemyMounts[v],
      shieldStyle: opts.ranged
        ? 'none'
        : isEliteEnemy
          ? 'gilded_kalkan'
          : tier === 2
            ? 'iron_round'
            : 'wood_buckler',
      tunicColor: enemyTunics[v],
      cloakColor: tier >= 2 ? enemyCoats[v] : null,
      trimColor: opts.trimColor || '#d6b47c',
      plumeColor: isEliteEnemy ? '#991b1b' : null,
      shieldColor: v % 2 === 0 ? '#451a03' : '#33241c',
      hasPauldrons: isEliteEnemy,
      hasQuiver: !!opts.ranged,
      hasTugBanner: !!opts.hasBanner,
    };
  }

  // Combatant Companions (distinct emerald-gold elite presence!)
  if (opts.isCompanion) {
    return {
      armorStyle: 'chainmail',
      helmetStyle: opts.ranged ? 'fur_bork' : 'steel_tolga',
      weaponStyle: opts.ranged ? 'bow_elite' : 'steel_yatagan',
      mountStyle: 'bay_stallion',
      shieldStyle: opts.ranged ? 'none' : 'gilded_kalkan',
      tunicColor: '#0f5c5c',
      cloakColor: '#134e4a',
      trimColor: '#fde047',
      plumeColor: opts.ranged ? null : '#fbbf24',
      shieldColor: '#115e59',
      hasPauldrons: true,
      hasQuiver: !!opts.ranged,
      hasTugBanner: false,
    };
  }

  // TIER 1 — ACEMİ (4 humble frontier militia variants: felt caps, hoods, no cape, wood bucklers)
  if (tier === 1) {
    const tunics = ['#7c4a2a', '#5c533c', '#8b4628', '#5e5045'];
    const helmets: HelmetVisualStyle[] = ['felt_cap', 'hood', 'felt_cap', 'fur_bork'];
    const shields = ['#784b26', '#6b4222', '#5c3c20', '#80522c'];
    return {
      armorStyle: 'leather',
      helmetStyle: helmets[v],
      weaponStyle: opts.ranged ? 'bow_basic' : 'short_sword',
      mountStyle: v % 2 === 0 ? 'steppe_chestnut' : 'bay_stallion',
      shieldStyle: opts.ranged ? 'none' : 'wood_buckler',
      tunicColor: tunics[v],
      cloakColor: null,
      trimColor: '#b58d58',
      plumeColor: null,
      shieldColor: shields[v],
      hasPauldrons: false,
      hasQuiver: !!opts.ranged,
      hasTugBanner: false,
    };
  }

  // TIER 2 — ALP / KEMANKEŞ / AKINCI (4 distinct seasoned Anatolian warrior variants!)
  if (tier === 2) {
    if (opts.ranged) {
      const arcTunics = ['#a65e18', '#2e523a', '#8c3b20', '#704d24'];
      const arcCloaks = ['#593214', '#1d3625', '#4c1e12', '#3d2a16'];
      const arcHelms: HelmetVisualStyle[] = ['fur_bork', 'hood', 'iron_cap', 'fur_bork'];
      return {
        armorStyle: v % 2 === 0 ? 'scale' : 'leather',
        helmetStyle: arcHelms[v],
        weaponStyle: 'bow_basic',
        mountStyle: 'steppe_chestnut',
        shieldStyle: 'none',
        tunicColor: arcTunics[v],
        cloakColor: arcCloaks[v],
        trimColor: '#e5b85c',
        plumeColor: null,
        shieldColor: '#6b3f1d',
        hasPauldrons: false,
        hasQuiver: true,
        hasTugBanner: false,
      };
    }

    const warTunics = ['#9f2222', '#87331a', '#781f29', '#234c52'];
    const warCloaks = ['#4a1212', '#3f1e14', '#381218', '#162f33'];
    const warHelms: HelmetVisualStyle[] = ['steel_tolga', 'iron_cap', 'fur_bork', 'steel_tolga'];
    const warMounts: MountVisualStyle[] = ['steppe_chestnut', 'bay_stallion', 'dapple_grey', 'dark_warhorse'];
    const shieldCols = ['#7c2d12', '#642416', '#5c3c1e', '#1e4247'];
    return {
      armorStyle: v === 2 ? 'chainmail' : 'scale',
      helmetStyle: warHelms[v],
      weaponStyle: v % 2 === 0 ? 'iron_pala' : 'steel_yatagan',
      mountStyle: warMounts[v],
      shieldStyle: 'iron_round',
      tunicColor: warTunics[v],
      cloakColor: warCloaks[v],
      trimColor: '#eab308',
      plumeColor: null,
      shieldColor: shieldCols[v],
      hasPauldrons: v === 0 || v === 2,
      hasQuiver: false,
      hasTugBanner: false,
    };
  }

  // TIER 3 — BÖLÜKBAŞI / USTA KEMANKEŞ / SİPAHİ (4 heavy elite veteran variants: pauldrons, plumes, gilded shields, barded steeds!)
  if (opts.ranged) {
    const eliteArcTunics = ['#92400e', '#1f4d36', '#7c241b', '#6b4218'];
    const eliteArcCloaks = ['#451a03', '#123022', '#3f110d', '#36210c'];
    const eliteArcHelms: HelmetVisualStyle[] = ['steel_tolga', 'fur_bork', 'steel_tolga', 'iron_cap'];
    return {
      armorStyle: 'chainmail',
      helmetStyle: eliteArcHelms[v],
      weaponStyle: 'bow_elite',
      mountStyle: 'armored_steed',
      shieldStyle: 'none',
      tunicColor: eliteArcTunics[v],
      cloakColor: eliteArcCloaks[v],
      trimColor: '#fde047',
      plumeColor: v % 2 === 0 ? '#dc2626' : '#fef08a',
      shieldColor: '#78350f',
      hasPauldrons: true,
      hasQuiver: true,
      hasTugBanner: false,
    };
  }

  const eliteTunics = ['#7f1d1d', '#5c1824', '#1e3a52', '#6e2816'];
  const eliteCloaks = ['#450a0a', '#300b14', '#102233', '#3b150b'];
  const elitePlumes = ['#ef4444', '#f8fafc', '#fbbf24', '#dc2626'];
  const eliteMounts: MountVisualStyle[] = ['armored_steed', 'armored_steed', 'white_kuheylan', 'dark_warhorse'];
  const eliteShields = ['#7f1d1d', '#591c25', '#1d3557', '#6c2412'];
  return {
    armorStyle: v === 0 || v === 2 ? 'royal_plate' : 'chainmail',
    helmetStyle: v === 1 ? 'steel_tolga' : 'royal_tolga',
    weaponStyle: v === 0 ? 'royal_shamshir' : 'steel_yatagan',
    mountStyle: eliteMounts[v],
    shieldStyle: 'gilded_kalkan',
    tunicColor: eliteTunics[v],
    cloakColor: eliteCloaks[v],
    trimColor: '#fde047',
    plumeColor: elitePlumes[v],
    shieldColor: eliteShields[v],
    hasPauldrons: true,
    hasQuiver: false,
    hasTugBanner: false,
  };
}

export interface WarriorDrawOpts {
  x: number;
  y: number;
  scale?: number;
  facing: 1 | -1; // 1 = facing right, -1 = facing left
  mounted?: boolean;
  ranged?: boolean;
  isHero?: boolean;
  isCompanion?: boolean;
  isEnemy?: boolean;
  unitTier?: 1 | 2 | 3;
  variantSeed?: number;
  visualProfile?: WarriorVisualProfile;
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
    walkPhase,
    bannerPhase,
    attackSwing,
    hitFlash,
    hasBanner,
    shieldWall,
    guardAura,
  } = opts;

  const vp = resolveSoldierVisualProfile(opts);
  const flash = hitFlash > 0.05;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);

  const isMoving = Math.abs(walkPhase) > 0.0001;
  const bob = isMoving ? Math.abs(Math.sin(walkPhase)) * (mounted ? 2.4 : 1.7) : 0;
  const stride = isMoving ? Math.sin(walkPhase) : 0;
  const windT = bannerPhase !== undefined ? bannerPhase : walkPhase;

  // Soft grounded contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 2, mounted ? 19.5 : 11, mounted ? 5.6 : 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  const bodyFill = flash ? '#ffffff' : vp.tunicColor;
  const trimFill = flash ? '#fff7ed' : vp.trimColor;
  const skinFill = flash ? '#ffffff' : '#deb48a';
  const steelLight = flash ? '#ffffff' : '#e2e8f0';
  const steelMid = flash ? '#ffffff' : '#94a3b8';
  const steelDark = '#334155';

  let riderOffsetY = 0;

  /* ==================== 1. MOUNTED WARHORSE & BARDING ==================== */
  if (mounted) {
    riderOffsetY = -14.5 - bob * 0.8;
    const mountPalettes: Record<
      MountVisualStyle,
      { coat: string; dark: string; highlight: string; barded: boolean; gilded: boolean }
    > = {
      steppe_chestnut: { coat: '#8a4f2b', dark: '#4d2914', highlight: '#ad6d44', barded: false, gilded: false },
      bay_stallion: { coat: '#6e3119', dark: '#38160a', highlight: '#914628', barded: false, gilded: false },
      dapple_grey: { coat: '#94989e', dark: '#52565c', highlight: '#c5c9cf', barded: false, gilded: false },
      dark_warhorse: { coat: '#3c2c26', dark: '#1f1613', highlight: '#5c463d', barded: false, gilded: false },
      armored_steed: { coat: '#4c382c', dark: '#241a14', highlight: '#6c5242', barded: true, gilded: false },
      white_kuheylan: { coat: '#ece7dc', dark: '#a89f8f', highlight: '#ffffff', barded: true, gilded: true },
    };
    const mp = mountPalettes[vp.mountStyle] || mountPalettes.steppe_chestnut;
    const horseCoat = flash ? '#ffffff' : mp.coat;
    const horseDark = flash ? '#e2e8f0' : mp.dark;

    // Flowing horse tail
    ctx.strokeStyle = horseDark;
    ctx.lineWidth = 3.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -14 - bob * 0.5);
    ctx.quadraticCurveTo(-22.5, -10.5, -21 + Math.sin(windT * 1.4) * 3, -2.5);
    ctx.stroke();

    // Far legs
    ctx.strokeStyle = horseDark;
    ctx.lineWidth = 2.8;
    const drawLeg = (ox: number, phaseOffset: number) => {
      const ang = isMoving ? Math.sin(walkPhase + phaseOffset) * 7 : 0;
      ctx.beginPath();
      ctx.moveTo(ox, -11 - bob * 0.4);
      ctx.lineTo(ox + ang * 0.55, -5);
      ctx.lineTo(ox + ang, 1.2);
      ctx.stroke();
    };
    drawLeg(-10, 0.4);
    drawLeg(9, Math.PI + 0.4);

    // Muscular horse torso with warm top highlight
    const hGrad = ctx.createLinearGradient(0, -20 - bob * 0.5, 0, -6 - bob * 0.5);
    hGrad.addColorStop(0, flash ? '#ffffff' : mp.highlight);
    hGrad.addColorStop(0.55, horseCoat);
    hGrad.addColorStop(1, horseDark);
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.ellipse(0, -13 - bob * 0.5, 15, 7, -0.04, 0, Math.PI * 2);
    ctx.fill();

    // Armored caparison / woven saddlecloth
    if (mp.barded) {
      // Draped embroidered caparison over flanks & chest
      ctx.fillStyle = flash ? '#ffffff' : vp.tunicColor;
      ctx.beginPath();
      ctx.moveTo(-13.5, -16 - bob * 0.5);
      ctx.lineTo(12.5, -16.5 - bob * 0.5);
      ctx.lineTo(13.5, -9 - bob * 0.5);
      ctx.quadraticCurveTo(0, -6.5 - bob * 0.5, -14, -9.5 - bob * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = mp.gilded ? '#fde047' : trimFill;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Steel lamellar chest barding plate
      ctx.fillStyle = mp.gilded ? '#e5c158' : steelMid;
      ctx.beginPath();
      ctx.ellipse(11, -13.5 - bob * 0.5, 4.2, 4.8, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = steelDark;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    } else {
      ctx.fillStyle = bodyFill;
      ctx.fillRect(-6.5, -19.5 - bob * 0.5, 13, 7.2);
      ctx.fillStyle = trimFill;
      ctx.fillRect(-6.5, -13.6 - bob * 0.5, 13, 1.6);
    }

    // Near legs
    ctx.strokeStyle = horseCoat;
    drawLeg(-7, Math.PI);
    drawLeg(11, 0);

    // Horse neck & head
    ctx.fillStyle = horseCoat;
    ctx.beginPath();
    ctx.moveTo(8, -16 - bob * 0.5);
    ctx.lineTo(15, -26.5 - bob * 0.6);
    ctx.lineTo(22.5, -23.2 - bob * 0.5);
    ctx.lineTo(19.5, -19 - bob * 0.5);
    ctx.lineTo(12, -11 - bob * 0.5);
    ctx.closePath();
    ctx.fill();

    // Steel/Gold Chamfron horse-head armor for armored steeds & white küheylan!
    if (mp.barded) {
      ctx.fillStyle = mp.gilded ? '#f5c249' : steelLight;
      ctx.beginPath();
      ctx.moveTo(15.2, -26.3 - bob * 0.6);
      ctx.lineTo(22.2, -23.3 - bob * 0.5);
      ctx.lineTo(20.6, -21.2 - bob * 0.5);
      ctx.lineTo(14.5, -24.2 - bob * 0.6);
      ctx.closePath();
      ctx.fill();
      // Small crimson neck tassel
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(15.2, -15.5 - bob * 0.5, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Horse mane & reins
    ctx.strokeStyle = horseDark;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(8, -18 - bob * 0.5);
    ctx.lineTo(14.5, -26.5 - bob * 0.6);
    ctx.stroke();
  } else {
    // Articulated boots & leg greaves (iron greaves for Tier 3 / royal_plate)
    ctx.strokeStyle = vp.armorStyle === 'royal_plate' ? '#475569' : '#29211b';
    ctx.lineWidth = 3.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.2, -10 - bob);
    ctx.lineTo(-3.2 - stride * 5, 1);
    ctx.moveTo(2.2, -10 - bob);
    ctx.lineTo(3.2 + stride * 5, 1);
    ctx.stroke();
  }

  /* ==================== 2. FLOWING WAR CLOAK & QUIVER ==================== */
  if (vp.cloakColor) {
    const isGrandCloak = vp.armorStyle === 'royal_plate' || isHero;
    ctx.fillStyle = flash ? '#fff7ed' : vp.cloakColor;
    ctx.beginPath();
    ctx.moveTo(-3.5, -22.5 + riderOffsetY - bob);
    ctx.quadraticCurveTo(
      (isGrandCloak ? -16 : -12.5) - Math.abs(stride) * 3.5,
      -13.5 + riderOffsetY,
      (isGrandCloak ? -14 : -10.5) - Math.sin(windT * 1.6) * 2.2,
      (isGrandCloak ? -2.5 : -5.5) + riderOffsetY
    );
    ctx.lineTo(-1, -8 + riderOffsetY);
    ctx.closePath();
    ctx.fill();
    if (isGrandCloak) {
      ctx.strokeStyle = trimFill;
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }
  }

  // Back arrow quiver for archers (feathered arrows visibly peeking over shoulder!)
  if (vp.hasQuiver) {
    ctx.save();
    ctx.translate(-5.8, -19 + riderOffsetY - bob);
    ctx.rotate(-0.28);
    ctx.fillStyle = vp.weaponStyle === 'bow_elite' ? '#78350f' : '#5c3a21';
    ctx.fillRect(-2, -6, 4, 11);
    ctx.strokeStyle = trimFill;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-2, -6, 4, 11);
    // Arrow fletchings sticking out
    ctx.strokeStyle = vp.weaponStyle === 'bow_elite' ? '#fde047' : '#e7e5e4';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-1, -6);
    ctx.lineTo(-2, -9.5);
    ctx.moveTo(1, -6);
    ctx.lineTo(1.5, -10);
    ctx.stroke();
    ctx.restore();
  }

  /* ==================== 3. TALL SANCAK BANNER & TUĞ ==================== */
  if (hasBanner) {
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-5, -8 + riderOffsetY);
    ctx.lineTo(-7, -48 + riderOffsetY);
    ctx.stroke();
    // Gold crescent pole finial
    ctx.fillStyle = trimFill;
    ctx.beginPath();
    ctx.arc(-7, -49.2 + riderOffsetY, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Horsehair Tuğ tassel for high-rank Beys!
    if (vp.hasTugBanner) {
      ctx.fillStyle = '#e7e5e4';
      ctx.beginPath();
      ctx.moveTo(-7, -46.5 + riderOffsetY);
      ctx.lineTo(-10.5, -39 + riderOffsetY);
      ctx.lineTo(-5.5, -39.5 + riderOffsetY);
      ctx.closePath();
      ctx.fill();
    }

    const wave = Math.sin(windT * 1.8) * 2.8;
    ctx.fillStyle = isEnemy ? '#7f1d1d' : '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(-7, -46.5 + riderOffsetY);
    ctx.lineTo(-26, -42.5 + riderOffsetY + wave);
    ctx.lineTo(-21.5, -36.5 + riderOffsetY + wave * 0.55);
    ctx.lineTo(-7, -34 + riderOffsetY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trimFill;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Subtle gold crescent emblem on player banner
    if (!isEnemy) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-14.5, -40.2 + riderOffsetY + wave * 0.4, 2.5, 0.5, Math.PI * 1.7);
      ctx.stroke();
    }
  }

  /* ==================== 4. LAYERED TORSO & ARMOR DETAILS ==================== */
  const torsoY = -23.5 + riderOffsetY - bob;
  const torsoGrad = ctx.createLinearGradient(-6, torsoY, 6, torsoY + 14);
  torsoGrad.addColorStop(0, bodyFill);
  torsoGrad.addColorStop(1, flash ? '#ffffff' : 'rgba(15, 10, 8, 0.35)');
  ctx.fillStyle = bodyFill;
  ctx.beginPath();
  ctx.roundRect(-5.8, torsoY, 11.6, 14.5, 3);
  ctx.fill();

  // Armor-specific surface craft
  if (vp.armorStyle === 'leather') {
    // Diagonal leather chest strap & bronze clasp
    ctx.strokeStyle = '#3b2414';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4.8, torsoY + 1);
    ctx.lineTo(4.8, torsoY + 11.5);
    ctx.stroke();
  } else if (vp.armorStyle === 'scale') {
    // Iron lamellar scale bands across cuirass
    ctx.fillStyle = flash ? '#ffffff' : '#64748b';
    ctx.fillRect(-4.6, torsoY + 2, 9.2, 7.2);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-4.6, torsoY + 4.4);
    ctx.lineTo(4.6, torsoY + 4.4);
    ctx.moveTo(-4.6, torsoY + 6.8);
    ctx.lineTo(4.6, torsoY + 6.8);
    ctx.stroke();
  } else if (vp.armorStyle === 'chainmail') {
    // Gleaming mail chestplate + dark steel trim
    const mailGrad = ctx.createLinearGradient(-5, torsoY + 1, 5, torsoY + 10);
    mailGrad.addColorStop(0, '#94a3b8');
    mailGrad.addColorStop(0.5, '#cbd5e1');
    mailGrad.addColorStop(1, '#475569');
    ctx.fillStyle = flash ? '#ffffff' : mailGrad;
    ctx.beginPath();
    ctx.roundRect(-4.8, torsoY + 1.5, 9.6, 8.6, 2);
    ctx.fill();
    ctx.strokeStyle = trimFill;
    ctx.lineWidth = 0.95;
    ctx.stroke();
  } else if (vp.armorStyle === 'royal_plate') {
    // Seljuk "Çahar-Ayna" burnished mirror-plate + gold filigree border!
    const plateGrad = ctx.createLinearGradient(-5, torsoY + 1, 5, torsoY + 11);
    plateGrad.addColorStop(0, '#475569');
    plateGrad.addColorStop(0.45, '#e2e8f0');
    plateGrad.addColorStop(1, '#334155');
    ctx.fillStyle = flash ? '#ffffff' : plateGrad;
    ctx.beginPath();
    ctx.roundRect(-5.2, torsoY + 1.2, 10.4, 9.2, 2.2);
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    // Central circular mirror-boss medallion
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0.4, torsoY + 5.6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Curved steel/gold shoulder pauldrons (Tier 3 veterans & armored Hero)
  if (vp.hasPauldrons) {
    ctx.fillStyle = vp.armorStyle === 'royal_plate' ? '#64748b' : steelMid;
    ctx.strokeStyle = trimFill;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.ellipse(-5.4, torsoY + 2.5, 3.1, 2.6, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(5.4, torsoY + 2.5, 3.1, 2.6, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Belt & Waist Sash
  ctx.fillStyle = trimFill;
  ctx.fillRect(-5.8, torsoY + 9.6, 11.6, 2.3);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.fillRect(-5.8, torsoY + 11.3, 11.6, 0.9);

  /* ==================== 5. HEAD & HISTORICAL HEADGEAR ==================== */
  const headY = -27.5 + riderOffsetY - bob;
  // Mail aventail / neckguard for armored helmets
  if (
    vp.helmetStyle === 'steel_tolga' ||
    vp.helmetStyle === 'royal_tolga' ||
    vp.helmetStyle === 'iron_cap'
  ) {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.ellipse(0.3, headY + 2.2, 5.2, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Face
  ctx.fillStyle = skinFill;
  ctx.beginPath();
  ctx.arc(0.5, headY, 4.3, 0, Math.PI * 2);
  ctx.fill();

  // Flowing helmet plume (drawn behind/top of tolga)
  if (vp.plumeColor) {
    const plumeWave = Math.sin(windT * 2.4) * 2.2;
    ctx.strokeStyle = flash ? '#ffffff' : vp.plumeColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.4, headY - 9.2);
    ctx.quadraticCurveTo(-5.5, headY - 12.5 + plumeWave * 0.4, -9.5, headY - 6.5 + plumeWave);
    ctx.stroke();
  }

  if (vp.helmetStyle === 'felt_cap') {
    // Humble frontier felt cap (Tier 1 Acemi)
    ctx.fillStyle = '#6b4f35';
    ctx.beginPath();
    ctx.arc(0.4, headY - 1.4, 4.7, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#422c1b';
    ctx.fillRect(-4.5, headY - 2.2, 9.8, 1.8);
  } else if (vp.helmetStyle === 'hood') {
    // Wrapped Anatolian wool başlık / archer hood
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.arc(0.2, headY - 0.8, 5.1, Math.PI * 0.88, Math.PI * 2.08);
    ctx.lineTo(-4.8, headY + 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trimFill;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-4.6, headY - 1.5);
    ctx.lineTo(5.0, headY - 1.5);
    ctx.stroke();
  } else if (vp.helmetStyle === 'fur_bork') {
    // Plush dark wolf-fur Turkmen Börk with crown & bronze brooch
    ctx.fillStyle = isHero ? '#7f1d1d' : '#5c281b';
    ctx.beginPath();
    ctx.moveTo(-4.2, headY - 2);
    ctx.quadraticCurveTo(0.5, headY - 9.2, 5.2, headY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#332014';
    ctx.beginPath();
    ctx.roundRect(-5.3, headY - 3.6, 11.6, 3.2, 1.6);
    ctx.fill();
    ctx.fillStyle = trimFill;
    ctx.beginPath();
    ctx.arc(1.2, headY - 2.1, 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (vp.helmetStyle === 'iron_cap') {
    // Riveted iron bowl helmet
    ctx.fillStyle = steelMid;
    ctx.beginPath();
    ctx.arc(0.5, headY - 1.2, 4.9, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = steelDark;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  } else if (vp.helmetStyle === 'steel_tolga') {
    // Tall pointed Anatolian steel tolga with nasal bar
    const hGrad = ctx.createLinearGradient(-4, headY - 9, 5, headY - 1);
    hGrad.addColorStop(0, '#64748b');
    hGrad.addColorStop(0.5, steelLight);
    hGrad.addColorStop(1, '#475569');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.moveTo(-4.8, headY - 1.5);
    ctx.quadraticCurveTo(0.5, headY - 11, 5.6, headY - 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trimFill;
    ctx.lineWidth = 1.0;
    ctx.stroke();
    // Nasal guard
    ctx.strokeStyle = steelLight;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(2.4, headY - 2);
    ctx.lineTo(2.4, headY + 1.4);
    ctx.stroke();
  } else if (vp.helmetStyle === 'royal_tolga') {
    // Gold-inlaid Bey / Veteran Ceremonial Tolga with gilded brow band & finial spike!
    const rGrad = ctx.createLinearGradient(-5, headY - 11, 5, headY - 1);
    rGrad.addColorStop(0, '#64748b');
    rGrad.addColorStop(0.45, '#f8fafc');
    rGrad.addColorStop(1, '#475569');
    ctx.fillStyle = rGrad;
    ctx.beginPath();
    ctx.moveTo(-5.0, headY - 1.6);
    ctx.quadraticCurveTo(0.5, headY - 12.2, 5.8, headY - 1.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Gold brow band
    ctx.fillStyle = '#f5c249';
    ctx.fillRect(-5.1, headY - 3.2, 11, 2.0);
    // Gold finial spike
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0.4, headY - 10.5);
    ctx.lineTo(0.4, headY - 14.2);
    ctx.stroke();
  } else {
    // Dark iron enemy helmet
    ctx.fillStyle = steelDark;
    ctx.beginPath();
    ctx.moveTo(-4.5, headY - 1.5);
    ctx.quadraticCurveTo(0.5, headY - 9, 5.5, headY - 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trimFill;
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }

  /* ==================== 6. EQUIPPED WEAPON & SHIELD ==================== */
  const swingAngle = attackSwing > 0 ? Math.sin(attackSwing * Math.PI) * 1.48 : 0;

  if (ranged) {
    const isEliteBow = vp.weaponStyle === 'bow_elite';
    ctx.save();
    ctx.translate(6.2, -19 + riderOffsetY - bob);
    // Composite Turkish reflex bow
    ctx.strokeStyle = isEliteBow ? '#d97706' : '#854d0e';
    ctx.lineWidth = isEliteBow ? 2.5 : 2.1;
    ctx.beginPath();
    ctx.arc(0, 0, isEliteBow ? 9.8 : 8.8, -Math.PI * 0.43, Math.PI * 0.43);
    ctx.stroke();
    if (isEliteBow) {
      // Gold bow tips
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(2.2, -9.2, 1.5, 0, Math.PI * 2);
      ctx.arc(2.2, 9.2, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Bowstring
    ctx.strokeStyle = '#e7e5e4';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(2, -8.8);
    ctx.lineTo(-3.2 - attackSwing * 3.2, 0);
    ctx.lineTo(2, 8.8);
    ctx.stroke();
    ctx.restore();
  } else {
    // Melee weapon tailored to equipped sword / tier!
    ctx.save();
    ctx.translate(4.2, -18 + riderOffsetY - bob);
    ctx.rotate(-0.55 + swingAngle);

    if (vp.weaponStyle === 'short_sword') {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(7, -4.5, 12, -9);
      ctx.stroke();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-1.8, -1);
      ctx.lineTo(1.8, 1.8);
      ctx.stroke();
    } else if (vp.weaponStyle === 'iron_pala') {
      // Broad curved iron Anatolian Pala
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(9, -5.5, 14.8, -11.5);
      ctx.stroke();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-2.2, -1.2);
      ctx.lineTo(2.2, 2.2);
      ctx.stroke();
    } else if (vp.weaponStyle === 'steel_yatagan') {
      // Gleaming bright curved steel Yatağan
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(10, -6.5, 16.5, -13);
      ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-2.4, -1.2);
      ctx.lineTo(2.4, 2.2);
      ctx.stroke();
    } else {
      // Royal Seljuk Shamshir (long curved gleaming blade with gold hilt & fuller!)
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(11.5, -7.2, 18.8, -14.8);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(1.5, -0.8);
      ctx.quadraticCurveTo(7.5, -4.4, 12.2, -8.8);
      ctx.stroke();
      // Ornate gold crossguard & pommel
      ctx.strokeStyle = '#f5c249';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-2.8, -1.6);
      ctx.lineTo(2.8, 2.6);
      ctx.stroke();
    }

    // Distinct slash arc flash during strike (gold-white for Royal Shamshir!)
    if (attackSwing > 0.25 && attackSwing < 0.85) {
      const isRoyal = vp.weaponStyle === 'royal_shamshir';
      ctx.strokeStyle = isRoyal ? 'rgba(253, 224, 71, 0.9)' : 'rgba(255, 245, 200, 0.78)';
      ctx.lineWidth = isRoyal ? 2.9 : 2.1;
      ctx.beginPath();
      ctx.arc(4, -2, isRoyal ? 19 : 16, -1.25, 0.35);
      ctx.stroke();
    }
    ctx.restore();

    // Shield (Kalkan) — visually scales from humble wood buckler to gilded/royal kalkan!
    if (vp.shieldStyle !== 'none') {
      const rx = shieldWall
        ? vp.shieldStyle === 'wood_buckler'
          ? 4.4
          : 5.6
        : vp.shieldStyle === 'wood_buckler'
          ? 3.4
          : vp.shieldStyle === 'royal_kalkan' || vp.shieldStyle === 'gilded_kalkan'
            ? 4.8
            : 4.1;
      const ry = shieldWall
        ? vp.shieldStyle === 'wood_buckler'
          ? 7.0
          : 9.0
        : vp.shieldStyle === 'wood_buckler'
          ? 5.0
          : vp.shieldStyle === 'royal_kalkan' || vp.shieldStyle === 'gilded_kalkan'
            ? 7.2
            : 6.1;
      const sx = shieldWall ? 9.4 : 5.6;
      const sy = (shieldWall ? -17 : -15) + riderOffsetY - bob;

      if (shieldWall) {
        ctx.save();
        ctx.strokeStyle = isEnemy ? 'rgba(248, 113, 113, 0.55)' : 'rgba(96, 165, 250, 0.8)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(sx + 0.4, sy, ry + 2.2, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = vp.shieldColor;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, shieldWall ? 0.04 : 0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle =
        vp.shieldStyle === 'wood_buckler'
          ? '#a16207'
          : vp.shieldStyle === 'royal_kalkan' || vp.shieldStyle === 'gilded_kalkan'
            ? '#fde047'
            : '#cbd5e1';
      ctx.lineWidth = vp.shieldStyle === 'royal_kalkan' ? 2.0 : 1.5;
      ctx.stroke();

      // Inner shield boss
      ctx.fillStyle =
        vp.shieldStyle === 'royal_kalkan'
          ? '#fde047'
          : vp.shieldStyle === 'wood_buckler'
            ? '#94a3b8'
            : steelLight;
      ctx.beginPath();
      ctx.arc(sx + 0.8, sy, vp.shieldStyle === 'wood_buckler' ? 1.4 : 2.1, 0, Math.PI * 2);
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

/**
 * Calm background vignette: Two Anatolian women cooking over a tripod cauldron
 * with gentle rising steam and rhythmic wooden ladle stirring.
 */
export function drawCookingVignette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  scale = 1.02
) {
  ctx.save();
  ctx.globalAlpha = 0.94;
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft hearth ground shadow & warm cleared dirt patch so vignette reads clearly against painted terrain
  ctx.fillStyle = 'rgba(18, 12, 8, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 42, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm low hearth embers under the cauldron
  const glow = 0.82 + Math.sin(t * 5.2) * 0.16;
  const fg = ctx.createRadialGradient(0, -4, 2, 0, -4, 24 * glow);
  fg.addColorStop(0, 'rgba(255, 205, 85, 0.72)');
  fg.addColorStop(0.55, 'rgba(234, 88, 12, 0.32)');
  fg.addColorStop(1, 'rgba(234, 88, 12, 0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(0, -4, 24 * glow, 0, Math.PI * 2);
  ctx.fill();

  // Small hearth stones
  ctx.fillStyle = '#57534e';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(i * 4.5, 0.5, 3.2, 2.0, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gentle fire tongues
  ctx.fillStyle = 'rgba(251, 146, 60, 0.75)';
  ctx.beginPath();
  ctx.moveTo(-4, -1);
  ctx.quadraticCurveTo(-1, -10 - Math.sin(t * 7) * 1.6, 2, -1);
  ctx.moveTo(0, -1);
  ctx.quadraticCurveTo(3, -9 + Math.cos(t * 6.5) * 1.4, 5, -1);
  ctx.fill();

  // Tripod wooden poles
  ctx.strokeStyle = '#5c3a21';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-13, 1);
  ctx.lineTo(0, -29);
  ctx.lineTo(13, 1);
  ctx.moveTo(0, -29);
  ctx.lineTo(-2, -16);
  ctx.stroke();

  // Black iron cauldron (kara kazan)
  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.ellipse(0, -11, 9.5, 6.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#44403c';
  ctx.fillRect(-9.5, -16.5, 19, 2.4);

  // Soft rising steam wisps (visible, calm drift)
  for (let s = 0; s < 4; s++) {
    const p = (t * 0.38 + s * 0.25) % 1;
    const sx = Math.sin(t * 1.9 + s * 2.1) * 5.2;
    const sy = -18 - p * 28;
    ctx.fillStyle = `rgba(255, 250, 240, ${(1 - p) * 0.42})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2 + p * 5.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Woman 1 (left): stirring the cauldron smoothly with a wooden ladle
  const stir = Math.sin(t * 2.5);
  const bob1 = Math.sin(t * 2.5) * 0.8;
  ctx.save();
  ctx.translate(-22, 0);
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(-4, -3, 3.5, 4);
  ctx.fillRect(1, -3, 3.5, 4);
  ctx.fillStyle = '#8c4a32';
  ctx.beginPath();
  ctx.moveTo(-8, -2);
  ctx.lineTo(-6, -25 - bob1);
  ctx.lineTo(6, -25 - bob1);
  ctx.lineTo(8, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e5cfab';
  ctx.fillRect(-6.5, -15 - bob1, 13, 2.4);
  ctx.fillStyle = '#e5be98';
  ctx.beginPath();
  ctx.arc(0, -30.5 - bob1, 4.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f3ead8';
  ctx.beginPath();
  ctx.arc(0, -31.2 - bob1, 5.3, Math.PI * 0.95, Math.PI * 2.05);
  ctx.lineTo(4.2, -20 - bob1);
  ctx.lineTo(-5.8, -19 - bob1);
  ctx.closePath();
  ctx.fill();
  // Stirring arm + wooden ladle reaching into the pot
  const handX = 11 + stir * 2.4;
  const handY = -19 - bob1 + Math.cos(t * 2.5) * 1.4;
  ctx.strokeStyle = '#8c4a32';
  ctx.lineWidth = 3.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, -21 - bob1);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(handX - 2, handY - 3);
  ctx.lineTo(22 + stir * 2.8, -13);
  ctx.stroke();
  ctx.restore();

  // Woman 2 (right): tending a bread/dough wooden tray (sini)
  const knead = Math.sin(t * 3.1 + 1.2) * 1.4;
  ctx.save();
  ctx.translate(22, 0);
  ctx.scale(-1, 1);
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(-4, -3, 3.5, 4);
  ctx.fillRect(1, -3, 3.5, 4);
  ctx.fillStyle = '#4d5d3b';
  ctx.beginPath();
  ctx.moveTo(-8, -2);
  ctx.lineTo(-6, -24 - knead * 0.4);
  ctx.lineTo(6, -24 - knead * 0.4);
  ctx.lineTo(8, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#dfd2b8';
  ctx.fillRect(-6.5, -14.5, 13, 2.2);
  ctx.fillStyle = '#e5be98';
  ctx.beginPath();
  ctx.arc(0, -29.5 - knead * 0.4, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#efe5d0';
  ctx.beginPath();
  ctx.arc(0, -30.2 - knead * 0.4, 5.2, Math.PI * 0.95, Math.PI * 2.05);
  ctx.lineTo(4.2, -19);
  ctx.lineTo(-5.6, -18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4d5d3b';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(4, -20);
  ctx.lineTo(10, -15 + knead * 0.5);
  ctx.stroke();
  ctx.fillStyle = '#a16207';
  ctx.beginPath();
  ctx.ellipse(12, -14 + knead * 0.4, 6.2, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5e6c8';
  ctx.beginPath();
  ctx.ellipse(12, -15.3 + knead * 0.4, 3.8, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * Calm background vignette: Two soldiers practicing rhythmic sword & shield drills.
 */
export function drawSparringVignette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  scale = 1.02,
  primaryColor = '#991b1b'
) {
  ctx.save();
  ctx.globalAlpha = 0.94;
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft training ground dust ring & shadow under both fighters
  ctx.fillStyle = 'rgba(18, 12, 8, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 36, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(-18, 2, 11, 3.6, 0, 0, Math.PI * 2);
  ctx.ellipse(18, 2, 11, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Smooth alternating drill cycle (~3.4s full cycle: left strikes, pause, right strikes, pause)
  const phase = (t * 0.58) % 2;
  const leftSwing = phase < 0.55 ? Math.sin((phase / 0.55) * Math.PI) : 0;
  const rightSwing = phase >= 1.0 && phase < 1.55 ? Math.sin(((phase - 1.0) / 0.55) * Math.PI) : 0;

  const drawTrainee = (
    tx: number,
    facing: 1 | -1,
    swing: number,
    blocking: number,
    tunic: string
  ) => {
    const lunge = swing * 4.5 - blocking * 1.8;
    const bob = Math.sin(t * 2.8 + tx) * 0.7;
    ctx.save();
    ctx.translate(tx + facing * lunge, 0);
    ctx.scale(facing, 1);

    ctx.fillStyle = '#292524';
    ctx.fillRect(-6, -4, 3.8, 5);
    ctx.fillRect(2.5, -4, 3.8, 5);

    ctx.fillStyle = tunic;
    ctx.beginPath();
    ctx.moveTo(-7.5, -3);
    ctx.lineTo(-6, -26 - bob);
    ctx.lineTo(6, -26 - bob);
    ctx.lineTo(7.5, -3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-6.8, -15 - bob, 13.6, 2.8);

    ctx.fillStyle = '#e5be98';
    ctx.beginPath();
    ctx.arc(0, -31.5 - bob, 4.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(-5.5, -33 - bob);
    ctx.lineTo(0, -40 - bob);
    ctx.lineTo(5.5, -33 - bob);
    ctx.closePath();
    ctx.fill();

    // Sword arm + wooden practice sword (talim kılıcı)
    const swordAngle = -0.9 + swing * 1.55;
    ctx.save();
    ctx.translate(4, -21 - bob);
    ctx.rotate(swordAngle);
    ctx.strokeStyle = tunic;
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    ctx.strokeStyle = '#d6b68a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(22, -2);
    ctx.stroke();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(9, -3.5);
    ctx.lineTo(9, 3.5);
    ctx.stroke();
    ctx.restore();

    // Round wooden buckler shield raised slightly when blocking
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#d6b68a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(7.5 + blocking * 2.5, -17.5 - bob - blocking * 2.2, 4.2, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  };

  drawTrainee(-18, 1, leftSwing, rightSwing, primaryColor);
  drawTrainee(18, -1, rightSwing, leftSwing, '#57534e');

  // Subtle wood-clash dust puff at peak contact (gentle, never flashy)
  const clash = Math.max(
    leftSwing > 0.82 ? (leftSwing - 0.82) / 0.18 : 0,
    rightSwing > 0.82 ? (rightSwing - 0.82) / 0.18 : 0
  );
  if (clash > 0) {
    ctx.fillStyle = `rgba(254, 243, 199, ${clash * 0.55})`;
    ctx.beginPath();
    ctx.arc(0, -21, 3 + clash * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Calm background vignette: Two carpenters / builders working on timber framing
 * (one hammering rhythmically, the other sawing planks on a wooden sawhorse).
 */
export function drawConstructionVignette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  scale = 1.02,
  isActiveProject = false
) {
  ctx.save();
  ctx.globalAlpha = 0.94;
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(18, 12, 8, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 44, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Light wood-frame backdrop posts so the construction site reads unmistakably
  ctx.strokeStyle = isActiveProject ? '#b45309' : '#925224';
  ctx.lineWidth = isActiveProject ? 3.2 : 2.5;
  ctx.beginPath();
  ctx.moveTo(-22, 1);
  ctx.lineTo(-22, isActiveProject ? -48 : -36);
  ctx.moveTo(22, 1);
  ctx.lineTo(22, isActiveProject ? -48 : -36);
  ctx.moveTo(-25, isActiveProject ? -41 : -31);
  ctx.lineTo(25, isActiveProject ? -41 : -31);
  ctx.stroke();

  // Wooden sawhorse workbench
  ctx.strokeStyle = '#784421';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(-18, 1);
  ctx.lineTo(-12, -13);
  ctx.moveTo(-6, 1);
  ctx.lineTo(-12, -13);
  ctx.moveTo(6, 1);
  ctx.lineTo(12, -13);
  ctx.moveTo(18, 1);
  ctx.lineTo(12, -13);
  ctx.stroke();

  // Timber log resting across sawhorse
  ctx.fillStyle = '#c27823';
  ctx.fillRect(-20, -16, 40, 5.2);
  ctx.fillStyle = '#f3dfb9';
  ctx.fillRect(-19, -15.4, 38, 1.8);

  // Worker 1 (left): Hammering rhythmically with wooden mallet
  const hCycle = (t * 0.95) % 1;
  const hammerLift = hCycle < 0.65 ? Math.sin((hCycle / 0.65) * Math.PI * 0.5) : 1 - (hCycle - 0.65) / 0.35;
  const hammerImpact = hCycle > 0.9;

  ctx.save();
  ctx.translate(-24, 0);
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(-4, -3, 3.6, 4.5);
  ctx.fillRect(1, -3, 3.6, 4.5);
  ctx.fillStyle = '#5c4b3b';
  ctx.beginPath();
  ctx.moveTo(-7.5, -2);
  ctx.lineTo(-5.8, -25);
  ctx.lineTo(5.8, -25);
  ctx.lineTo(7.5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.fillRect(-4.5, -18, 9, 13);
  ctx.fillStyle = '#e5be98';
  ctx.beginPath();
  ctx.arc(0, -30.5, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a3525';
  ctx.beginPath();
  ctx.arc(0, -33.2, 5.0, Math.PI, 0);
  ctx.fill();

  const armAngle = -1.1 * hammerLift + 0.35;
  ctx.save();
  ctx.translate(4, -21);
  ctx.rotate(armAngle);
  ctx.strokeStyle = '#5c4b3b';
  ctx.lineWidth = 3.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(10, 0);
  ctx.stroke();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(10, 1);
  ctx.lineTo(16, -6);
  ctx.stroke();
  ctx.fillStyle = '#57534e';
  ctx.fillRect(13.5, -9, 5.2, 3.4);
  ctx.restore();
  ctx.restore();

  if (hammerImpact) {
    ctx.fillStyle = 'rgba(231, 213, 180, 0.52)';
    ctx.beginPath();
    ctx.arc(-8, -17, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Worker 2 (right): Sawing the timber plank back and forth calmly
  const sawSlide = Math.sin(t * 3.6) * 3.8;
  ctx.save();
  ctx.translate(23, 0);
  ctx.scale(-1, 1);
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(-4, -3, 3.6, 4.5);
  ctx.fillRect(1, -3, 3.6, 4.5);
  ctx.fillStyle = '#3f5246';
  ctx.beginPath();
  ctx.moveTo(-7.5, -2);
  ctx.lineTo(-5.8, -24.5);
  ctx.lineTo(5.8, -24.5);
  ctx.lineTo(7.5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d6c39c';
  ctx.fillRect(-6.2, -15, 12.4, 2.4);
  ctx.fillStyle = '#e5be98';
  ctx.beginPath();
  ctx.arc(0, -30, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ede5d5';
  ctx.beginPath();
  ctx.ellipse(0, -33.6, 5.8, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#3f5246';
  ctx.lineWidth = 3.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, -20);
  ctx.lineTo(10 + sawSlide * 0.7, -16 + sawSlide * 0.25);
  ctx.stroke();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(10 + sawSlide * 0.7, -16 + sawSlide * 0.25);
  ctx.lineTo(18 + sawSlide, -12 + sawSlide * 0.35);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

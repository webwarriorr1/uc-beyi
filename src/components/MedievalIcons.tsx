import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
  title?: string;
}

const wrapProps = (size: number, className?: string, title?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  className: `med-icon ${className || ''}`.trim(),
  'aria-hidden': title ? undefined : true,
  role: title ? 'img' : undefined,
});

/** Seljuk stamped gold Akçe coin with 8-point Anatolian star */
export const AkceIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <circle cx="12" cy="12" r="9.5" fill="#f59e0b" stroke="#78350f" strokeWidth="1.6" />
    <circle cx="12" cy="12" r="7" fill="#fbbf24" stroke="#b45309" strokeWidth="1" />
    <path
      d="M12 6.8 L13.4 10.2 L17.1 10.6 L14.2 12.9 L15 16.5 L12 14.6 L9 16.5 L9.8 12.9 L6.9 10.6 L10.6 10.2 Z"
      fill="#fef3c7"
      stroke="#92400e"
      strokeWidth="0.7"
    />
  </svg>
);

/** Anatolian golden wheat ration / Azık */
export const AzikIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M5 16.5 C5 11.2 8.2 7.5 12 7.5 C15.8 7.5 19 11.2 19 16.5 C19 18.4 17.4 19.5 15.2 19.5 L8.8 19.5 C6.6 19.5 5 18.4 5 16.5 Z"
      fill="#d97706"
      stroke="#451a03"
      strokeWidth="1.5"
    />
    <path d="M8.5 10.2 L10.6 13.5 M12 9.2 L13.4 13.2 M15.2 10.6 L16.1 13.5" stroke="#fef3c7" strokeWidth="1.35" strokeLinecap="round" />
    <path d="M6.5 16.8 H17.5" stroke="#92400e" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

/** Seljuk hearth flame / Dirlik (morale & vigor) */
export const DirlikIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M12.4 3 C12.4 3 18.2 7.8 18.2 13.4 C18.2 17.3 15.4 20.5 12 20.5 C8.6 20.5 5.8 17.3 5.8 13.4 C5.8 10.6 7.3 8.2 9.1 6.7 C8.8 8.7 9.9 10.2 11 10.2 C10.4 7.7 11.2 5 12.4 3 Z"
      fill="#f97316"
      stroke="#7c2d12"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M12 11.2 C13.8 12.8 14.8 14.4 14.8 16.1 C14.8 17.9 13.6 19.2 12 19.2 C10.4 19.2 9.2 17.9 9.2 16.1 C9.2 14.5 10.3 12.9 12 11.2 Z"
      fill="#fde047"
    />
  </svg>
);

/** Royal Seljuk Crown / Nam & Rank */
export const NamIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M3.5 17.5 L5.2 7.5 L9.5 11.5 L12 5.5 L14.5 11.5 L18.8 7.5 L20.5 17.5 Z"
      fill="#fbbf24"
      stroke="#78350f"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <rect x="4" y="17.5" width="16" height="2.6" rx="1" fill="#d97706" stroke="#78350f" strokeWidth="1.2" />
    <circle cx="12" cy="14" r="1.4" fill="#dc2626" />
  </svg>
);

/** Anatolian curved Kilij sword — Infantry / Attack / Power */
export const SwordIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M19.6 3.6 C18.5 7.4 15.6 11.6 10.5 15.5 L8.6 13.6 C12.9 9.7 15.9 6.3 19.6 3.6 Z"
      fill="#e2e8f0"
      stroke="#334155"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <path d="M6.6 11.8 L12.2 17.4" stroke="#f59e0b" strokeWidth="2.1" strokeLinecap="round" />
    <path d="M8.6 15.4 L5.2 18.8" stroke="#92400e" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="4.6" cy="19.4" r="1.5" fill="#fbbf24" stroke="#78350f" strokeWidth="0.9" />
  </svg>
);

/** Turkish recurve composite bow & arrow — Archer / Kemankeş */
export const BowIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M7.2 4.2 C13.2 5.2 16.4 8.6 16.4 12 C16.4 15.4 13.2 18.8 7.2 19.8"
      stroke="#d97706"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <line x1="7.5" y1="4.8" x2="7.5" y2="19.2" stroke="#e7dac6" strokeWidth="1.15" />
    <line x1="4.2" y1="12" x2="19.4" y2="12" stroke="#cbd5e1" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M16.8 9.6 L20.4 12 L16.8 14.4 Z" fill="#f8fafc" stroke="#475569" strokeWidth="0.9" />
  </svg>
);

/** Armored Anatolian warhorse silhouette — Cavalry / Mount */
export const HorseIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M6.5 19.8 L7.5 13.5 C7.5 9.8 9.8 6.8 13.2 5.4 L14.4 3.6 L15.8 5.2 C17.5 5.9 19.1 7.6 19.8 9.8 L17.6 11.4 L15.4 10.6 C14.6 12.1 14.4 13.8 15.5 15.4 L16.2 19.8 Z"
      fill="#d97706"
      stroke="#451a03"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M9.4 7.8 C8.5 9.6 8.3 11.7 8.5 13.5" stroke="#fef3c7" strokeWidth="1.2" strokeLinecap="round" />
    <circle cx="15.3" cy="7.6" r="0.9" fill="#fef3c7" />
  </svg>
);

/** Round Seljuk boss shield (Kalkan) — Defense */
export const ShieldIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M12 3.2 L19 6.2 V11.6 C19 16.1 16 19.3 12 20.8 C8 19.3 5 16.1 5 11.6 V6.2 Z"
      fill="#991b1b"
      stroke="#fbbf24"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="11.5" r="2.6" fill="#fbbf24" stroke="#78350f" strokeWidth="1" />
  </svg>
);

/** Timber logs — Kereste */
export const KeresteIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <rect x="3.5" y="13.5" width="17" height="5" rx="2.2" fill="#92400e" stroke="#451a03" strokeWidth="1.3" />
    <rect x="5" y="8" width="15" height="5" rx="2.2" fill="#b45309" stroke="#451a03" strokeWidth="1.3" />
    <circle cx="17.8" cy="10.5" r="1.6" fill="#fde68a" stroke="#78350f" strokeWidth="0.9" />
    <circle cx="18.2" cy="16" r="1.6" fill="#fde68a" stroke="#78350f" strokeWidth="0.9" />
  </svg>
);

/** Forged steel ingot — Demir */
export const DemirIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M4 17 L7 10.5 H17 L20 17 Z"
      fill="#94a3b8"
      stroke="#1e293b"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M7.6 11.6 H16.4 L18.2 15.6 H5.8 Z" fill="#cbd5e1" />
    <path d="M9.5 13 L13 13" stroke="#f8fafc" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

/** Smithy Anvil — Demirci Ocağı */
export const AnvilIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M4 9.5 H17.5 L21 11.2 L17.5 13.8 H15 L16.8 18.5 H7.2 L9 13.8 H6.2 C4.6 13.8 3.6 12.4 4 9.5 Z"
      fill="#94a3b8"
      stroke="#1e293b"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <line x1="7.5" y1="11.2" x2="15.5" y2="11.2" stroke="#f8fafc" strokeWidth="1.1" strokeLinecap="round" />
  </svg>
);

/** Seljuk Fortress Tower — Stronghold / Kale */
export const FortressIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M5 19.5 V8 H7.8 V10.2 H10.5 V8 H13.5 V10.2 H16.2 V8 H19 V19.5 Z"
      fill="#cbd5e1"
      stroke="#334155"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M10 19.5 V14.8 C10 13.6 11 12.8 12 12.8 C13 12.8 14 13.6 14 14.8 V19.5 Z" fill="#451a03" />
    <line x1="12" y1="8" x2="12" y2="3.5" stroke="#fbbf24" strokeWidth="1.4" />
    <path d="M12 3.8 L16.2 5.2 L12 6.8 Z" fill="#dc2626" />
  </svg>
);

/** Bey Otağı Yurt Tent — Oba / Camp */
export const YurtIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <path
      d="M4.5 18.8 V12.5 L12 6.5 L19.5 12.5 V18.8 Z"
      fill="#efe6d2"
      stroke="#78350f"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M4.5 12.5 L12 6.5 L19.5 12.5 Z" fill="#b91c1c" stroke="#78350f" strokeWidth="1.2" />
    <path d="M10 18.8 V14.4 C10 13.4 10.9 12.8 12 12.8 C13.1 12.8 14 13.4 14 14.4 V18.8 Z" fill="#451a03" />
    <line x1="12" y1="6.5" x2="12" y2="3.5" stroke="#fbbf24" strokeWidth="1.5" />
  </svg>
);

/** Uç Beyi Banner / Sancak — Conquests & Flags */
export const BannerIcon: React.FC<IconProps> = ({ size = 14, className, title }) => (
  <svg {...wrapProps(size, className, title)}>
    {title && <title>{title}</title>}
    <line x1="6.5" y1="3.5" x2="6.5" y2="20.5" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
    <path
      d="M6.5 4.8 L18.5 7.4 L15.6 10.2 L18.5 13 L6.5 15.2 Z"
      fill="#dc2626"
      stroke="#fde047"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

/** Helper rendering the crisp medieval unit class icon (Piyade = Sword, Okçu = Bow, Süvari = Horse) */
export const UnitClassIcon: React.FC<{
  kind: 'infantry' | 'archer' | 'cavalry';
  size?: number;
  title?: string;
}> = ({ kind, size = 14, title }) => {
  if (kind === 'archer') return <BowIcon size={size} title={title || 'Okçu'} />;
  if (kind === 'cavalry') return <HorseIcon size={size} title={title || 'Süvari'} />;
  return <SwordIcon size={size} title={title || 'Piyade'} />;
};

import React from 'react';

export interface SushiVariety {
  id: string;
  netaName: string;
  plateColor: string;
  plateRimColor: string;
  plateInnerColor: string;
  plateTextColor: string;
  isPremium?: boolean;
}

export const SUSHI_VARIETIES: SushiVariety[] = [
  {
    id: 'tamago',
    netaName: '玉子',
    plateColor: '#E5B822',
    plateRimColor: '#FEF9C3',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'maguro',
    netaName: 'まぐろ',
    plateColor: '#D6382E',
    plateRimColor: '#FDE8E6',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'salmon',
    netaName: 'サーモン',
    plateColor: '#EB6D36',
    plateRimColor: '#FFF0E8',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'ebi',
    netaName: 'えび',
    plateColor: '#DF587A',
    plateRimColor: '#FCE7F3',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'hamachi',
    netaName: 'はまち',
    plateColor: '#67A843',
    plateRimColor: '#ECFCCB',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'ikura',
    netaName: 'いくら',
    plateColor: '#245885',
    plateRimColor: '#E0EEF8',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'uni',
    netaName: 'うに',
    plateColor: '#C48F14',
    plateRimColor: '#FEF3C7',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
    isPremium: true,
  },
  {
    id: 'ootoro',
    netaName: '大トロ',
    plateColor: '#2A221F',
    plateRimColor: '#E5B85C',
    plateInnerColor: '#FFF9EE',
    plateTextColor: '#F6DCA2',
    isPremium: true,
  },
];

function renderSingleSushiPiece(id: string) {
  switch (id) {
    case 'tamago':
      return (
        <g>
          {/* Shari */}
          <rect x="-19" y="1" width="38" height="14" rx="7" fill="#FAF7EE" stroke="#DDD6C3" strokeWidth="1" />
          {/* Tamagoyaki */}
          <path d="M-21 -7 C-21 -12, 21 -12, 21 -7 L22 4 C22 8, -22 8, -22 4 Z" fill="#F6D13B" stroke="#CA9810" strokeWidth="1" />
          <rect x="-18" y="-9" width="36" height="4" rx="2" fill="#FEF08A" opacity="0.7" />
          {/* Black Nori Belt */}
          <rect x="-5" y="-12" width="10" height="27" rx="1.5" fill="#1C221E" />
          <rect x="-3" y="-10" width="2.5" height="23" rx="1" fill="#37423B" opacity="0.55" />
        </g>
      );
    case 'maguro':
      return (
        <g>
          <rect x="-19" y="1" width="38" height="14" rx="7" fill="#FAF7EE" stroke="#DDD6C3" strokeWidth="1" />
          <path d="M-24 4 C-23 -8, -6 -13, 12 -11 C23 -9, 27 -2, 24 5 C20 9, 4 9, -10 9 C-19 9, -24 8, -24 4 Z" fill="#C92E28" />
          <path d="M-18 -2 C-8 -7, 7 -8, 18 -5" stroke="#EF736E" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          <ellipse cx="-2" cy="-6" rx="8" ry="1.8" fill="#FFFFFF" opacity="0.35" />
        </g>
      );
    case 'salmon':
      return (
        <g>
          <rect x="-19" y="1" width="38" height="14" rx="7" fill="#FAF7EE" stroke="#DDD6C3" strokeWidth="1" />
          <path d="M-24 4 C-23 -8, -6 -13, 12 -11 C23 -9, 27 -2, 24 5 C20 9, 4 9, -10 9 C-19 9, -24 8, -24 4 Z" fill="#F26B36" />
          <path d="M-16 -5 L-9 5 M-5 -7 L2 5 M6 -7 L13 5 M16 -5 L21 3" stroke="#FFE4D6" strokeWidth="2.1" strokeLinecap="round" />
          <ellipse cx="-3" cy="-7" rx="7" ry="1.8" fill="#FFFFFF" opacity="0.32" />
        </g>
      );
    case 'ebi':
      return (
        <g>
          <rect x="-19" y="1" width="37" height="14" rx="7" fill="#FAF7EE" stroke="#DDD6C3" strokeWidth="1" />
          <path d="M-23 4 C-21 -8, -5 -12, 14 -8 C23 -6, 25 4, 18 7 C5 10, -14 9, -23 4 Z" fill="#FB7185" />
          <path d="M-13 -5 C-11 0, -11 4, -13 7 M-2 -7 C0 -1, 0 4, -2 7 M9 -6 C11 -1, 11 3, 9 6" stroke="#FFF1F2" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M19 -1 L31 -8 C33 -4, 30 1, 24 2 Z" fill="#F43F5E" />
          <path d="M19 2 L31 5 C30 9, 25 10, 20 6 Z" fill="#E11D48" />
        </g>
      );
    case 'hamachi':
      return (
        <g>
          <rect x="-19" y="1" width="38" height="14" rx="7" fill="#FAF7EE" stroke="#DDD6C3" strokeWidth="1" />
          <path d="M-24 4 C-23 -8, -5 -13, 14 -10 C24 -8, 27 -1, 23 5 C19 9, 2 9, -12 8 C-20 8, -24 7, -24 4 Z" fill="#FBE5DA" />
          <path d="M-20 3 C-12 -5, 7 -7, 21 -3 C23 1, 20 5, 13 6 C-2 7, -14 6, -20 3 Z" fill="#E39EA5" opacity="0.6" />
          <ellipse cx="0" cy="-6" rx="4" ry="2.2" fill="#4ADE80" />
        </g>
      );
    case 'ikura':
      return (
        <g>
          <path d="M-20 -7 C-20 -11, 20 -11, 20 -7 L19 14 C19 17, -19 17, -19 14 Z" fill="#1B241E" stroke="#0F1410" strokeWidth="1" />
          <ellipse cx="0" cy="-7" rx="19" ry="5" fill="#2A362E" />
          {[
            [-12, -9], [-4, -10], [4, -10], [12, -8],
            [-14, -5], [-6, -6], [2, -6], [10, -5],
            [-9, -2], [0, -2], [8, -2],
          ].map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy} r="4.2" fill="#EA580C" />
              <circle cx={cx} cy={cy} r="3.4" fill="#FB923C" />
              <circle cx={cx - 1.2} cy={cy - 1.2} r="1.2" fill="#FFF7ED" opacity="0.9" />
            </g>
          ))}
        </g>
      );
    case 'uni':
      return (
        <g>
          <path d="M-20 -7 C-20 -11, 20 -11, 20 -7 L19 14 C19 17, -19 17, -19 14 Z" fill="#1B241E" stroke="#0F1410" strokeWidth="1" />
          <path d="M-18 -7 C-17 -15, -6 -18, 0 -16 C6 -18, 17 -15, 18 -7 C15 -3, -15 -3, -18 -7 Z" fill="#F59E0B" />
          <path d="M-14 -10 C-9 -14, -3 -15, 0 -12 C4 -15, 11 -14, 14 -10" fill="#FBBF24" />
          <ellipse cx="-4" cy="-11" rx="6" ry="2.4" fill="#FDE68A" opacity="0.72" />
        </g>
      );
    case 'ootoro':
    default:
      return (
        <g>
          <rect x="-19" y="1" width="38" height="14" rx="7" fill="#FAF7EE" stroke="#DDD6C3" strokeWidth="1" />
          <path d="M-24 4 C-23 -9, -5 -14, 14 -11 C24 -9, 28 -1, 24 5 C19 9, 3 9, -11 9 C-20 9, -24 8, -24 4 Z" fill="#F48FB1" />
          <path d="M-19 0 C-9 -6, 7 -7, 21 -3 M-14 4 C-4 -1, 10 -2, 19 1" stroke="#FCE4EC" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M0 -8 L4 -6 L2 -4 L-2 -6 Z" fill="#FACC15" />
        </g>
      );
  }
}

interface SushiPlateIllustrationProps {
  variety: SushiVariety;
  className?: string;
}

/**
 * 本家寿司打風の「2貫盛り＋色縁皿」イラストSVG
 */
export const SushiPlateIllustration: React.FC<SushiPlateIllustrationProps> = ({
  variety,
  className = 'w-40 h-28',
}) => {
  return (
    <svg
      viewBox="0 0 180 120"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Plate Drop Shadow */}
      <ellipse cx="90" cy="96" rx="76" ry="19" fill="rgba(22, 14, 8, 0.24)" />

      {/* Outer White Ceramic Rim + Colored Sushida Ring */}
      <ellipse cx="90" cy="84" rx="76" ry="25" fill="#E6DFD1" />
      <ellipse cx="90" cy="80" rx="76" ry="24" fill="#FFFFFF" stroke="#D5CCB8" strokeWidth="1.5" />

      {/* Colored Plate Ring */}
      <ellipse
        cx="90"
        cy="79"
        rx="66"
        ry="19.5"
        stroke={variety.plateColor}
        strokeWidth="5"
        opacity="0.92"
      />
      <ellipse
        cx="90"
        cy="79"
        rx="58"
        ry="16.5"
        fill="#FFFDF8"
        stroke="rgba(180,165,140,0.32)"
        strokeWidth="1"
      />

      {/* Sasa Leaf & Gari Garnish */}
      <path d="M36 74 C29 67, 34 57, 50 59 C58 60, 61 69, 53 75 Z" fill="#3B8C52" />
      <path d="M132 76 C136 70, 145 71, 147 77 C144 81, 136 81, 132 76 Z" fill="#FDA4AF" opacity="0.88" />
      <circle cx="40" cy="79" r="3.6" fill="#84CC16" />

      {/* 2 Side-by-side Angled Sushi Pieces (Authentic Sushida Look!) */}
      <g transform="translate(106, 54) rotate(-6) scale(1.05)">
        {renderSingleSushiPiece(variety.id)}
      </g>
      <g transform="translate(74, 65) rotate(-6) scale(1.1)">
        {renderSingleSushiPiece(variety.id)}
      </g>
    </svg>
  );
};

/**
 * 醤油皿SVG（本家画面左下アクセント）
 */
export const SoySauceDishSvg: React.FC<{ className?: string }> = ({ className = 'w-14 h-9' }) => (
  <svg viewBox="0 0 80 46" className={className} fill="none" aria-hidden="true">
    <ellipse cx="40" cy="27" rx="34" ry="13" fill="rgba(0,0,0,0.16)" />
    <ellipse cx="40" cy="24" rx="34" ry="12.5" fill="#FFFFFF" stroke="#D4CBB8" strokeWidth="1.4" />
    <ellipse cx="40" cy="23.5" rx="26" ry="8.5" fill="#F7F4EC" stroke="#E5DEC9" strokeWidth="1" />
    <ellipse cx="40" cy="24" rx="22" ry="6.8" fill="#431407" />
    <ellipse cx="34" cy="22" rx="8" ry="1.8" fill="#9A3412" opacity="0.55" />
  </svg>
);

/**
 * 湯気が出る湯呑み茶碗SVG（本家画面右下アクセント）
 */
export const YunomiTeaCupSvg: React.FC<{ className?: string }> = ({ className = 'w-14 h-16' }) => (
  <svg viewBox="0 0 80 96" className={className} fill="none" aria-hidden="true">
    {/* Rising Steam */}
    <path
      d="M28 24 C24 17, 33 12, 28 5"
      stroke="#FFFFFF"
      strokeWidth="2.4"
      strokeLinecap="round"
      opacity="0.7"
      className="animate-sushi-steam-a"
    />
    <path
      d="M46 22 C50 15, 41 10, 46 3"
      stroke="#FFFFFF"
      strokeWidth="2.4"
      strokeLinecap="round"
      opacity="0.65"
      className="animate-sushi-steam-b"
    />
    {/* Shadow */}
    <ellipse cx="40" cy="84" rx="24" ry="7" fill="rgba(0,0,0,0.2)" />
    {/* Cup Body */}
    <path d="M16 32 L20 79 C21 85, 59 85, 60 79 L64 32 Z" fill="#F4F2F7" stroke="#CBC7D4" strokeWidth="1.5" />
    {/* Blue rim stripe */}
    <path d="M16.5 36 Q40 43 63.5 36" stroke="#3B6E9C" strokeWidth="2.2" fill="none" />
    {/* Rim & Green Tea */}
    <ellipse cx="40" cy="32" rx="24" ry="8.5" fill="#FFFFFF" stroke="#CBC7D4" strokeWidth="1.5" />
    <ellipse cx="40" cy="33" rx="20" ry="6.2" fill="#7D9E3A" />
    <ellipse cx="34" cy="31.5" rx="7" ry="1.8" fill="#B7D271" opacity="0.6" />
  </svg>
);

interface SushiChefIllustrationProps {
  mood: 'idle' | 'happy' | 'miss' | 'celebrate';
  className?: string;
}

export const SushiChefIllustration: React.FC<SushiChefIllustrationProps> = ({
  mood,
  className = 'w-16 h-16',
}) => {
  return (
    <svg
      viewBox="0 0 110 110"
      className={`${className} ${mood === 'happy' || mood === 'celebrate' ? 'animate-sushi-chef' : ''}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="55" cy="58" r="46" fill="#FDE68A" opacity="0.32" />
      <path d="M22 104 C23 80, 35 72, 55 72 C75 72, 87 80, 88 104 Z" fill="#FCF9F2" stroke="#C5B9A5" strokeWidth="2" />
      <path d="M40 73 L55 92 L70 73" stroke="#1E3F5A" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M45 73 L55 86 L65 73" fill="#B83B2A" />
      <rect x="47" y="61" width="16" height="14" rx="5" fill="#F8D2B4" />
      <circle cx="55" cy="45" r="22" fill="#FBDCC2" stroke="#D9A882" strokeWidth="1.5" />
      <circle cx="32" cy="47" r="4.5" fill="#F8D2B4" stroke="#D9A882" strokeWidth="1.2" />
      <circle cx="78" cy="47" r="4.5" fill="#F8D2B4" stroke="#D9A882" strokeWidth="1.2" />
      <path d="M33 39 C33 23, 77 23, 77 39 C70 34, 40 34, 33 39 Z" fill="#27221F" />
      <rect x="31" y="29" width="48" height="9" rx="4.5" fill="#FCF9F2" stroke="#B83B2A" strokeWidth="1.5" />
      <path d="M35 33.5 L75 33.5" stroke="#1E3F5A" strokeWidth="1.8" strokeDasharray="5 3" />
      <circle cx="79" cy="33" r="4.5" fill="#FCF9F2" stroke="#B83B2A" strokeWidth="1.4" />
      <path d="M81 35 L90 42" stroke="#FCF9F2" strokeWidth="3.5" strokeLinecap="round" />
      <ellipse cx="40" cy="52" rx="4.5" ry="2.5" fill="#F472B6" opacity="0.35" />
      <ellipse cx="70" cy="52" rx="4.5" ry="2.5" fill="#F472B6" opacity="0.35" />

      {mood === 'miss' ? (
        <>
          <path d="M40 43 L47 46 L40 49" stroke="#27221F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M70 43 L63 46 L70 49" stroke="#27221F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M73 38 C76 42, 76 46, 73 46 C70 46, 70 42, 73 38 Z" fill="#60A5FA" />
          <path d="M48 58 Q51.5 54 55 58 Q58.5 62 62 58" stroke="#27221F" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : mood === 'happy' || mood === 'celebrate' ? (
        <>
          <path d="M39 47 Q44 41 49 47" stroke="#27221F" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M61 47 Q66 41 71 47" stroke="#27221F" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M38 40 Q44 37 49 40" stroke="#27221F" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M61 40 Q66 37 72 40" stroke="#27221F" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M46 55 Q55 65 64 55 Z" fill="#B83B2A" stroke="#27221F" strokeWidth="1.6" />
          <path d="M50 58 Q55 61 60 58" fill="#F48FB1" />
        </>
      ) : (
        <>
          <circle cx="44" cy="46" r="2.7" fill="#27221F" />
          <circle cx="66" cy="46" r="2.7" fill="#27221F" />
          <circle cx="45" cy="45" r="0.9" fill="#FFFFFF" />
          <circle cx="67" cy="45" r="0.9" fill="#FFFFFF" />
          <path d="M39 40 L49 41.5" stroke="#27221F" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M71 40 L61 41.5" stroke="#27221F" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M47 56 Q55 62 63 56" stroke="#27221F" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {mood === 'celebrate' && (
        <>
          <circle cx="19" cy="68" r="6" fill="#FBDCC2" stroke="#D9A882" strokeWidth="1.5" />
          <circle cx="91" cy="68" r="6" fill="#FBDCC2" stroke="#D9A882" strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
};

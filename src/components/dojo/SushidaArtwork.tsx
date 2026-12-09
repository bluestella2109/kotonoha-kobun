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
    id: 'maguro',
    netaName: 'まぐろ',
    plateColor: '#C83228',
    plateRimColor: '#FDE8E6',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'salmon',
    netaName: 'サーモン',
    plateColor: '#E46432',
    plateRimColor: '#FFF0E8',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'tamago',
    netaName: '玉子',
    plateColor: '#D99B08',
    plateRimColor: '#FEF9C3',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'ebi',
    netaName: 'えび',
    plateColor: '#D95472',
    plateRimColor: '#FCE7F3',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'hamachi',
    netaName: 'はまち',
    plateColor: '#2E7D5B',
    plateRimColor: '#E2F5EC',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'ikura',
    netaName: 'いくら',
    plateColor: '#1E3F5A',
    plateRimColor: '#E0EEF8',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
  },
  {
    id: 'uni',
    netaName: 'うに',
    plateColor: '#B8860B',
    plateRimColor: '#FEF3C7',
    plateInnerColor: '#FFFDF8',
    plateTextColor: '#FFFFFF',
    isPremium: true,
  },
  {
    id: 'ootoro',
    netaName: '特上大トロ',
    plateColor: '#261F1D',
    plateRimColor: '#E5B85C',
    plateInnerColor: '#FFF9EE',
    plateTextColor: '#F6DCA2',
    isPremium: true,
  },
];

interface SushiPlateIllustrationProps {
  variety: SushiVariety;
  className?: string;
}

export const SushiPlateIllustration: React.FC<SushiPlateIllustrationProps> = ({
  variety,
  className = 'w-36 h-28',
}) => {
  return (
    <svg
      viewBox="0 0 140 106"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Plate Drop Shadow on Belt */}
      <ellipse cx="70" cy="86" rx="60" ry="15" fill="rgba(16, 10, 6, 0.34)" />

      {/* Plate Base Rim */}
      <ellipse cx="70" cy="77" rx="59" ry="18.5" fill={variety.plateColor} />
      <ellipse cx="70" cy="74" rx="59" ry="17.5" fill={variety.plateColor} stroke={variety.plateRimColor} strokeWidth="1.8" />

      {/* Decorative Plate Rim Stripes */}
      <ellipse
        cx="70"
        cy="73.5"
        rx="52"
        ry="13.8"
        stroke={variety.plateRimColor}
        strokeWidth="1.5"
        strokeDasharray="6 4"
        opacity="0.78"
      />

      {/* Inner White Ceramic Dish */}
      <ellipse cx="70" cy="73.5" rx="44" ry="11.8" fill={variety.plateInnerColor} />
      <ellipse cx="70" cy="74" rx="39" ry="9.5" stroke="rgba(180,165,140,0.4)" strokeWidth="1" />

      {/* Leaf / Sasabaran Garnish */}
      <path
        d="M33 70 C25 61, 29 50, 45 52 C53 53, 57 62, 50 70 Z"
        fill="#2E7D44"
      />
      <path d="M33 61 L48 62" stroke="#6EE7B7" strokeWidth="1.3" strokeLinecap="round" />

      {/* Pink Gari (Pickled Ginger) & Wasabi Dot */}
      <path d="M96 67 C99 61, 107 62, 108 68 C105 71, 98 71, 96 67 Z" fill="#FDA4AF" opacity="0.88" />
      <circle cx="35" cy="71" r="3.4" fill="#84CC16" stroke="#4D7C0F" strokeWidth="0.6" />

      {/* Sushi Piece Rendering per Variety */}
      {variety.id === 'maguro' && (
        <g>
          {/* Shari (rice) */}
          <rect x="46" y="53" width="48" height="19" rx="9" fill="#FFFDF9" stroke="#E5DEC9" strokeWidth="1" />
          {/* Maguro Nigiri Topping */}
          <path
            d="M39 56 C41 42, 61 36, 83 38 C98 40, 105 49, 102 57 C97 62, 77 62, 60 61 C47 61, 38 60, 39 56 Z"
            fill="#C92A2A"
          />
          <path
            d="M46 49 C58 43, 76 42, 92 45"
            stroke="#EF6B6B"
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path d="M52 54 C67 51, 82 51, 95 53" stroke="#991B1B" strokeWidth="1.3" opacity="0.45" />
          {/* Highlight */}
          <ellipse cx="64" cy="44" rx="10" ry="2.2" fill="#FFFFFF" opacity="0.38" />
        </g>
      )}

      {variety.id === 'salmon' && (
        <g>
          <rect x="46" y="53" width="48" height="19" rx="9" fill="#FFFDF9" stroke="#E5DEC9" strokeWidth="1" />
          <path
            d="M38 56 C40 42, 60 36, 84 38 C99 40, 106 49, 102 57 C96 62, 76 62, 58 61 C45 61, 37 60, 38 56 Z"
            fill="#F46B38"
          />
          {/* White salmon fat marbling stripes */}
          <path d="M47 45 L56 56" stroke="#FFE2D4" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M60 42 L70 57" stroke="#FFE2D4" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M74 42 L84 57" stroke="#FFE2D4" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M88 44 L95 55" stroke="#FFE2D4" strokeWidth="2.3" strokeLinecap="round" />
          <ellipse cx="64" cy="43" rx="9" ry="2" fill="#FFFFFF" opacity="0.35" />
        </g>
      )}

      {variety.id === 'tamago' && (
        <g>
          <rect x="47" y="53" width="46" height="19" rx="8" fill="#FFFDF9" stroke="#E5DEC9" strokeWidth="1" />
          {/* Tamagoyaki brick */}
          <path
            d="M42 44 C42 39, 98 39, 98 44 L99 57 C99 61, 41 61, 41 57 Z"
            fill="#FACC15"
            stroke="#CA8A04"
            strokeWidth="1"
          />
          <rect x="44" y="42" width="52" height="5" rx="2.5" fill="#FEF08A" opacity="0.7" />
          {/* Black Nori Belt */}
          <rect x="64" y="39" width="12" height="33" rx="2" fill="#1F2421" />
          <rect x="66" y="41" width="3" height="28" rx="1" fill="#36413A" opacity="0.6" />
        </g>
      )}

      {variety.id === 'ebi' && (
        <g>
          <rect x="46" y="53" width="46" height="18" rx="8" fill="#FFFDF9" stroke="#E5DEC9" strokeWidth="1" />
          {/* Shrimp Body */}
          <path
            d="M39 55 C42 41, 61 36, 86 41 C98 44, 100 56, 92 59 C76 62, 52 62, 39 55 Z"
            fill="#FB7185"
          />
          {/* White stripes */}
          <path d="M52 44 C54 50, 54 55, 52 59" stroke="#FFF1F2" strokeWidth="3" strokeLinecap="round" />
          <path d="M66 41 C68 48, 68 55, 66 59" stroke="#FFF1F2" strokeWidth="3" strokeLinecap="round" />
          <path d="M80 42 C82 48, 82 54, 79 58" stroke="#FFF1F2" strokeWidth="2.8" strokeLinecap="round" />
          {/* Shrimp Tail Fins */}
          <path d="M94 49 L111 40 C114 45, 111 51, 102 52 Z" fill="#F43F5E" />
          <path d="M94 52 L112 56 C110 61, 104 62, 96 57 Z" fill="#E11D48" />
        </g>
      )}

      {variety.id === 'hamachi' && (
        <g>
          <rect x="46" y="53" width="48" height="19" rx="9" fill="#FFFDF9" stroke="#E5DEC9" strokeWidth="1" />
          <path
            d="M39 56 C41 42, 63 36, 87 39 C100 41, 106 50, 101 57 C95 62, 74 62, 56 61 C45 61, 38 60, 39 56 Z"
            fill="#FCE7DD"
          />
          <path
            d="M42 54 C52 45, 76 42, 99 47 C101 51, 98 56, 90 58 C70 59, 51 58, 42 54 Z"
            fill="#E8B4B8"
            opacity="0.65"
          />
          <path d="M46 47 C62 41, 80 41, 95 45" stroke="#B96870" strokeWidth="2.4" strokeLinecap="round" opacity="0.6" />
          {/* Ginger/Negi Dot */}
          <ellipse cx="70" cy="45" rx="5.5" ry="3" fill="#4ADE80" />
          <ellipse cx="70" cy="44.5" rx="3" ry="1.6" fill="#BBF7D0" />
        </g>
      )}

      {variety.id === 'ikura' && (
        <g>
          {/* Gunkan Nori Cup */}
          <path
            d="M44 43 C44 39, 96 39, 96 43 L94 69 C94 72, 46 72, 46 69 Z"
            fill="#1D2620"
            stroke="#0F1511"
            strokeWidth="1.2"
          />
          <ellipse cx="70" cy="43" rx="25" ry="6.5" fill="#2A362E" />
          {/* Cucumber slice */}
          <path d="M84 40 L94 34 C96 38, 95 43, 89 45 Z" fill="#4ADE80" stroke="#16A34A" strokeWidth="1" />
          {/* Ikura Orange Pearls */}
          {[
            [53, 41], [61, 39], [69, 38], [78, 39], [85, 42],
            [50, 45], [58, 44], [66, 43], [74, 43], [82, 45],
            [55, 48], [63, 47], [71, 47], [79, 47],
          ].map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy} r="5.2" fill="#EA580C" />
              <circle cx={cx} cy={cy} r="4.2" fill="#FB923C" />
              <circle cx={cx - 1.5} cy={cy - 1.5} r="1.4" fill="#FFF7ED" opacity="0.9" />
            </g>
          ))}
        </g>
      )}

      {variety.id === 'uni' && (
        <g>
          {/* Gunkan Nori Cup */}
          <path
            d="M44 44 C44 40, 96 40, 96 44 L94 69 C94 72, 46 72, 46 69 Z"
            fill="#1D2620"
            stroke="#0F1511"
            strokeWidth="1.2"
          />
          {/* Rich Golden Uni Mound */}
          <path
            d="M47 44 C48 34, 62 31, 70 33 C78 31, 92 34, 93 44 C90 48, 50 48, 47 44 Z"
            fill="#F59E0B"
          />
          <path d="M51 41 C56 35, 65 34, 70 38 C76 34, 86 35, 89 41" fill="#FBBF24" />
          <ellipse cx="63" cy="39" rx="8" ry="3.2" fill="#FDE68A" opacity="0.7" />
          <ellipse cx="77" cy="40" rx="7" ry="2.8" fill="#D97706" opacity="0.45" />
          {/* Tiny Shiso */}
          <circle cx="70" cy="34" r="2.2" fill="#84CC16" />
        </g>
      )}

      {variety.id === 'ootoro' && (
        <g>
          {/* Gold Sparkle Aura */}
          <circle cx="34" cy="36" r="2.2" fill="#FACC15" />
          <circle cx="107" cy="37" r="2" fill="#FACC15" />
          <rect x="46" y="53" width="48" height="19" rx="9" fill="#FFFDF9" stroke="#E5DEC9" strokeWidth="1" />
          {/* Marbled Ootoro Topping */}
          <path
            d="M37 56 C39 40, 62 34, 85 37 C100 39, 108 49, 103 57 C97 62, 75 62, 57 61 C44 61, 36 60, 37 56 Z"
            fill="#F48FB1"
          />
          <path
            d="M42 52 C56 44, 76 43, 96 47"
            stroke="#FCE4EC"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M48 56 C62 50, 79 49, 94 53"
            stroke="#FCE4EC"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Gold leaf flake */}
          <path d="M68 41 L73 43 L71 46 L66 44 Z" fill="#FACC15" />
        </g>
      )}

      {/* Plate Price Stamp Tag */}
      <circle cx="96" cy="79" r="9.5" fill={variety.plateRimColor} opacity="0.92" />
      <text
        x="96"
        y="82"
        textAnchor="middle"
        fontSize="7.5"
        fontWeight="800"
        fill={variety.plateColor === '#261F1D' ? '#261F1D' : variety.plateColor}
      >
        百
      </text>
    </svg>
  );
};

interface SushiChefIllustrationProps {
  mood: 'idle' | 'happy' | 'miss' | 'celebrate';
  className?: string;
}

export const SushiChefIllustration: React.FC<SushiChefIllustrationProps> = ({
  mood,
  className = 'w-20 h-20',
}) => {
  return (
    <svg
      viewBox="0 0 110 110"
      className={`${className} ${mood === 'happy' || mood === 'celebrate' ? 'animate-sushi-chef' : ''}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Background Warm Halo */}
      <circle cx="55" cy="58" r="46" fill="#FDE68A" opacity="0.32" />

      {/* Body / White Happi Coat (板前白衣) */}
      <path
        d="M22 104 C23 80, 35 72, 55 72 C75 72, 87 80, 88 104 Z"
        fill="#FCF9F2"
        stroke="#C5B9A5"
        strokeWidth="2"
      />
      {/* Collar V-neck */}
      <path d="M40 73 L55 92 L70 73" stroke="#1E3F5A" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M45 73 L55 86 L65 73" fill="#B83B2A" />

      {/* Neck & Face */}
      <rect x="47" y="61" width="16" height="14" rx="5" fill="#F8D2B4" />
      <circle cx="55" cy="45" r="22" fill="#FBDCC2" stroke="#D9A882" strokeWidth="1.5" />

      {/* Ears */}
      <circle cx="32" cy="47" r="4.5" fill="#F8D2B4" stroke="#D9A882" strokeWidth="1.2" />
      <circle cx="78" cy="47" r="4.5" fill="#F8D2B4" stroke="#D9A882" strokeWidth="1.2" />

      {/* Hair & Hachimaki Headband (ねじり鉢巻) */}
      <path
        d="M33 39 C33 23, 77 23, 77 39 C70 34, 40 34, 33 39 Z"
        fill="#27221F"
      />
      <rect x="31" y="29" width="48" height="9" rx="4.5" fill="#FCF9F2" stroke="#B83B2A" strokeWidth="1.5" />
      <path d="M35 33.5 L75 33.5" stroke="#1E3F5A" strokeWidth="1.8" strokeDasharray="5 3" />
      {/* Headband knot on side */}
      <circle cx="79" cy="33" r="4.5" fill="#FCF9F2" stroke="#B83B2A" strokeWidth="1.4" />
      <path d="M81 35 L90 42" stroke="#FCF9F2" strokeWidth="3.5" strokeLinecap="round" />

      {/* Rosy Cheeks */}
      <ellipse cx="40" cy="52" rx="4.5" ry="2.5" fill="#F472B6" opacity="0.35" />
      <ellipse cx="70" cy="52" rx="4.5" ry="2.5" fill="#F472B6" opacity="0.35" />

      {/* Facial Expressions */}
      {mood === 'miss' ? (
        <>
          {/* Sad/shocked >< eyes */}
          <path d="M40 43 L47 46 L40 49" stroke="#27221F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M70 43 L63 46 L70 49" stroke="#27221F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* Sweat drop */}
          <path d="M73 38 C76 42, 76 46, 73 46 C70 46, 70 42, 73 38 Z" fill="#60A5FA" />
          {/* Wavy worried mouth */}
          <path d="M48 58 Q51.5 54 55 58 Q58.5 62 62 58" stroke="#27221F" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : mood === 'happy' || mood === 'celebrate' ? (
        <>
          {/* Joyful curved eyes */}
          <path d="M39 47 Q44 41 49 47" stroke="#27221F" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M61 47 Q66 41 71 47" stroke="#27221F" strokeWidth="2.6" strokeLinecap="round" />
          {/* Thick smiling brows */}
          <path d="M38 40 Q44 37 49 40" stroke="#27221F" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M61 40 Q66 37 72 40" stroke="#27221F" strokeWidth="2.2" strokeLinecap="round" />
          {/* Big happy mouth */}
          <path d="M46 55 Q55 65 64 55 Z" fill="#B83B2A" stroke="#27221F" strokeWidth="1.6" />
          <path d="M50 58 Q55 61 60 58" fill="#F48FB1" />
        </>
      ) : (
        <>
          {/* Energetic determined eyes */}
          <circle cx="44" cy="46" r="2.7" fill="#27221F" />
          <circle cx="66" cy="46" r="2.7" fill="#27221F" />
          <circle cx="45" cy="45" r="0.9" fill="#FFFFFF" />
          <circle cx="67" cy="45" r="0.9" fill="#FFFFFF" />
          {/* Bold eyebrows */}
          <path d="M39 40 L49 41.5" stroke="#27221F" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M71 40 L61 41.5" stroke="#27221F" strokeWidth="2.6" strokeLinecap="round" />
          {/* Confident grin */}
          <path d="M47 56 Q55 62 63 56" stroke="#27221F" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {/* Raised Hands on Celebrate */}
      {mood === 'celebrate' && (
        <>
          <circle cx="19" cy="68" r="6" fill="#FBDCC2" stroke="#D9A882" strokeWidth="1.5" />
          <circle cx="91" cy="68" r="6" fill="#FBDCC2" stroke="#D9A882" strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
};

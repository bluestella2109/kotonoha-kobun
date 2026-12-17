import React, { useMemo } from 'react';
import { KanbunToken, parseKanbunMarkup } from '../utils/kanbunParser';

export type KanbunGlyphSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface KanbunGlyphTextProps {
  markup: string;
  size?: KanbunGlyphSize;
  /** 赤シートモード時、送り仮名・読み仮名を隠す */
  hideOkurigana?: boolean;
  /** 返点も隠す */
  hideKaeriten?: boolean;
  /** 句点などで複数列に自動分割するか（デフォルト false：訓点を途中で改行・折り返ししない） */
  allowWrap?: boolean;
  className?: string;
}

const SIZE_CONFIG: Record<
  KanbunGlyphSize,
  {
    cellW: string;
    kanjiBoxPx: number;
    okuriStartPx: number;
    okuriCharPx: number;
    furiCharPx: number;
    punctH: string;
    baseText: string;
    okuriText: string;
    okuriLongText: string;
    kaeriText: string;
    furiText: string;
    gapY: string;
    gapCol: string;
    wordGap: string;
    longWordGap: string;
  }
> = {
  xs: {
    cellW: 'w-[2.4rem]',
    kanjiBoxPx: 26,
    okuriStartPx: 19,
    okuriCharPx: 8.5,
    furiCharPx: 7.5,
    punctH: 'h-[0.95rem]',
    baseText: 'text-[14.5px]',
    okuriText: 'text-[8px]',
    okuriLongText: 'text-[7.5px]',
    kaeriText: 'text-[8px]',
    furiText: 'text-[7.5px]',
    gapY: 'gap-[3px]',
    gapCol: 'gap-1.5',
    wordGap: 'mt-1',
    longWordGap: 'mt-1.5',
  },
  sm: {
    cellW: 'w-[2.75rem]',
    kanjiBoxPx: 30,
    okuriStartPx: 22,
    okuriCharPx: 9.5,
    furiCharPx: 8.5,
    punctH: 'h-[1.1rem]',
    baseText: 'text-[17px]',
    okuriText: 'text-[9px]',
    okuriLongText: 'text-[8px]',
    kaeriText: 'text-[9px]',
    furiText: 'text-[8px]',
    gapY: 'gap-1',
    gapCol: 'gap-2',
    wordGap: 'mt-1.5',
    longWordGap: 'mt-2',
  },
  md: {
    cellW: 'w-[3.4rem]',
    kanjiBoxPx: 38,
    okuriStartPx: 28,
    okuriCharPx: 11.5,
    furiCharPx: 9.5,
    punctH: 'h-[1.35rem]',
    baseText: 'text-[21px]',
    okuriText: 'text-[10.5px]',
    okuriLongText: 'text-[9.5px]',
    kaeriText: 'text-[10.5px]',
    furiText: 'text-[9px]',
    gapY: 'gap-1.5',
    gapCol: 'gap-3',
    wordGap: 'mt-2',
    longWordGap: 'mt-2.5',
  },
  lg: {
    cellW: 'w-[4.1rem]',
    kanjiBoxPx: 46,
    okuriStartPx: 34,
    okuriCharPx: 12.5,
    furiCharPx: 10.5,
    punctH: 'h-[1.55rem]',
    baseText: 'text-[25px] sm:text-[27px]',
    okuriText: 'text-[11.5px]',
    okuriLongText: 'text-[10px]',
    kaeriText: 'text-[11.5px]',
    furiText: 'text-[10px]',
    gapY: 'gap-2',
    gapCol: 'gap-3.5',
    wordGap: 'mt-2',
    longWordGap: 'mt-3',
  },
  xl: {
    cellW: 'w-[4.6rem]',
    kanjiBoxPx: 54,
    okuriStartPx: 40,
    okuriCharPx: 13.5,
    furiCharPx: 11,
    punctH: 'h-[1.75rem]',
    baseText: 'text-[29px] sm:text-[33px]',
    okuriText: 'text-[12.5px]',
    okuriLongText: 'text-[11px]',
    kaeriText: 'text-[12.5px]',
    furiText: 'text-[10.5px]',
    gapY: 'gap-2.5',
    gapCol: 'gap-4',
    wordGap: 'mt-2.5',
    longWordGap: 'mt-3.5',
  },
};

function renderKaeritenChars(kaeriten: string) {
  const chars = Array.from(kaeriten);
  return (
    <span className="inline-flex flex-col items-center leading-[0.92] font-mincho font-bold">
      {chars.map((c, idx) => (
        <span key={idx}>{c}</span>
      ))}
    </span>
  );
}

const KanbunTokenBox: React.FC<{
  token: KanbunToken;
  size: KanbunGlyphSize;
  isLongPhrase: boolean;
  hideOkurigana?: boolean;
  hideKaeriten?: boolean;
}> = ({ token, size, isLongPhrase, hideOkurigana = false, hideKaeriten = false }) => {
  const cfg = SIZE_CONFIG[size];
  const wordGapClass = token.gapBefore
    ? isLongPhrase
      ? cfg.longWordGap
      : cfg.wordGap
    : '';

  if (token.isPunctuation) {
    return (
      <div
        className={`relative ${cfg.cellW} ${cfg.punctH} flex items-start justify-end pr-2 select-none shrink-0`}
        style={{ writingMode: 'horizontal-tb' }}
      >
        <span className="font-mincho font-bold text-sm leading-none text-[#1F1B18] dark:text-[#F4EFE6]">
          {token.base}
        </span>
      </div>
    );
  }

  const okuriLen = token.okurigana ? Array.from(token.okurigana).length : 0;
  const furiLen = token.furigana ? Array.from(token.furigana).length : 0;
  const kaeriLen = token.kaeriten ? Array.from(token.kaeriten).length : 0;

  // 送り仮名は常に「上揃え」で対象漢字の右下から下向きに伸ばす。
  // 振り仮名が長い場合はその下から始まるよう開始位置をずらす。
  const furiReservePx = furiLen > 0 ? furiLen * cfg.furiCharPx + 4 : 0;
  const okuriTopPx = Math.max(cfg.okuriStartPx, furiReservePx);
  const okuriBottomPx = okuriLen > 0 ? okuriTopPx + okuriLen * cfg.okuriCharPx + 4 : 0;
  const kaeriBottomPx = kaeriLen > 1 ? cfg.kanjiBoxPx + (kaeriLen - 1) * 8 : cfg.kanjiBoxPx;
  const totalTokenMinH = Math.max(cfg.kanjiBoxPx, okuriBottomPx, kaeriBottomPx);

  return (
    <div
      className={`relative ${cfg.cellW} ${wordGapClass} flex flex-col items-center justify-start shrink-0`}
      style={{ writingMode: 'horizontal-tb', minHeight: `${totalTokenMinH}px` }}
    >
      {/* 上部漢字枠（高さ固定：漢字・右上振り仮名・左下返点を配置） */}
      <div
        className="relative w-full flex items-center justify-center shrink-0"
        style={{ height: `${cfg.kanjiBoxPx}px` }}
      >
        {/* 振り仮名：対象文字の右上（上揃え） */}
        {token.furigana && !hideOkurigana && (
          <span
            className={`absolute top-0 right-0.5 ${cfg.furiText} font-sans font-semibold text-[#5C544B] dark:text-[#C2B8AA] leading-[0.95] pointer-events-none select-none whitespace-nowrap`}
            style={{ writingMode: 'vertical-rl', textOrientation: 'upright' }}
          >
            {token.furigana}
          </span>
        )}

        {/* 白文（本文）漢字 */}
        <span
          className={`font-mincho font-bold leading-none ${cfg.baseText} ${
            token.isPlaceholder
              ? 'text-[#1E3F5A] dark:text-[#93C5FD]'
              : 'text-[#1F1B18] dark:text-[#F4EFE6]'
          }`}
          style={
            token.base === '〜' || token.base === '～'
              ? { writingMode: 'vertical-rl', textOrientation: 'mixed' }
              : undefined
          }
        >
          {token.base}
        </span>

        {/* 返点：対象文字の左下 */}
        {token.kaeriten && !hideKaeriten && (
          <span
            aria-label={`返点 ${token.kaeriten}`}
            className={`absolute bottom-0 left-1 ${cfg.kaeriText} text-[#1E3F5A] dark:text-[#93C5FD] select-none pointer-events-none`}
          >
            {renderKaeritenChars(token.kaeriten)}
          </span>
        )}
      </div>

      {/* 送り仮名：対象文字の右下から上揃えで下方へ配置（文字数に応じて白文側の間隔を自動拡張） */}
      {token.okurigana && (
        <span
          aria-label={`送り仮名 ${token.okurigana}`}
          className={`absolute right-0.5 ${
            okuriLen >= 4 ? cfg.okuriLongText : cfg.okuriText
          } font-bold leading-[1.02] tracking-tight transition-opacity select-none whitespace-nowrap ${
            hideOkurigana
              ? 'opacity-0'
              : 'text-[#B83B2A] dark:text-[#FCA5A5]'
          }`}
          style={{
            top: `${okuriTopPx}px`,
            writingMode: 'vertical-rl',
            textOrientation: 'upright',
          }}
        >
          {token.okurigana}
        </span>
      )}
    </div>
  );
};

export const KanbunGlyphText: React.FC<KanbunGlyphTextProps> = ({
  markup,
  size = 'md',
  hideOkurigana = false,
  hideKaeriten = false,
  allowWrap = false,
  className = '',
}) => {
  const cfg = SIZE_CONFIG[size];

  // Keep each kunten phrase in a single continuous vertical column (never break mid-phrase unless explicit \n or ｜ is specified)
  const columns = useMemo(() => {
    const rawCols = (markup || '')
      .split(/\n|｜/)
      .map(s => s.trim())
      .filter(Boolean);

    if (rawCols.length > 1) {
      return rawCols.map(c => parseKanbunMarkup(c));
    }

    const tokens = parseKanbunMarkup(markup);
    if (!allowWrap) return [tokens];

    const groups: KanbunToken[][] = [];
    let current: KanbunToken[] = [];
    for (const tk of tokens) {
      current.push(tk);
      if (tk.base === '。' && current.length > 0) {
        groups.push(current);
        current = [];
      }
    }
    if (current.length > 0) groups.push(current);
    return groups.length > 0 ? groups : [[]];
  }, [markup, allowWrap]);

  return (
    <div
      className={`inline-flex flex-row-reverse items-start justify-center flex-nowrap whitespace-nowrap ${cfg.gapCol} ${className}`}
      style={{ direction: 'ltr' }}
    >
      {columns.map((colTokens, colIdx) => {
        const isLongPhrase = colTokens.length >= 4;
        return (
          <div key={colIdx} className={`flex flex-col items-center shrink-0 ${cfg.gapY}`}>
            {colTokens.map((tk, idx) => (
              <KanbunTokenBox
                key={`${colIdx}-${idx}-${tk.base}`}
                token={tk}
                size={size}
                isLongPhrase={isLongPhrase}
                hideOkurigana={hideOkurigana}
                hideKaeriten={hideKaeriten}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
};

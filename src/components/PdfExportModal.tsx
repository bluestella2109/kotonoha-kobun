import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, X } from 'lucide-react';
import { WordItem } from '../types';
import { HyakuninPoem } from '../data/hyakuninIsshuData';
import { JodoshiEntry } from '../data/jodoshiData';
import { KanbunPatternEntry, OkijiEntry } from '../data/kanbunData';
import { CONJUGATION_ROWS } from './JodoshiSharedViews';
import { KanbunGlyphText } from './KanbunGlyphText';
import { formatMeaningsPlain, parseMeaningEntries, stripMeaningMarkers } from '../utils/meaning';

export type PdfExportKind = 'wordbook' | 'hyakunin' | 'jodoshi' | 'kanbun';

export type PdfExportModalProps = {
  open: boolean;
  onClose: () => void;
} & (
  | {
      kind: 'wordbook';
      filteredWords: WordItem[];
      allWords: WordItem[];
      filterSummary?: string;
    }
  | {
      kind: 'hyakunin';
      filteredPoems: HyakuninPoem[];
      allPoems: HyakuninPoem[];
      filterSummary?: string;
    }
  | {
      kind: 'jodoshi';
      filteredEntries: JodoshiEntry[];
      allEntries: JodoshiEntry[];
      filterSummary?: string;
    }
  | {
      kind: 'kanbun';
      tab: 'patterns' | 'okiji';
      filteredPatterns: KanbunPatternEntry[];
      allPatterns: KanbunPatternEntry[];
      okijiList: OkijiEntry[];
      filterSummary?: string;
    }
);

function getTodayLabel(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getWordSummaryText(word: WordItem): string {
  const entries =
    word.meanings && word.meanings.length > 0
      ? word.meanings
      : parseMeaningEntries(word.meaning || '');
  return formatMeaningsPlain(entries) || stripMeaningMarkers(word.meaning || '') || '—';
}

export const PdfExportModal: React.FC<PdfExportModalProps> = props => {
  const { open, onClose, kind } = props;

  // Shared print options
  const [scope, setScope] = useState<'filtered' | 'all'>('filtered');
  const [hideAnswers, setHideAnswers] = useState(false);

  // Wordbook options
  const [showPos, setShowPos] = useState(true);
  const [showNotes, setShowNotes] = useState(false);

  // Hyakunin options
  const [highlightKimariji, setHighlightKimariji] = useState(true);
  const [showPoemMeta, setShowPoemMeta] = useState(true);

  // Jodoshi options
  const [showConjTable, setShowConjTable] = useState(true);
  const [showJodoshiExamples, setShowJodoshiExamples] = useState(true);
  const [showJodoshiTips, setShowJodoshiTips] = useState(true);

  // Kanbun options
  const [kanbunSection, setKanbunSection] = useState<'patterns' | 'okiji'>(
    kind === 'kanbun' ? props.tab : 'patterns'
  );
  const [showKanbunExamples, setShowKanbunExamples] = useState(true);

  useEffect(() => {
    if (open && kind === 'kanbun') {
      setKanbunSection(props.tab);
    }
  }, [open, kind]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const today = useMemo(() => getTodayLabel(), []);

  const titleText = useMemo(() => {
    if (kind === 'wordbook') return hideAnswers ? '古文単語帳 確認テスト' : '古文単語帳 一覧';
    if (kind === 'hyakunin') return hideAnswers ? '小倉百人一首 確認テスト' : '小倉百人一首 一覧';
    if (kind === 'jodoshi') return hideAnswers ? '古文助動詞 確認シート' : '古文助動詞 整理シート';
    if (kanbunSection === 'okiji') return hideAnswers ? '漢文 置き字 確認シート' : '漢文 置き字 一覧';
    return hideAnswers ? '漢文 重要句法 確認シート' : '漢文 重要句法 一覧';
  }, [kind, hideAnswers, kanbunSection]);

  const selectedWords =
    kind === 'wordbook' ? (scope === 'all' ? props.allWords : props.filteredWords) : [];
  const selectedPoems =
    kind === 'hyakunin' ? (scope === 'all' ? props.allPoems : props.filteredPoems) : [];
  const selectedJodoshi =
    kind === 'jodoshi' ? (scope === 'all' ? props.allEntries : props.filteredEntries) : [];
  const selectedPatterns =
    kind === 'kanbun' ? (scope === 'all' ? props.allPatterns : props.filteredPatterns) : [];
  const selectedOkiji = kind === 'kanbun' ? props.okijiList : [];

  const totalCount = useMemo(() => {
    if (kind === 'wordbook') return selectedWords.length;
    if (kind === 'hyakunin') return selectedPoems.length;
    if (kind === 'jodoshi') return selectedJodoshi.length;
    return kanbunSection === 'okiji' ? selectedOkiji.length : selectedPatterns.length;
  }, [
    kind,
    selectedWords.length,
    selectedPoems.length,
    selectedJodoshi.length,
    selectedPatterns.length,
    selectedOkiji.length,
    kanbunSection,
  ]);

  const unitLabel = useMemo(() => {
    if (kind === 'wordbook') return '語';
    if (kind === 'hyakunin') return '首';
    if (kind === 'jodoshi') return '語';
    return kanbunSection === 'okiji' ? '字' : '句法';
  }, [kind, kanbunSection]);

  const scopeHint = useMemo(() => {
    if (kind === 'kanbun' && kanbunSection === 'okiji') return 'すべての置き字';
    if (scope === 'all') return '全件';
    if (props.kind === 'wordbook' && props.filterSummary) return props.filterSummary;
    if (props.kind === 'hyakunin' && props.filterSummary) return props.filterSummary;
    if (props.kind === 'jodoshi' && props.filterSummary) return props.filterSummary;
    if (props.kind === 'kanbun' && props.filterSummary) return props.filterSummary;
    return '表示中の絞り込み';
  }, [kind, kanbunSection, scope, props]);

  const handlePrintPdf = () => {
    const prevTitle = document.title;
    const safeTitle = `ことのは時計_${titleText.replace(/\s+/g, '_')}_${today}`;
    document.title = safeTitle;
    document.body.setAttribute('data-printing-pdf', 'true');

    const cleanup = () => {
      document.title = prevTitle;
      document.body.removeAttribute('data-printing-pdf');
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    // Allow React portal flush & styles to settle before printing
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        try {
          window.print();
        } finally {
          window.setTimeout(cleanup, 1200);
        }
      }, 60);
    });
  };

  if (!open) return null;

  const sheetContent = (
    <div className="wa-pdf-sheet bg-white text-[#1F1918] font-sans leading-normal">
      {/* Document Header */}
      <div className="border-b-2 border-[#9E4B54] pb-2.5 mb-3.5 flex items-end justify-between gap-4">
        <div>
          <div className="text-[9.5px] font-bold tracking-[0.2em] text-[#9E4B54]">
            ことのは時計 · 学習プリント
          </div>
          <h1 className="font-mincho text-[20px] font-bold text-[#1F1918] mt-0.5 leading-tight">
            {titleText}
          </h1>
        </div>
        <div className="text-right text-[10px] text-[#5C4B44] leading-snug shrink-0">
          <div>
            対象：{scopeHint}（{totalCount}
            {unitLabel}）
          </div>
          <div>出力日：{today}</div>
        </div>
      </div>

      {/* Body Content by Kind */}
      {kind === 'wordbook' && (
        <table className="w-full border-collapse text-[10.5px]">
          <thead>
            <tr className="bg-[#F4ECE1] text-[#2A2020]">
              <th className="border border-[#CFC2B6] px-2 py-1.5 text-center w-10 font-bold">No.</th>
              <th className="border border-[#CFC2B6] px-2 py-1.5 text-left w-[24%] font-bold">
                古語・漢字
              </th>
              {showPos && (
                <th className="border border-[#CFC2B6] px-2 py-1.5 text-left w-[16%] font-bold">
                  品詞・活用
                </th>
              )}
              <th className="border border-[#CFC2B6] px-2 py-1.5 text-left font-bold">
                {hideAnswers ? '意味（記入欄）' : '意味'}
              </th>
              {showNotes && !hideAnswers && (
                <th className="border border-[#CFC2B6] px-2 py-1.5 text-left w-[22%] font-bold">
                  覚え方・備考
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {selectedWords.map((w, idx) => (
              <tr
                key={w.id}
                className={`pdf-break-avoid ${idx % 2 === 1 ? 'bg-[#FCF9F4]' : 'bg-white'}`}
              >
                <td className="border border-[#D8CDC2] px-1.5 py-1.5 text-center font-mono text-[9.5px] text-[#665553] align-top">
                  {w.id}
                </td>
                <td className="border border-[#D8CDC2] px-2 py-1.5 align-top">
                  <div className="font-mincho font-bold text-[12px] text-[#1F1918]">{w.word}</div>
                  {w.kanji && (
                    <div className="text-[9.5px] text-[#665553] mt-0.5">（{w.kanji}）</div>
                  )}
                </td>
                {showPos && (
                  <td className="border border-[#D8CDC2] px-2 py-1.5 text-[9.5px] text-[#554743] align-top">
                    <div>{w.partOfSpeech || '—'}</div>
                    {w.conjugation && <div className="text-[#786862]">{w.conjugation}</div>}
                  </td>
                )}
                <td className="border border-[#D8CDC2] px-2 py-1.5 align-top leading-snug">
                  {hideAnswers ? (
                    <div className="h-6 border-b border-dashed border-[#B8ABA0]" />
                  ) : (
                    <span>{getWordSummaryText(w)}</span>
                  )}
                </td>
                {showNotes && !hideAnswers && (
                  <td className="border border-[#D8CDC2] px-2 py-1.5 text-[9.5px] text-[#554743] align-top leading-snug">
                    {w.notes || '—'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {kind === 'hyakunin' && (
        <div className="grid grid-cols-2 gap-2.5">
          {selectedPoems.map(poem => (
            <div
              key={poem.id}
              className="pdf-break-avoid border border-[#CFC2B6] rounded-md p-2.5 bg-white flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#EAE0D7] pb-1">
                <span className="font-mono text-[9.5px] font-bold text-[#9E4B54]">
                  第{poem.id}首
                  {showPoemMeta && poem.seasonTag ? ` · ${poem.seasonTag}` : ''}
                </span>
                {showPoemMeta && (
                  <span className="text-[9.5px] text-[#554743] font-medium truncate">
                    {poem.author}
                  </span>
                )}
              </div>

              <div className="font-mincho text-[12px] font-bold leading-snug text-[#1F1918]">
                <div>
                  {highlightKimariji && poem.kimariji ? (
                    <>
                      <span className="text-[#9E4B54] underline decoration-[#9E4B54]/60 underline-offset-2">
                        {poem.kamiNoKu.slice(0, poem.kimariji.length)}
                      </span>
                      {poem.kamiNoKu.slice(poem.kimariji.length)}
                    </>
                  ) : (
                    poem.kamiNoKu
                  )}
                </div>
                <div className="mt-1 pl-3">
                  {hideAnswers ? (
                    <div className="h-5 border-b border-dashed border-[#B8ABA0]" />
                  ) : (
                    <span>{poem.shimoNoKu}</span>
                  )}
                </div>
              </div>

              {showPoemMeta && (
                <div className="text-[9px] text-[#665553]">
                  決まり字：
                  <strong className="text-[#9E4B54] font-mono">「{poem.kimariji}」</strong>
                </div>
              )}

              <div className="text-[9.5px] text-[#4A3B36] leading-snug border-t border-dotted border-[#DED2C8] pt-1">
                {hideAnswers ? (
                  <div className="space-y-1 pt-1">
                    <div className="text-[8.5px] text-[#786862]">現代語訳：</div>
                    <div className="h-4 border-b border-dashed border-[#B8ABA0]" />
                  </div>
                ) : (
                  <span>
                    <strong className="text-[#72323A]">訳：</strong>
                    {poem.modernTranslation}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {kind === 'jodoshi' && (
        <div className="space-y-3">
          {selectedJodoshi.map(entry => (
            <div
              key={entry.id}
              className="pdf-break-avoid border border-[#CFC2B6] rounded-md overflow-hidden bg-white"
            >
              <div className="bg-[#F4ECE1] border-b border-[#CFC2B6] px-3 py-1.5 flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="font-mono text-[9.5px] text-[#665553]">No.{entry.id}</span>
                  <span className="font-mincho text-[15px] font-bold text-[#9E4B54]">
                    {entry.word}
                  </span>
                  <span className="text-[9.5px] font-bold text-[#2A2020]">
                    [{entry.connectionGroup}接続]
                  </span>
                  <span className="text-[9.5px] text-[#554743]">{entry.conjugationType}</span>
                </div>
                <span className="text-[9px] text-[#554743]">{entry.connectionDetail}</span>
              </div>

              <div className="p-2.5 space-y-2 text-[10px]">
                {showConjTable && (
                  <table className="w-full border-collapse text-center text-[9.5px]">
                    <thead>
                      <tr className="bg-[#FAF5EE] text-[#554743]">
                        {CONJUGATION_ROWS.map(r => (
                          <th key={r.key} className="border border-[#DED2C8] py-1 font-bold">
                            {r.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        {CONJUGATION_ROWS.map(r => (
                          <td
                            key={r.key}
                            className="border border-[#DED2C8] py-1 px-1 font-mincho font-semibold text-[#1F1918]"
                          >
                            {hideAnswers ? (
                              <span className="inline-block w-8 h-3.5" />
                            ) : (
                              entry.conjugations[r.key]
                            )}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                )}

                <div>
                  <div className="text-[9px] font-bold text-[#72323A] mb-0.5">主な意味</div>
                  {hideAnswers ? (
                    <div className="h-6 border-b border-dashed border-[#B8ABA0]" />
                  ) : (
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 leading-snug">
                      {entry.meanings.map((m, i) => (
                        <span key={i}>
                          <strong className={m.isBold ? 'text-[#9E4B54]' : 'text-[#2A2020]'}>
                            {i + 1}.{m.label}
                          </strong>
                          {m.gloss && (
                            <span className="text-[#554743]">（{m.gloss}）</span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {showJodoshiTips && !hideAnswers && (entry.mnemonic || entry.identificationTip) && (
                  <div className="grid grid-cols-1 gap-0.5 text-[9px] text-[#4A3B36] bg-[#FCF9F4] border border-[#EAE0D7] rounded px-2 py-1">
                    {entry.mnemonic && (
                      <div>
                        <strong className="text-[#7A5324]">覚え方：</strong>
                        {entry.mnemonic}
                      </div>
                    )}
                    {entry.identificationTip && (
                      <div>
                        <strong className="text-[#3F6351]">見分け方：</strong>
                        {entry.identificationTip}
                      </div>
                    )}
                  </div>
                )}

                {showJodoshiExamples && entry.examples.length > 0 && (
                  <div className="space-y-1 border-t border-dotted border-[#DED2C8] pt-1.5">
                    {entry.examples.slice(0, 2).map((ex, ei) => (
                      <div key={ex.id} className="text-[9.5px] leading-snug">
                        <span className="font-mincho font-bold text-[#1F1918]">
                          例{ei + 1}. {ex.sentence}
                        </span>
                        {!hideAnswers && (
                          <span className="text-[#554743] ml-2">
                            — {ex.translation}
                            <span className="text-[#9E4B54] font-semibold ml-1">
                              [{ex.contextMeaning}・{ex.conjugationForm}]
                            </span>
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {kind === 'kanbun' && kanbunSection === 'patterns' && (
        <div className="grid grid-cols-2 gap-2.5">
          {selectedPatterns.map(item => (
            <div
              key={item.id}
              className="pdf-break-avoid border border-[#CFC2B6] rounded-md p-2.5 bg-white flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#EAE0D7] pb-1">
                <span className="text-[9.5px] font-bold text-[#9E4B54]">
                  #{item.id} · {item.category}
                </span>
                {item.altNote && (
                  <span className="text-[9px] text-[#665553]">{item.altNote}</span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="bg-[#FAF5EE] border border-[#E5DAD0] rounded px-2 py-1.5 shrink-0 flex items-center justify-center min-w-[68px]">
                  <KanbunGlyphText
                    markup={item.patternMarkup}
                    size="xs"
                    hideOkurigana={hideAnswers}
                    allowWrap={false}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div>
                    <div className="text-[8.5px] font-bold text-[#665553]">読み方</div>
                    {hideAnswers ? (
                      <div className="h-4 border-b border-dashed border-[#B8ABA0]" />
                    ) : (
                      <div className="font-mincho text-[11px] font-bold text-[#9E4B54] leading-snug">
                        {item.reading}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-[8.5px] font-bold text-[#665553]">意味</div>
                    {hideAnswers ? (
                      <div className="h-4 border-b border-dashed border-[#B8ABA0]" />
                    ) : (
                      <div className="text-[9.5px] text-[#1F1918] leading-snug">
                        {item.meanings.join(' ／ ')}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {showKanbunExamples && !hideAnswers && (item.exampleReading || item.tip) && (
                <div className="border-t border-dotted border-[#DED2C8] pt-1 text-[9px] text-[#4A3B36] space-y-0.5 leading-snug">
                  {item.exampleReading && (
                    <div>
                      <strong className="text-[#3F6351]">例：</strong>
                      {item.exampleReading}
                    </div>
                  )}
                  {item.exampleTranslation && (
                    <div className="text-[#665553]">{item.exampleTranslation}</div>
                  )}
                  {item.tip && (
                    <div>
                      <strong className="text-[#7A5324]">要点：</strong>
                      {item.tip}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {kind === 'kanbun' && kanbunSection === 'okiji' && (
        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr className="bg-[#F4ECE1] text-[#2A2020]">
              <th className="border border-[#CFC2B6] px-2 py-1.5 text-center w-14 font-bold">
                置き字
              </th>
              <th className="border border-[#CFC2B6] px-2 py-1.5 text-left w-[24%] font-bold">
                働き・訓読ルール
              </th>
              <th className="border border-[#CFC2B6] px-2 py-1.5 text-center w-[20%] font-bold">
                例文（訓点）
              </th>
              <th className="border border-[#CFC2B6] px-2 py-1.5 text-left font-bold">
                {hideAnswers ? '書き下し・訳（記入欄）' : '書き下し・訳・識別'}
              </th>
            </tr>
          </thead>
          <tbody>
            {selectedOkiji.map((entry, idx) => (
              <tr
                key={entry.id}
                className={`pdf-break-avoid ${idx % 2 === 1 ? 'bg-[#FCF9F4]' : 'bg-white'}`}
              >
                <td className="border border-[#D8CDC2] px-2 py-2 text-center align-middle">
                  <div className="font-mincho text-[18px] font-bold text-[#9E4B54]">
                    {entry.kanji.replace('（参考）', '')}
                  </div>
                  <div className="text-[8.5px] text-[#665553]">{entry.roleBadge}</div>
                </td>
                <td className="border border-[#D8CDC2] px-2 py-2 align-top leading-snug">
                  {hideAnswers ? (
                    <div className="h-8 border-b border-dashed border-[#B8ABA0]" />
                  ) : (
                    entry.readingRule
                  )}
                </td>
                <td className="border border-[#D8CDC2] px-2 py-2 text-center align-middle bg-[#FAF5EE]/60">
                  <KanbunGlyphText
                    markup={entry.exampleMarkup}
                    size="xs"
                    hideOkurigana={hideAnswers}
                    allowWrap={false}
                  />
                </td>
                <td className="border border-[#D8CDC2] px-2 py-2 align-top space-y-1 leading-snug">
                  {hideAnswers ? (
                    <div className="space-y-2 pt-1">
                      <div className="h-4 border-b border-dashed border-[#B8ABA0]" />
                      <div className="h-4 border-b border-dashed border-[#B8ABA0]" />
                    </div>
                  ) : (
                    <>
                      <div className="font-mincho font-bold text-[#1F1918]">
                        {entry.exampleReading}
                      </div>
                      <div className="text-[#4A3B36]">{entry.translation}</div>
                      <div className="text-[9px] text-[#665553]">
                        <strong className="text-[#7A5324]">識別：</strong>
                        {entry.cautionNote}
                      </div>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Subtle Footer */}
      <div className="mt-4 pt-2 border-t border-[#E5DAD0] flex items-center justify-between text-[8.5px] text-[#786862]">
        <span>ことのは時計 — 古典学習シート</span>
        <span>{titleText}</span>
      </div>
    </div>
  );

  return (
    <>
      {/* Dedicated Print Root mounted directly on document.body */}
      {createPortal(
        <div id="wa-pdf-print-root" aria-hidden="true">
          {sheetContent}
        </div>,
        document.body
      )}

      {/* On-screen Interactive PDF Preview Modal */}
      {createPortal(
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-2 sm:p-5 bg-[#1B1515]/70 backdrop-blur-xs"
          onClick={onClose}
        >
          <div
            className="w-full max-w-5xl h-[92dvh] rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] shadow-2xl flex flex-col overflow-hidden animate-wa-rise"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-[var(--wa-border)] bg-[var(--wa-surface)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--wa-season-accent)] text-[#FDFBF6] flex items-center justify-center shrink-0">
                  <FileDown className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-mincho text-base sm:text-lg font-bold text-[var(--wa-ink)] truncate">
                    PDF出力・印刷プレビュー
                  </h2>
                  <p className="text-[11px] text-[var(--wa-ink-muted)] truncate">
                    送信先で「PDFに保存」を選ぶと、A4サイズのPDFファイルとして保存できます。
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  disabled={totalCount === 0}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] disabled:opacity-45 text-[#FDFBF6] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  <span>PDFとして保存 / 印刷</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="閉じる"
                  className="min-h-[38px] min-w-[38px] rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Option Strip */}
            <div className="shrink-0 px-4 sm:px-6 py-2.5 border-b border-[var(--wa-border-subtle)] bg-[var(--wa-surface-alt)] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              {kind === 'kanbun' && (
                <div className="inline-flex p-0.5 rounded-lg bg-[var(--wa-surface)] border border-[var(--wa-border)]">
                  <button
                    type="button"
                    onClick={() => setKanbunSection('patterns')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      kanbunSection === 'patterns'
                        ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6]'
                        : 'text-[var(--wa-ink-muted)]'
                    }`}
                  >
                    重要句法
                  </button>
                  <button
                    type="button"
                    onClick={() => setKanbunSection('okiji')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      kanbunSection === 'okiji'
                        ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6]'
                        : 'text-[var(--wa-ink-muted)]'
                    }`}
                  >
                    置き字
                  </button>
                </div>
              )}

              {!(kind === 'kanbun' && kanbunSection === 'okiji') && (
                <div className="inline-flex p-0.5 rounded-lg bg-[var(--wa-surface)] border border-[var(--wa-border)]">
                  <button
                    type="button"
                    onClick={() => setScope('filtered')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      scope === 'filtered'
                        ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6]'
                        : 'text-[var(--wa-ink-muted)]'
                    }`}
                  >
                    表示中の内容
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('all')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      scope === 'all'
                        ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6]'
                        : 'text-[var(--wa-ink-muted)]'
                    }`}
                  >
                    すべて
                  </button>
                </div>
              )}

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={hideAnswers}
                  onChange={e => setHideAnswers(e.target.checked)}
                  className="accent-[#9E4B54] w-4 h-4 rounded"
                />
                <span>テスト用紙モード（答えを空欄）</span>
              </label>

              {kind === 'wordbook' && (
                <>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showPos}
                      onChange={e => setShowPos(e.target.checked)}
                      className="accent-[#9E4B54] w-4 h-4 rounded"
                    />
                    <span>品詞・活用</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showNotes}
                      onChange={e => setShowNotes(e.target.checked)}
                      className="accent-[#9E4B54] w-4 h-4 rounded"
                    />
                    <span>覚え方・備考</span>
                  </label>
                </>
              )}

              {kind === 'hyakunin' && (
                <>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={highlightKimariji}
                      onChange={e => setHighlightKimariji(e.target.checked)}
                      className="accent-[#9E4B54] w-4 h-4 rounded"
                    />
                    <span>決まり字を強調</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showPoemMeta}
                      onChange={e => setShowPoemMeta(e.target.checked)}
                      className="accent-[#9E4B54] w-4 h-4 rounded"
                    />
                    <span>作者・主題</span>
                  </label>
                </>
              )}

              {kind === 'jodoshi' && (
                <>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showConjTable}
                      onChange={e => setShowConjTable(e.target.checked)}
                      className="accent-[#9E4B54] w-4 h-4 rounded"
                    />
                    <span>活用表</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showJodoshiExamples}
                      onChange={e => setShowJodoshiExamples(e.target.checked)}
                      className="accent-[#9E4B54] w-4 h-4 rounded"
                    />
                    <span>例文</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showJodoshiTips}
                      onChange={e => setShowJodoshiTips(e.target.checked)}
                      className="accent-[#9E4B54] w-4 h-4 rounded"
                    />
                    <span>覚え方・見分け方</span>
                  </label>
                </>
              )}

              {kind === 'kanbun' && kanbunSection === 'patterns' && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={showKanbunExamples}
                    onChange={e => setShowKanbunExamples(e.target.checked)}
                    className="accent-[#9E4B54] w-4 h-4 rounded"
                  />
                  <span>例文・要点</span>
                </label>
              )}

              <span className="ml-auto font-mono text-[11px] font-bold text-[var(--wa-season-accent)] whitespace-nowrap">
                全 {totalCount} {unitLabel}
              </span>
            </div>

            {/* A4 Paper Live Preview */}
            <div className="flex-1 min-h-0 overflow-auto bg-[#E8E0D4] dark:bg-[#171212] p-3 sm:p-6">
              {totalCount === 0 ? (
                <div className="max-w-md mx-auto my-12 p-8 rounded-2xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-center text-sm text-[var(--wa-ink-muted)]">
                  出力できるデータがありません。絞り込み条件を変更するか「すべて」を選んでください。
                </div>
              ) : (
                <div className="max-w-[794px] mx-auto bg-white shadow-xl rounded-sm p-6 sm:p-9 border border-[#D4CBB8]">
                  {sheetContent}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

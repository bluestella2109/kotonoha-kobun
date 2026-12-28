import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import { KanbunPatternEntry, OkijiEntry } from '../data/kanbunData';
import { KanbunGlyphText } from './KanbunGlyphText';
import { recordSubjectMistake, resolveSubjectMistake } from '../utils/mistakeNotebook';

type DrillKind = 'pattern_reading' | 'pattern_meaning' | 'okiji_rule';

interface DrillQuestion {
  key: string;
  itemId: number;
  subType: 'pattern' | 'okiji';
  badge: string;
  markup: string;
  promptLabel: string;
  choices: Array<{ label: string; isCorrect: boolean }>;
  explanation: string;
  answerText: string;
}

interface KanbunDrillPanelProps {
  patterns: KanbunPatternEntry[];
  okijiList: OkijiEntry[];
  onExit: () => void;
}

function buildDrillDeck(
  kind: DrillKind,
  patterns: KanbunPatternEntry[],
  okijiList: OkijiEntry[],
  limit = 10
): DrillQuestion[] {
  if (kind === 'okiji_rule') {
    const shuffled = [...okijiList].sort(() => Math.random() - 0.5).slice(0, Math.min(limit, okijiList.length));
    return shuffled.map(o => {
      const distractors = Array.from(
        new Set(okijiList.filter(x => x.id !== o.id).map(x => x.readingRule))
      )
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);
      return {
        key: `okiji:${o.id}`,
        itemId: o.id,
        subType: 'okiji',
        badge: `置き字「${o.kanji.replace('（参考）', '')}」`,
        markup: o.exampleMarkup,
        promptLabel: 'この置き字の訓読ルール・働きとして正しいものはどれか？',
        choices: [
          { label: o.readingRule, isCorrect: true },
          ...distractors.map(label => ({ label, isCorrect: false })),
        ].sort(() => Math.random() - 0.5),
        answerText: o.readingRule,
        explanation: `例：${o.exampleReading}（${o.translation}） ／ 識別：${o.cautionNote}`,
      };
    });
  }

  const shuffled = [...patterns].sort(() => Math.random() - 0.5).slice(0, Math.min(limit, patterns.length));
  return shuffled.map(p => {
    const isReading = kind === 'pattern_reading';
    const correct = isReading ? p.reading : p.meanings.join(' ／ ');
    const pool = patterns
      .filter(x => x.id !== p.id)
      .map(x => (isReading ? x.reading : x.meanings.join(' ／ ')));
    const distractors = Array.from(new Set(pool.filter(v => v && v !== correct)))
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    return {
      key: `pattern:${p.id}`,
      itemId: p.id,
      subType: 'pattern',
      badge: `${p.category} · #${p.id}`,
      markup: p.patternMarkup,
      promptLabel: isReading ? 'この句法の正しい読み方はどれか？' : 'この句法の正しい意味はどれか？',
      choices: [
        { label: correct, isCorrect: true },
        ...distractors.map(label => ({ label, isCorrect: false })),
      ].sort(() => Math.random() - 0.5),
      answerText: correct,
      explanation: [
        p.exampleReading ? `例：${p.exampleReading}` : '',
        p.exampleTranslation || '',
        p.tip ? `要点：${p.tip}` : '',
      ]
        .filter(Boolean)
        .join('　'),
    };
  });
}

export const KanbunDrillPanel: React.FC<KanbunDrillPanelProps> = ({
  patterns,
  okijiList,
  onExit,
}) => {
  const [drillKind, setDrillKind] = useState<DrillKind>('pattern_reading');
  const [stage, setStage] = useState<'setup' | 'playing' | 'result'>('setup');
  const [deck, setDeck] = useState<DrillQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [pickedIdx, setPickedIdx] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [missedDeck, setMissedDeck] = useState<DrillQuestion[]>([]);
  const [hideKunten, setHideKunten] = useState(false);

  const startDrill = (customDeck?: DrillQuestion[], kindOverride?: DrillKind) => {
    const k = kindOverride || drillKind;
    const nextDeck = customDeck || buildDrillDeck(k, patterns, okijiList, 10);
    if (nextDeck.length === 0) return;
    setDeck(nextDeck);
    setIndex(0);
    setPickedIdx(null);
    setCorrectCount(0);
    setMissedDeck([]);
    setStage('playing');
  };

  const current = stage === 'playing' ? deck[index] : null;
  const accuracy = useMemo(
    () => (deck.length > 0 ? Math.round((correctCount / deck.length) * 100) : 0),
    [correctCount, deck.length]
  );

  const handleChoose = (ci: number) => {
    if (pickedIdx !== null || !current) return;
    setPickedIdx(ci);
    const ok = current.choices[ci]?.isCorrect;
    if (ok) {
      setCorrectCount(c => c + 1);
      resolveSubjectMistake('kanbun', current.itemId, current.subType);
    } else {
      setMissedDeck(prev => [...prev, current]);
      recordSubjectMistake('kanbun', current.itemId, current.subType);
    }
  };

  const handleNext = () => {
    if (index + 1 >= deck.length) setStage('result');
    else {
      setIndex(i => i + 1);
      setPickedIdx(null);
    }
  };

  if (stage === 'setup') {
    return (
      <div className="max-w-2xl mx-auto py-4 space-y-5 animate-wa-rise">
        <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-5 sm:p-7 space-y-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-bold tracking-[0.16em] text-[var(--wa-season-accent)]">
                漢文 練習ドリル
              </div>
              <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[var(--wa-ink)]">
                句法・置き字 確認クイズ
              </h2>
              <p className="text-xs text-[var(--wa-ink-muted)] leading-relaxed">
                間違えた問題は自動で「間違いノート」に保存され、いつでも解き直せます。
              </p>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[36px] px-3 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] text-xs font-semibold cursor-pointer shrink-0"
            >
              一覧へ
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: 'pattern_reading',
                  title: '句法の読み',
                  desc: `訓点から読み方を選ぶ（${patterns.length}句法）`,
                },
                {
                  id: 'pattern_meaning',
                  title: '句法の意味',
                  desc: '形を見て意味を答える',
                },
                {
                  id: 'okiji_rule',
                  title: '置き字の働き',
                  desc: `ルールを即答（${okijiList.length}字）`,
                },
              ] as Array<{ id: DrillKind; title: string; desc: string }>
            ).map(opt => {
              const active = drillKind === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDrillKind(opt.id)}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                    active
                      ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-ink)]'
                      : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-sub)] hover:border-[var(--wa-season-accent)]/50'
                  }`}
                >
                  <div className="font-mincho font-bold text-sm">{opt.title}</div>
                  <div className="text-[11px] text-[var(--wa-ink-muted)] leading-snug">{opt.desc}</div>
                </button>
              );
            })}
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--wa-ink-sub)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideKunten}
              onChange={e => setHideKunten(e.target.checked)}
              className="w-4 h-4 accent-[#9E4B54]"
            />
            <span>上級：送り仮名・返り点を隠して出題（白文トレーニング）</span>
          </label>

          <button
            type="button"
            onClick={() => startDrill()}
            className="w-full min-h-[48px] rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] text-[#FDFBF6] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <Sparkles className="w-4 h-4" />
            <span>10問ドリルを開始する</span>
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'playing' && current) {
    return (
      <div className="max-w-xl mx-auto py-2 space-y-4 animate-wa-rise">
        <div className="flex items-center justify-between text-xs text-[var(--wa-ink-muted)]">
          <span className="font-mono font-bold tabular-nums">
            第 {index + 1} / {deck.length} 問
          </span>
          <button
            type="button"
            onClick={() => setStage('setup')}
            className="text-xs underline underline-offset-4 cursor-pointer"
          >
            モード選択に戻る
          </button>
        </div>

        <div className="w-full h-1.5 rounded-full bg-[var(--wa-surface-alt)] overflow-hidden">
          <div
            className="h-full bg-[var(--wa-season-accent)] transition-all duration-200"
            style={{ width: `${Math.round(((index + 1) / deck.length) * 100)}%` }}
          />
        </div>

        <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-5 sm:p-7 text-center space-y-3 shadow-sm">
          <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--wa-season-soft)] text-[var(--wa-season-accent-deep)] dark:text-[#F0B8BE]">
            <Target className="w-3 h-3" />
            {current.badge}
          </div>

          <div className="py-3 flex justify-center overflow-x-auto">
            <KanbunGlyphText
              markup={current.markup}
              size="lg"
              hideOkurigana={hideKunten && pickedIdx === null}
              allowWrap={false}
            />
          </div>

          <p className="text-xs text-[var(--wa-ink-muted)]">{current.promptLabel}</p>
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          {current.choices.map((ch, ci) => {
            const answered = pickedIdx !== null;
            const picked = pickedIdx === ci;
            let cls =
              'bg-[var(--wa-surface)] border-[var(--wa-border)] hover:border-[var(--wa-season-accent)] text-[var(--wa-ink)]';
            if (answered) {
              if (ch.isCorrect) {
                cls =
                  'bg-[#EEF5F1] dark:bg-[#1C2C24] border-[#3F6351] text-[#264736] dark:text-[#9FE0B8] font-bold';
              } else if (picked) {
                cls =
                  'bg-[#FDF0F0] dark:bg-[#3A2224] border-[#9E4B54] text-[#8E323C] dark:text-[#F4B4BC]';
              } else {
                cls = 'bg-[var(--wa-surface-alt)] border-[var(--wa-border-subtle)] opacity-55';
              }
            }
            return (
              <button
                key={ci}
                type="button"
                disabled={answered}
                onClick={() => handleChoose(ci)}
                className={`min-h-[48px] px-4 py-3 rounded-xl border text-left text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${cls}`}
              >
                <span className="leading-snug">{ch.label}</span>
                {answered && ch.isCorrect && (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#3F6351] dark:text-[#9FE0B8]" />
                )}
                {answered && picked && !ch.isCorrect && (
                  <XCircle className="w-4 h-4 shrink-0 text-[#9E4B54]" />
                )}
              </button>
            );
          })}
        </div>

        {pickedIdx !== null && (
          <div className="space-y-3 pt-1">
            {current.explanation && (
              <div className="rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border-subtle)] px-4 py-3 text-xs text-[var(--wa-ink-sub)] leading-relaxed">
                {current.explanation}
              </div>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="w-full min-h-[46px] rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] text-[#FDFBF6] text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{index + 1 >= deck.length ? '結果を見る' : '次の問題へ'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto py-8 text-center space-y-5 animate-wa-rise">
      <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-6 sm:p-8 space-y-5 shadow-sm">
        <div className="space-y-1">
          <div className="text-[11px] font-bold tracking-[0.16em] text-[var(--wa-season-accent)]">
            結果発表
          </div>
          <div className="font-mincho text-4xl font-bold text-[var(--wa-ink)] tabular-nums">
            {correctCount} / {deck.length}
          </div>
          <div className="text-xs text-[var(--wa-ink-muted)]">
            正答率 {accuracy}%
            {missedDeck.length > 0
              ? ` · 間違えた${missedDeck.length}問を間違いノートに記録しました`
              : ' · 全問正解です！'}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {missedDeck.length > 0 && (
            <button
              type="button"
              onClick={() => startDrill(missedDeck)}
              className="w-full min-h-[46px] rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] text-[#FDFBF6] text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>間違えた{missedDeck.length}問だけ解き直す</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => startDrill()}
            className="w-full min-h-[44px] rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] text-xs font-bold cursor-pointer"
          >
            もう一度10問挑戦する
          </button>
          <button
            type="button"
            onClick={onExit}
            className="w-full min-h-[40px] text-xs font-semibold text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)] cursor-pointer"
          >
            句法・置き字の一覧へ戻る
          </button>
        </div>
      </div>
    </div>
  );
};

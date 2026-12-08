import React, { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Edit3,
  FolderHeart,
  Play,
  Trash2,
  X,
  FileCheck2,
  Zap,
} from 'lucide-react';
import { WordItem } from '../types';
import {
  SavedWordSet,
  WORD_SETS_UPDATED_EVENT,
  createWordSet,
  deleteWordSet,
  formatWordSetSummary,
  getSavedWordSets,
  resolveWordSetWords,
  updateWordSet,
} from '../utils/wordSets';

interface WordSetQuickBarProps {
  allWords: WordItem[];
  currentRangeStart: number;
  currentRangeEnd: number;
  selectedWordIds?: number[];
  activeWordSetId?: string | null;
  onApplyWordSet: (set: SavedWordSet, target?: 'apply_only' | 'timer' | 'test' | 'dojo') => void;
  compact?: boolean;
  title?: string;
  allowCreate?: boolean;
  showLaunchActions?: boolean;
}

export const WordSetQuickBar: React.FC<WordSetQuickBarProps> = ({
  allWords,
  currentRangeStart,
  currentRangeEnd,
  selectedWordIds,
  activeWordSetId = null,
  onApplyWordSet,
  compact = false,
  title = 'マイ単語セット（ワンタップ設定）',
  allowCreate = true,
  showLaunchActions = false,
}) => {
  const [sets, setSets] = useState<SavedWordSet[]>(() => getSavedWordSets());
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [createKind, setCreateKind] = useState<'range' | 'ids'>(
    selectedWordIds && selectedWordIds.length > 0 ? 'ids' : 'range'
  );
  const [createStart, setCreateStart] = useState(String(currentRangeStart));
  const [createEnd, setCreateEnd] = useState(String(currentRangeEnd));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  useEffect(() => {
    const sync = () => setSets(getSavedWordSets());
    window.addEventListener(WORD_SETS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(WORD_SETS_UPDATED_EVENT, sync);
  }, []);

  useEffect(() => {
    setCreateStart(String(currentRangeStart));
    setCreateEnd(String(currentRangeEnd));
  }, [currentRangeStart, currentRangeEnd]);

  useEffect(() => {
    if (selectedWordIds && selectedWordIds.length > 0) {
      setCreateKind('ids');
    } else if (createKind === 'ids') {
      setCreateKind('range');
    }
  }, [selectedWordIds, createKind]);

  const handleOpenCreate = () => {
    const hasSelected = Boolean(selectedWordIds && selectedWordIds.length > 0);
    setCreateKind(hasSelected ? 'ids' : 'range');
    setCreateStart(String(currentRangeStart));
    setCreateEnd(String(currentRangeEnd));
    setNewName(
      hasSelected
        ? `厳選${selectedWordIds!.length}語セット`
        : `No.${currentRangeStart}〜${currentRangeEnd}セット`
    );
    setIsCreating(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const s = Math.max(1, parseInt(createStart, 10) || currentRangeStart || 1);
    const endVal = Math.max(s, parseInt(createEnd, 10) || currentRangeEnd || s);
    const created = createWordSet({
      name: newName.trim() || `マイセット ${sets.length + 1}`,
      kind: createKind === 'ids' && selectedWordIds && selectedWordIds.length > 0 ? 'ids' : 'range',
      rangeStart: s,
      rangeEnd: endVal,
      wordIds: createKind === 'ids' ? selectedWordIds : undefined,
    });
    setSets(getSavedWordSets());
    setIsCreating(false);
    setNewName('');
    onApplyWordSet(created, 'apply_only');
  };

  const handleRenameSubmit = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed) {
      setSets(updateWordSet(id, { name: trimmed }));
    }
    setEditingId(null);
    setEditingName('');
  };

  const handleDelete = (id: string) => {
    setSets(deleteWordSet(id));
    if (editingId === id) setEditingId(null);
  };

  if (compact && sets.length === 0 && !allowCreate) {
    return null;
  }

  return (
    <div
      className={`rounded-xl border border-[#D4CBB8] bg-[#F5F0E6]/90 ${
        compact ? 'p-3 space-y-2' : 'p-3.5 sm:p-4 space-y-2.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs font-mincho font-bold text-[#1F1B18]">
          <FolderHeart className="w-4 h-4 text-[#B83B2A] shrink-0" />
          <span>{title}</span>
          <span className="text-[10px] font-mono text-[#6B635B]">（{sets.length}件保存）</span>
        </div>

        {allowCreate && !isCreating && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>
              {selectedWordIds && selectedWordIds.length > 0
                ? `選択中の${selectedWordIds.length}語をセット保存`
                : '今の範囲をセット保存'}
            </span>
          </button>
        )}
      </div>

      {isCreating && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-3 rounded-xl bg-[#FCF9F2] border border-[#C6A463]/70 space-y-2.5 animate-wa-rise"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#1F1B18]">新しい単語セットを保存</span>
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="text-[#6B635B] hover:text-[#1F1B18] cursor-pointer"
              aria-label="保存フォームを閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] text-[#5C544B] font-semibold block">セット名</label>
            <input
              type="text"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="例：テスト範囲第1章、苦手20語 など"
              maxLength={40}
              className="w-full h-9 px-2.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] text-xs text-[#1F1B18] outline-none focus:border-[#B83B2A]"
              autoFocus
            />
          </div>

          {selectedWordIds && selectedWordIds.length > 0 && (
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setCreateKind('ids')}
                className={`px-2.5 py-1 rounded-md border cursor-pointer ${
                  createKind === 'ids'
                    ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A] font-bold'
                    : 'bg-[#F5F0E6] text-[#5C544B] border-[#DDD4C0]'
                }`}
              >
                チェックした{selectedWordIds.length}語
              </button>
              <button
                type="button"
                onClick={() => setCreateKind('range')}
                className={`px-2.5 py-1 rounded-md border cursor-pointer ${
                  createKind === 'range'
                    ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A] font-bold'
                    : 'bg-[#F5F0E6] text-[#5C544B] border-[#DDD4C0]'
                }`}
              >
                番号範囲（No.）で指定
              </button>
            </div>
          )}

          {createKind === 'range' && (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="flex items-center gap-1 px-2 h-9 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6]">
                <span className="text-[10px] font-mono text-[#6B635B]">No.</span>
                <input
                  type="number"
                  min={1}
                  value={createStart}
                  onChange={e => setCreateStart(e.target.value)}
                  className="w-full bg-transparent text-xs font-mono font-bold text-[#1F1B18] outline-none"
                />
              </div>
              <span className="text-xs text-[#6B635B]">〜</span>
              <div className="flex items-center gap-1 px-2 h-9 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6]">
                <span className="text-[10px] font-mono text-[#6B635B]">No.</span>
                <input
                  type="number"
                  min={1}
                  value={createEnd}
                  onChange={e => setCreateEnd(e.target.value)}
                  className="w-full bg-transparent text-xs font-mono font-bold text-[#1F1B18] outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="px-3 py-1.5 rounded-lg text-[11px] text-[#5C544B] hover:bg-[#EFE8D8] cursor-pointer"
            >
              キャンセル
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-[#2F5D46] hover:bg-[#234836] text-[#FCF9F2] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>この名前で保存して適用</span>
            </button>
          </div>
        </form>
      )}

      {sets.length === 0 ? (
        <p className="text-[11px] text-[#6B635B] leading-relaxed">
          「定期考査範囲」「苦手単語」など、お好みの単語範囲や語に名前を付けて何セットでも保存できます。保存後はボタンひとつで即切り替えできます。
        </p>
      ) : (
        <div className={compact ? 'flex flex-wrap gap-1.5' : 'space-y-1.5 max-h-56 overflow-y-auto pr-0.5'}>
          {sets.map(set => {
            const isActive = activeWordSetId === set.id;
            const matchedCount = resolveWordSetWords(set, allWords).length;
            const isEditing = editingId === set.id;

            if (compact) {
              return (
                <div
                  key={set.id}
                  className={`inline-flex items-center rounded-lg border transition-colors ${
                    isActive
                      ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A]'
                      : 'bg-[#FCF9F2] text-[#1F1B18] border-[#CFC5B0] hover:border-[#B83B2A]'
                  }`}
                >
                  <button
                    type="button"
                    disabled={matchedCount === 0}
                    onClick={() => onApplyWordSet(set, showLaunchActions ? 'timer' : 'apply_only')}
                    className="px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                    title={`${formatWordSetSummary(set, allWords)}`}
                  >
                    <span className="truncate max-w-[130px]">{set.name}</span>
                    <span
                      className={`text-[10px] font-mono ${
                        isActive ? 'text-[#CBD5E1]' : 'text-[#6B635B]'
                      }`}
                    >
                      {matchedCount}語
                    </span>
                  </button>
                  {showLaunchActions && matchedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onApplyWordSet(set, 'test')}
                      className={`px-1.5 py-1.5 border-l text-[10px] font-bold cursor-pointer ${
                        isActive
                          ? 'border-[#FCF9F2]/25 hover:bg-[#FCF9F2]/15 text-[#FCF9F2]'
                          : 'border-[#E5DEC9] hover:bg-[#EFE8D8] text-[#1E3F5A]'
                      }`}
                      title="この単語セットで本格テスト"
                    >
                      試験
                    </button>
                  )}
                </div>
              );
            }

            return (
              <div
                key={set.id}
                className={`rounded-xl border p-2.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  isActive
                    ? 'bg-[#FCF9F2] border-[#1E3F5A] ring-1 ring-[#1E3F5A]/30'
                    : 'bg-[#FCF9F2] border-[#DDD4C0]'
                }`}
              >
                {isEditing ? (
                  <div className="flex-1 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={editingName}
                      onChange={e => setEditingName(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleRenameSubmit(set.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="flex-1 h-8 px-2 rounded-lg border border-[#B83B2A] bg-[#F5F0E6] text-xs text-[#1F1B18] outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameSubmit(set.id)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[#2F5D46] text-[#FCF9F2] text-[11px] font-bold cursor-pointer"
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="min-h-[32px] px-2 rounded-lg border border-[#CFC5B0] text-[11px] cursor-pointer"
                    >
                      戻す
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onApplyWordSet(set, 'apply_only')}
                      className="flex-1 min-w-0 text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-[#1F1B18] group-hover:text-[#B83B2A] truncate">
                          {set.name}
                        </span>
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-[#1E3F5A] text-[#FCF9F2] text-[10px] font-bold">
                            設定中
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-[#6B635B] mt-0.5">
                        {formatWordSetSummary(set, allWords)}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onApplyWordSet(set, 'apply_only')}
                        disabled={matchedCount === 0}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-40 ${
                          isActive
                            ? 'bg-[#1E3F5A] text-[#FCF9F2]'
                            : 'bg-[#F5F0E6] hover:bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18]'
                        }`}
                      >
                        適用
                      </button>
                      {showLaunchActions && (
                        <>
                          <button
                            type="button"
                            onClick={() => onApplyWordSet(set, 'timer')}
                            disabled={matchedCount === 0}
                            className="min-h-[32px] px-2 py-1 rounded-lg bg-[#B83B2A] hover:bg-[#9E3021] disabled:opacity-40 text-[#FCF9F2] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            title="このセットでタイマー開始"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>タイマー</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onApplyWordSet(set, 'test')}
                            disabled={matchedCount === 0}
                            className="min-h-[32px] px-2 py-1 rounded-lg bg-[#1E3F5A] hover:bg-[#163147] disabled:opacity-40 text-[#FCF9F2] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            title="このセットで本格テスト"
                          >
                            <FileCheck2 className="w-3 h-3" />
                            <span>テスト</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onApplyWordSet(set, 'dojo')}
                            disabled={matchedCount === 0}
                            className="min-h-[32px] px-2 py-1 rounded-lg bg-[#B46914] hover:bg-[#92540F] disabled:opacity-40 text-[#FCF9F2] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            title="このセットでゲーム道場"
                          >
                            <Zap className="w-3 h-3" />
                            <span>道場</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(set.id);
                          setEditingName(set.name);
                        }}
                        className="min-h-[32px] min-w-[32px] rounded-lg hover:bg-[#EFE8D8] text-[#5C544B] flex items-center justify-center cursor-pointer"
                        title="セット名を変更"
                        aria-label="セット名を変更"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(set.id)}
                        className="min-h-[32px] min-w-[32px] rounded-lg hover:bg-[#FDF2F0] text-[#B83B2A] flex items-center justify-center cursor-pointer"
                        title="削除"
                        aria-label="削除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

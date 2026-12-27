import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Compass,
  Feather,
  Home,
  ScrollText,
  X,
} from 'lucide-react';

export type MobileNavTarget =
  | 'home'
  | 'console'
  | 'wordbook'
  | 'hyakunin'
  | 'jodoshi'
  | 'kanbun';

interface MobileBottomNavProps {
  activeView: string;
  onNavigate: (target: MobileNavTarget) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  onNavigate,
}) => {
  const [isGrammarSheetOpen, setIsGrammarSheetOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsGrammarSheetOpen(false);
  }, [activeView]);

  useEffect(() => {
    if (!isGrammarSheetOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsGrammarSheetOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isGrammarSheetOpen]);

  const isGrammarActive = activeView === 'jodoshi' || activeView === 'kanbun';
  const isTimerActive = activeView === 'console';

  const handleSelect = (target: MobileNavTarget) => {
    setIsGrammarSheetOpen(false);
    onNavigate(target);
  };

  const NavItem: React.FC<{
    id: MobileNavTarget;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = ({ id, label, icon: Icon }) => {
    const active = activeView === id;
    return (
      <button
        type="button"
        onClick={() => handleSelect(id)}
        aria-current={active ? 'page' : undefined}
        className="flex flex-col items-center justify-center gap-1 py-2 px-1 cursor-pointer transition-colors active:scale-95"
      >
        <Icon
          strokeWidth={active ? 2.3 : 1.75}
          className={`w-[21px] h-[21px] transition-colors ${
            active
              ? 'text-[#9E4B54] dark:text-[#E59FA7]'
              : 'text-[#6A605E] dark:text-[#B8AAA7]'
          }`}
        />
        <span
          className={`text-[10px] leading-none whitespace-nowrap tracking-wide transition-colors ${
            active
              ? 'text-[#9E4B54] dark:text-[#E59FA7] font-bold'
              : 'text-[#6A605E] dark:text-[#B8AAA7] font-medium'
          }`}
        >
          {label}
        </span>
      </button>
    );
  };

  return (
    <div
      ref={containerRef}
      className="md:hidden fixed bottom-0 inset-x-0 z-40 select-none pointer-events-none px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
      role="navigation"
      aria-label="モバイル下部ナビゲーション"
    >
      {/* Clean White Floating Popover for 助動詞 / 漢文 */}
      {isGrammarSheetOpen && (
        <div className="pointer-events-auto max-w-sm mx-auto mb-3 rounded-2xl bg-white/98 dark:bg-[#241D1C]/98 border border-[#EAE1D8] dark:border-[#433634] shadow-[0_14px_38px_rgba(42,32,32,0.14)] backdrop-blur-md p-3 animate-wa-rise">
          <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-[#F2EBE3] dark:border-[#362C2B]">
            <span className="text-xs font-mincho font-bold text-[#2A2020] dark:text-[#F6EFE6]">
              文法・漢文をひらく
            </span>
            <button
              type="button"
              onClick={() => setIsGrammarSheetOpen(false)}
              className="p-1 rounded-full text-[#7C706D] hover:bg-[#F6F0EA] dark:hover:bg-[#352B2A] cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSelect('jodoshi')}
              className={`min-h-[54px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                activeView === 'jodoshi'
                  ? 'bg-[#F7ECEB] dark:bg-[#3A2326] border-[#9E4B54]/40 text-[#873E46] dark:text-[#F0B8BE]'
                  : 'bg-[#FAF7F3] dark:bg-[#1B1515] border-[#EDE5DC] dark:border-[#3E3230] text-[#2A2020] dark:text-[#F6EFE6] hover:bg-[#F4ECE4]'
              }`}
            >
              <ScrollText className="w-4 h-4 text-[#9E4B54] dark:text-[#E59FA7] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">助動詞</div>
                <div className="text-[10px] text-[#7C706D] dark:text-[#B8AAA7] truncate">
                  活用表・練習
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelect('kanbun')}
              className={`min-h-[54px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                activeView === 'kanbun'
                  ? 'bg-[#F7ECEB] dark:bg-[#3A2326] border-[#9E4B54]/40 text-[#873E46] dark:text-[#F0B8BE]'
                  : 'bg-[#FAF7F3] dark:bg-[#1B1515] border-[#EDE5DC] dark:border-[#3E3230] text-[#2A2020] dark:text-[#F6EFE6] hover:bg-[#F4ECE4]'
              }`}
            >
              <Compass className="w-4 h-4 text-[#9E4B54] dark:text-[#E59FA7] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">漢文</div>
                <div className="text-[10px] text-[#7C706D] dark:text-[#B8AAA7] truncate">
                  句法・置き字
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* White Minimal Floating Bar with Raised Center Timer Button (IMG_0141参考) */}
      <div className="pointer-events-auto relative max-w-md mx-auto">
        <div className="relative bg-white/97 dark:bg-[#231C1B]/96 backdrop-blur-md rounded-[26px] border border-[#EFE7DF] dark:border-[#3D312F] shadow-[0_10px_32px_rgba(42,32,32,0.10)] px-2 py-0.5">
          <div className="grid grid-cols-5 items-center">
            <NavItem id="home" label="ホーム" icon={Home} />
            <NavItem id="wordbook" label="単語帳" icon={BookOpen} />

            {/* Center Spacer + Raised Circular Soft-Enji Button */}
            <div className="flex flex-col items-center justify-center relative">
              <button
                type="button"
                onClick={() => handleSelect('console')}
                aria-label="タイマーを開く"
                aria-current={isTimerActive ? 'page' : undefined}
                className={`-mt-7 w-[54px] h-[54px] rounded-full flex items-center justify-center cursor-pointer transition-all duration-200 ring-[6px] ring-white dark:ring-[#231C1B] shadow-[0_8px_22px_rgba(158,75,84,0.36)] active:scale-95 ${
                  isTimerActive
                    ? 'bg-[#873E46] dark:bg-[#E59FA7] text-white dark:text-[#231C1B]'
                    : 'bg-[#9E4B54] dark:bg-[#D79199] hover:bg-[#873E46] text-white dark:text-[#231C1B]'
                }`}
              >
                <Clock className="w-6 h-6" strokeWidth={2.1} />
              </button>
              <span
                className={`text-[10px] leading-none mt-1 mb-1 whitespace-nowrap tracking-wide ${
                  isTimerActive
                    ? 'text-[#9E4B54] dark:text-[#E59FA7] font-bold'
                    : 'text-[#6A605E] dark:text-[#B8AAA7] font-medium'
                }`}
              >
                タイマー
              </span>
            </div>

            <NavItem id="hyakunin" label="百人一首" icon={Feather} />

            <button
              type="button"
              onClick={() => setIsGrammarSheetOpen(prev => !prev)}
              aria-expanded={isGrammarSheetOpen}
              className="flex flex-col items-center justify-center gap-1 py-2 px-1 cursor-pointer transition-colors active:scale-95"
            >
              <ScrollText
                strokeWidth={isGrammarActive || isGrammarSheetOpen ? 2.3 : 1.75}
                className={`w-[21px] h-[21px] transition-colors ${
                  isGrammarActive || isGrammarSheetOpen
                    ? 'text-[#9E4B54] dark:text-[#E59FA7]'
                    : 'text-[#6A605E] dark:text-[#B8AAA7]'
                }`}
              />
              <span
                className={`text-[10px] leading-none whitespace-nowrap tracking-wide transition-colors ${
                  isGrammarActive || isGrammarSheetOpen
                    ? 'text-[#9E4B54] dark:text-[#E59FA7] font-bold'
                    : 'text-[#6A605E] dark:text-[#B8AAA7] font-medium'
                }`}
              >
                文法
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

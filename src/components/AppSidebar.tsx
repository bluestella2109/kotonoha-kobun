import React, { useEffect, useRef } from 'react';
import {
  BarChart3,
  BookOpen,
  Clock,
  Compass,
  Feather,
  Gamepad2,
  Home,
  ScrollText,
  Settings,
  Shield,
  Target,
  User,
  X,
} from 'lucide-react';
import { UmeBlossomSvg } from './JapaneseDecorations';

export type SidebarViewId =
  | 'home'
  | 'wordbook'
  | 'console'
  | 'dojo'
  | 'jodoshi'
  | 'hyakunin'
  | 'kanbun'
  | 'analytics'
  | 'test'
  | 'timer'
  | 'editor';

interface AppSidebarProps {
  activeView: SidebarViewId;
  isDesktopOpen: boolean;
  onSetDesktopOpen: (open: boolean) => void;
  isMobileDrawerOpen: boolean;
  onCloseMobileDrawer: () => void;
  onNavigate: (
    target: 'home' | 'wordbook' | 'console' | 'dojo' | 'jodoshi' | 'hyakunin' | 'kanbun' | 'analytics'
  ) => void;
  onOpenSettings: () => void;
  onOpenMistakes?: () => void;
  mistakeCount?: number;
  onOpenNickname: () => void;
  onOpenAdmin: () => void;
  adminUnlocked?: boolean;
  totalWords?: number;
  streakDays?: number;
}

/** Subtle concentric seigaiha wave footer motif */
const SeigaihaFooterSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 240 84" fill="none" aria-hidden="true" className={className}>
    {[24, 72, 120, 168, 216].map((cx, i) => (
      <g key={i} stroke="currentColor" strokeWidth="1">
        <circle cx={cx} cy={84} r={46} />
        <circle cx={cx} cy={84} r={36} />
        <circle cx={cx} cy={84} r={26} />
        <circle cx={cx} cy={84} r={16} />
        <circle cx={cx} cy={84} r={6} />
      </g>
    ))}
    {[48, 96, 144, 192].map((cx, i) => (
      <g key={`row2-${i}`} stroke="currentColor" strokeWidth="1">
        <circle cx={cx} cy={62} r={40} />
        <circle cx={cx} cy={62} r={30} />
        <circle cx={cx} cy={62} r={20} />
        <circle cx={cx} cy={62} r={10} />
      </g>
    ))}
  </svg>
);

export const AppSidebar: React.FC<AppSidebarProps> = ({
  activeView,
  isDesktopOpen,
  onSetDesktopOpen,
  isMobileDrawerOpen,
  onCloseMobileDrawer,
  onNavigate,
  onOpenSettings,
  onOpenMistakes,
  mistakeCount = 0,
  onOpenNickname,
  onOpenAdmin,
  adminUnlocked = false,
  totalWords,
}) => {
  const closeTimerRef = useRef<number | null>(null);
  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => () => clearCloseTimer(), []);

  // Close drawer/sidebar on Escape
  useEffect(() => {
    if (!isMobileDrawerOpen && !isDesktopOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobileDrawer();
        onSetDesktopOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileDrawerOpen, isDesktopOpen, onCloseMobileDrawer, onSetDesktopOpen]);

  const handleDesktopMouseEnter = () => {
    clearCloseTimer();
  };

  const handleDesktopMouseLeave = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      onSetDesktopOpen(false);
    }, 320);
  };

  const collapseAll = (isDrawer: boolean) => {
    clearCloseTimer();
    if (isDrawer) {
      onCloseMobileDrawer();
    } else {
      onSetDesktopOpen(false);
    }
  };

  const primaryItems: Array<{
    id: 'home' | 'wordbook' | 'console' | 'dojo' | 'jodoshi' | 'hyakunin' | 'kanbun';
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    { id: 'home', label: 'ホーム', icon: Home },
    { id: 'wordbook', label: '単語帳', icon: BookOpen },
    { id: 'console', label: 'タイマー', icon: Clock },
    { id: 'dojo', label: 'クイズ・ゲーム', icon: Gamepad2 },
    { id: 'jodoshi', label: '助動詞', icon: ScrollText },
    { id: 'hyakunin', label: '百人一首', icon: Feather },
    { id: 'kanbun', label: '漢文', icon: Compass },
  ];

  const utilityItems: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    active?: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'analytics',
      label: '学習記録',
      icon: BarChart3,
      active: activeView === 'analytics',
      onClick: () => onNavigate('analytics'),
    },
    ...(onOpenMistakes
      ? [
          {
            id: 'mistakes',
            label: mistakeCount > 0 ? `間違いノート (${mistakeCount})` : '間違いノート',
            icon: Target,
            onClick: onOpenMistakes,
          },
        ]
      : []),
    {
      id: 'settings',
      label: '設定',
      icon: Settings,
      onClick: onOpenSettings,
    },
    {
      id: 'nickname',
      label: '名前変更',
      icon: User,
      onClick: onOpenNickname,
    },
    {
      id: 'admin',
      label: adminUnlocked ? '編集ページ' : '管理者',
      icon: Shield,
      onClick: onOpenAdmin,
    },
  ];

  const renderInnerContent = (isDrawer: boolean) => (
    <div className="relative h-full w-full flex flex-col bg-[#211918] dark:bg-[#141010] text-[#F2EAE2] overflow-hidden border-r border-[#3B2E2C]">
      {/* Close button */}
      <button
        type="button"
        onClick={() => collapseAll(isDrawer)}
        aria-label="メニューを閉じる"
        className="absolute top-3.5 right-3.5 z-10 w-8 h-8 rounded-full bg-white/8 hover:bg-white/15 text-[#E8DACD] flex items-center justify-center cursor-pointer transition-colors"
      >
        <X className="w-4 h-4" />
      </button>

      {/* Crest + Vertical Title + KOTONOHA */}
      <button
        type="button"
        onClick={() => {
          onNavigate('home');
          collapseAll(isDrawer);
        }}
        className="pt-8 pb-5 px-4 flex flex-col items-center gap-3.5 cursor-pointer group shrink-0"
      >
        <UmeBlossomSvg
          className="w-11 h-11 transition-transform duration-700 ease-out group-hover:rotate-12"
          petalColor="#D16A77"
          centerColor="#F5E3B3"
        />
        <div className="writing-vertical font-mincho text-[22px] tracking-[0.28em] text-[#F4EAE2] leading-none py-1">
          ことのは時計
        </div>
        <span className="text-[11px] tracking-[0.28em] text-[#C8B8AB] font-mono uppercase">
          KOTONOHA
        </span>
      </button>

      {/* Hairline horizontal divider */}
      <div className="w-16 h-px bg-[#C9AE82]/35 mx-auto mb-5 shrink-0" aria-hidden="true" />

      {/* Primary Navigation Items */}
      <nav
        aria-label="メインナビゲーション"
        className="flex-1 px-3 overflow-y-auto flex flex-col gap-1.5"
      >
        {primaryItems.map((item, idx) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                collapseAll(isDrawer);
              }}
              aria-current={active ? 'page' : undefined}
              style={
                isDrawer
                  ? {
                      opacity: isMobileDrawerOpen ? 1 : 0,
                      transform: isMobileDrawerOpen
                        ? 'translate3d(0,0,0)'
                        : 'translate3d(-12px,0,0)',
                      transition: `opacity 180ms ease-out ${
                        isMobileDrawerOpen ? Math.min(90, idx * 15) : 0
                      }ms, transform 200ms cubic-bezier(0.2,0.8,0.2,1) ${
                        isMobileDrawerOpen ? Math.min(90, idx * 15) : 0
                      }ms, background-color 150ms ease`,
                    }
                  : undefined
              }
              className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl flex items-center gap-3.5 text-[14px] tracking-[0.04em] cursor-pointer transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#9E515B] text-[#FDFBF6] font-bold shadow-[0_6px_18px_rgba(158,81,91,0.35)]'
                  : 'text-[#EFE6DC] hover:bg-white/8 hover:text-[#FFFFFF] font-medium'
              }`}
            >
              <Icon
                strokeWidth={active ? 2.1 : 1.75}
                className={`w-[19px] h-[19px] shrink-0 transition-colors ${
                  active ? 'text-[#FDFBF6]' : 'text-[#D6B489]'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        {/* Hairline separator before utility links */}
        <div className="my-2.5 mx-2 h-px bg-[#C9AE82]/18 shrink-0" aria-hidden="true" />

        {utilityItems.map((item, idx) => {
          const Icon = item.icon;
          const stagger = primaryItems.length + idx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                item.onClick();
                collapseAll(isDrawer);
              }}
              aria-current={item.active ? 'page' : undefined}
              style={
                isDrawer
                  ? {
                      opacity: isMobileDrawerOpen ? 1 : 0,
                      transform: isMobileDrawerOpen
                        ? 'translate3d(0,0,0)'
                        : 'translate3d(-16px,0,0)',
                      transition: `opacity 500ms cubic-bezier(0.16,1,0.3,1) ${
                        isMobileDrawerOpen ? 120 + stagger * 35 : 0
                      }ms, transform 580ms cubic-bezier(0.16,1,0.3,1) ${
                        isMobileDrawerOpen ? 120 + stagger * 35 : 0
                      }ms, background-color 200ms ease`,
                    }
                  : undefined
              }
              className={`w-full min-h-[40px] px-4 py-2 rounded-xl flex items-center gap-3 text-[13px] cursor-pointer transition-colors whitespace-nowrap ${
                item.active
                  ? 'bg-[#9E515B]/85 text-[#FDFBF6] font-semibold'
                  : 'text-[#CBBBA9] hover:bg-white/7 hover:text-[#FDFBF6]'
              }`}
            >
              <Icon
                strokeWidth={1.75}
                className={`w-[17px] h-[17px] shrink-0 ${
                  item.active ? 'text-[#FDFBF6]' : 'text-[#BDA07D]'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        {typeof totalWords === 'number' && totalWords > 0 && (
          <div className="mt-3 px-4 text-[11px] font-mono text-[#9E8B7D] tracking-wider">
            収録 {totalWords}語
          </div>
        )}
      </nav>

      {/* Subtle Seigaiha Wave Motif Footer */}
      <SeigaihaFooterSvg className="w-full h-[74px] text-[#C9AE82]/22 mt-auto pointer-events-none shrink-0" />
    </div>
  );

  return (
    <>
      {/* Desktop Left-Edge Hover Trigger (opens menu smoothly when cursor approaches edge) */}
      <div
        aria-hidden="true"
        onMouseEnter={() => {
          clearCloseTimer();
          onSetDesktopOpen(true);
        }}
        className="hidden lg:block fixed top-16 left-0 bottom-0 w-3 z-20"
      />

      {/* Desktop Overlay Auto-Collapsible Sidebar */}
      <div
        className={`hidden lg:block fixed inset-0 z-50 ${
          isDesktopOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        aria-hidden={!isDesktopOpen}
      >
        {/* Subtle click-outside backdrop */}
        <div
          onClick={() => onSetDesktopOpen(false)}
          className={`absolute inset-0 bg-[#140F0E]/28 transition-opacity duration-[220ms] ease-out ${
            isDesktopOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <aside
          aria-label="サイドメニュー"
          onMouseEnter={handleDesktopMouseEnter}
          onMouseLeave={handleDesktopMouseLeave}
          className={`absolute top-0 left-0 bottom-0 w-[236px] shadow-[18px_0_48px_rgba(15,10,9,0.36)] transition-transform duration-[260ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] will-change-transform ${
            isDesktopOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {renderInnerContent(false)}
        </aside>
      </div>

      {/* Mobile / iPad Slide-Over Left Drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-[70] ${
          isMobileDrawerOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        aria-hidden={!isMobileDrawerOpen}
      >
        <div
          onClick={onCloseMobileDrawer}
          className={`absolute inset-0 bg-[#140F0E]/54 backdrop-blur-[2px] transition-opacity duration-[220ms] ease-out ${
            isMobileDrawerOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <aside
          aria-label="学習メニュー"
          className={`absolute top-0 left-0 bottom-0 w-[248px] max-w-[82vw] shadow-[16px_0_48px_rgba(15,10,9,0.42)] transition-transform duration-[260ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] will-change-transform ${
            isMobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {renderInnerContent(true)}
        </aside>
      </div>
    </>
  );
};

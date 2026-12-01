import { ArrowLeft } from 'lucide-react';
import { useNurseMate } from '../context/NurseMateContext';
import type { AppView } from '../types/nursemate';

const PORTAL_NAV: Array<{ id: AppView; label: string }> = [
  { id: 'nurse', label: '01 AI Nurse' },
  { id: 'therapist', label: '02 AI Therapist' },
  { id: 'hospitals', label: '03 Hospitals' },
  { id: 'sos', label: '04 Emergency' },
  { id: 'hub', label: 'Care Hub' },
];

export function ModuleChrome({
  title,
  subtitle,
  theme = 'dark',
}: {
  title: string;
  subtitle: string;
  theme?: 'dark' | 'sage' | 'emergency';
}) {
  const { activeView, navigateTo } = useNurseMate();

  const wrapperColors =
    theme === 'sage'
      ? 'border-[#132A22]/12 bg-[#EAE4D7]/70 text-[#132A22]'
      : theme === 'emergency'
        ? 'border-[#EF4444]/25 bg-[#181414] text-[#F6F3EC]'
        : 'border-[#F6F3EC]/12 bg-[#16231E] text-[#F6F3EC]';

  return (
    <div className={`border-b px-6 py-4 md:px-12 ${wrapperColors}`}>
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            data-cursor="Return"
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              theme === 'sage'
                ? 'border-[#132A22]/20 hover:bg-[#132A22] hover:text-[#F6F3EC]'
                : 'border-[#F6F3EC]/20 hover:border-[#B8F135] hover:text-[#B8F135]'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to World
          </button>
          <div>
            <h1 className="font-display text-lg font-semibold tracking-tight">{title}</h1>
            <p className="text-xs opacity-70">{subtitle}</p>
          </div>
        </div>

        <nav aria-label="Module switcher" className="flex flex-wrap items-center gap-1.5">
          {PORTAL_NAV.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? item.id === 'sos'
                      ? 'bg-[#DC2626] text-white'
                      : theme === 'sage'
                        ? 'bg-[#132A22] text-[#F6F3EC]'
                        : 'bg-[#B8F135] text-[#111413]'
                    : theme === 'sage'
                      ? 'text-[#132A22]/75 hover:bg-[#132A22]/10'
                      : 'text-[#F6F3EC]/75 hover:bg-[#F6F3EC]/10'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

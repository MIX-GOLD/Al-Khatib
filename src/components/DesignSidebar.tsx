import React from 'react';
import { Check } from 'lucide-react';
import { THEME_LIST } from '../data/themes';
import {
  CardStyle,
  ConnectorStyle,
  FamilyTreeDocument,
  LayoutDirection,
  ThemeId,
  TreeDesignConfig,
} from '../types/family';

interface DesignSidebarProps {
  doc: FamilyTreeDocument;
  onUpdateDesign: (patch: Partial<TreeDesignConfig>) => void;
}

export const DesignSidebar: React.FC<DesignSidebarProps> = ({
  doc,
  onUpdateDesign,
}) => {
  return (
    <aside
      aria-label="خيارات المظهر والتخطيط"
      className="no-print flex w-full lg:w-[320px] xl:w-[340px] shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-[#E2DAC9] bg-[#FBF9F5]"
    >
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {/* Themes */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold tracking-wide text-[#57534E]">
            السمة الفنية والألوان
          </h2>
          <div className="grid grid-cols-1 gap-2">
            {THEME_LIST.map((t) => {
              const active = doc.design.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdateDesign({ theme: t.id as ThemeId })}
                  aria-pressed={active}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-right transition-colors cursor-pointer ${
                    active
                      ? 'border-[#1E4D3B] bg-[#1E4D3B]/5'
                      : 'border-[#E2DAC9] bg-white hover:border-[#C4B8A0]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
                      style={{
                        backgroundColor: t.canvasBg,
                        borderColor: t.borderOuter,
                      }}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: t.maleAccent }}
                      />
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-[#1C1917]">{t.name}</div>
                      <div className="text-[11px] text-[#78716C]">{t.subtitle}</div>
                    </div>
                  </div>
                  {active && <Check className="h-4 w-4 text-[#1E4D3B] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <hr className="border-[#EAE2D3]" />

        {/* Layout Direction, Card Style & Connector Style */}
        <div className="space-y-4">
          <h2 className="text-xs font-bold tracking-wide text-[#57534E]">
            الهندسة والتخطيط
          </h2>

          <div>
            <span className="block text-xs font-medium text-[#44403C] mb-1.5">
              اتجاه الشجرة
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#EFE9DC] p-1">
              {(
                [
                  { id: 'vertical', label: 'عمودي (رأسية)' },
                  { id: 'horizontal', label: 'أفقي (يمين لليسار)' },
                ] as Array<{ id: LayoutDirection; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateDesign({ layoutDirection: opt.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    doc.design.layoutDirection === opt.id
                      ? 'bg-white text-[#1E4D3B] shadow-sm font-semibold'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#44403C] mb-1.5">
              نمط البطاقات
            </span>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#EFE9DC] p-1">
              {(
                [
                  { id: 'ornate', label: 'كلاسيكي' },
                  { id: 'medallion', label: 'ميدالية' },
                  { id: 'minimal', label: 'معماري' },
                ] as Array<{ id: CardStyle; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateDesign({ cardStyle: opt.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    doc.design.cardStyle === opt.id
                      ? 'bg-white text-[#1E4D3B] shadow-sm font-semibold'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#44403C] mb-1.5">
              شكل الروابط والفروع
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#EFE9DC] p-1">
              {(
                [
                  { id: 'curved', label: 'أغصان منحنية' },
                  { id: 'orthogonal', label: 'خطوط هندسية' },
                ] as Array<{ id: ConnectorStyle; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateDesign({ connectorStyle: opt.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    doc.design.connectorStyle === opt.id
                      ? 'bg-white text-[#1E4D3B] shadow-sm font-semibold'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <hr className="border-[#EAE2D3]" />

        {/* Border Toggle */}
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold tracking-wide text-[#57534E]">
            الزخرفة والإطار
          </h2>
          <label className="flex items-center justify-between rounded-lg border border-transparent px-2 py-1.5 text-xs text-[#1C1917] hover:bg-[#F3EFE6] cursor-pointer">
            <span>إطار وزخارف اللوحة التراثية</span>
            <input
              type="checkbox"
              checked={Boolean(doc.design.showOrnateBorder)}
              onChange={(e) =>
                onUpdateDesign({ showOrnateBorder: e.target.checked })
              }
              className="h-4 w-4 rounded border-[#C4B8A0] accent-[#1E4D3B] cursor-pointer"
            />
          </label>
        </div>
      </div>
    </aside>
  );
};

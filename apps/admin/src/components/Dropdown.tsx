import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface DropdownOption {
  value: string;
  label: string;
}

interface DropdownProps {
  options: DropdownOption[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** Show X to clear selection — use for filter chips */
  clearable?: boolean;
  icon?: React.ReactNode;
  /** Extra class on the trigger button */
  className?: string;
  /** Full-width trigger + popover (for form fields inside modals/panels) */
  fullWidth?: boolean;
  /** Show search input inside popover — auto-enabled when options.length >= 5 */
  searchable?: boolean;
}

export function Dropdown({
  options, value, onChange,
  placeholder = 'Select…',
  clearable = false,
  icon,
  className = '',
  fullWidth = false,
  searchable,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const selected = options.find((o) => o.value === value);
  const isSearchable = searchable ?? options.length >= 5;
  const visibleOptions = isSearchable && searchQ
    ? options.filter(o => o.label.toLowerCase().includes(searchQ.toLowerCase()))
    : options;
  const isActive = value !== '' && value !== 'all';

  const positionMenu = useCallback(() => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(fullWidth ? rect.width : Math.max(rect.width, 160), window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openBelow = spaceBelow >= 170 || spaceBelow >= spaceAbove;
    const maxHeight = Math.max(100, Math.min(280, openBelow ? spaceBelow : spaceAbove));
    setMenuStyle({ position: 'fixed', left, width, zIndex: 10000, ...(openBelow ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }), maxHeight });
  }, [fullWidth]);

  useEffect(() => {
    const fn = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false); setSearchQ('');
    };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  useEffect(() => {
    if (!open) return;
    positionMenu();
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, true);
    return () => {
      window.removeEventListener('resize', positionMenu);
      window.removeEventListener('scroll', positionMenu, true);
    };
  }, [open, positionMenu]);

  useEffect(() => {
    if (open && isSearchable) setTimeout(() => searchRef.current?.focus(), 50);
    if (!open) setSearchQ('');
  }, [open, isSearchable]);

  const triggerBase = `flex items-center gap-1.5 text-sm border transition-colors ${fullWidth ? 'w-full justify-between px-3 py-2' : 'px-3 py-1.5'}`;
  const triggerColor = isActive && !fullWidth
    ? 'border-[#6C55E8] bg-[#D8CCFF] text-[#6C55E8] font-medium rounded-lg'
    : 'border-[#E5E7EB] text-[#374151] hover:border-[#6C55E8] hover:text-[#6C55E8] rounded-lg bg-white';

  return (
    <div className={`relative ${fullWidth ? 'w-full' : ''}`} ref={ref}>
      <button
        type="button"
        onClick={() => { if (!open) positionMenu(); setOpen(o => !o); }}
        className={`${triggerBase} ${triggerColor} ${className}`}
      >
        {icon && <span className="flex-shrink-0">{icon}</span>}
        <span className={`truncate ${fullWidth ? 'flex-1 text-left text-[#111827]' : 'text-xs'}`}>
          {selected?.label ?? placeholder}
        </span>
        {clearable && isActive ? (
          <span
            onClick={(e) => { e.stopPropagation(); onChange(''); setOpen(false); }}
            className="ml-0.5 text-[#9CA3AF] hover:text-red-500 transition-colors flex-shrink-0"
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </span>
        ) : (
          <svg className="w-3.5 h-3.5 text-[#9CA3AF] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        )}
      </button>

      {open && createPortal(
        <div ref={menuRef} style={menuStyle} className="flex flex-col overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-lg">
          {isSearchable && (
            <div className="flex-shrink-0 p-2 border-b border-[#F3F4F6]">
              <input
                ref={searchRef}
                type="text"
                value={searchQ}
                onChange={e => setSearchQ(e.target.value)}
                placeholder="Search…"
                className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#6C55E8] text-[#374151]"
                onClick={e => e.stopPropagation()}
              />
            </div>
          )}
          <div className="min-h-0 overflow-y-auto py-1.5" style={{ maxHeight: Math.max(40, Number(menuStyle.maxHeight ?? 280) - (isSearchable ? 48 : 8)) }}>
            {visibleOptions.length === 0 ? (
              <p className="px-3.5 py-2 text-xs text-[#9CA3AF]">No results</p>
            ) : visibleOptions.map((opt) => {
              const sel = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => { onChange(opt.value); setOpen(false); setSearchQ(''); }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-sm transition-colors ${
                    sel ? 'text-[#6C55E8] font-medium bg-[#F3F0FE]' : 'text-[#374151] hover:bg-[#F8F9FA]'
                  }`}
                >
                  <span>{opt.label}</span>
                  {sel && (
                    <svg className="w-3.5 h-3.5 text-[#6C55E8] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}


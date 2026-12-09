import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface DropdownOption {
  value: string;
  label: string;
}

export interface DropdownProps {
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  clearable?: boolean;
  icon?: ReactNode;
  className?: string;
  fullWidth?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  ariaLabel?: string;
  inactiveValues?: string[];
}

/** Shared Moffu select/filter control with viewport-safe menu placement. */
export function Dropdown({
  options,
  value,
  onChange,
  placeholder = 'Select…',
  clearable = false,
  icon,
  className = '',
  fullWidth = false,
  disabled = false,
  searchable,
  ariaLabel,
  inactiveValues = [],
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const listboxId = useId();
  const [query, setQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selected = options.find(option => option.value === value);
  const active = clearable && value !== '' && value !== 'all' && !inactiveValues.includes(value);
  const isSearchable = searchable ?? options.length >= 8;
  const visibleOptions = useMemo(() => isSearchable && query
    ? options.filter(option => option.label.toLowerCase().includes(query.toLowerCase()))
    : options, [isSearchable, options, query]);

  const positionMenu = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(fullWidth ? rect.width : Math.max(rect.width, 160), window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const below = window.innerHeight - rect.bottom - 8;
    const above = rect.top - 8;
    const openBelow = below >= 180 || below >= above;
    const maxHeight = Math.max(120, Math.min(280, openBelow ? below : above));
    setMenuStyle({ position: 'fixed', left, width, zIndex: 10000, maxHeight,
      ...(openBelow ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }) });
  }, [fullWidth]);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    setQuery('');
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  useEffect(() => {
    const handlePointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      close();
    };
    document.addEventListener('mousedown', handlePointer);
    return () => document.removeEventListener('mousedown', handlePointer);
  }, [close]);

  useEffect(() => {
    if (!open) { setMenuStyle(null); return; }
    positionMenu();
    const reposition = () => positionMenu();
    window.addEventListener('resize', reposition);
    document.addEventListener('scroll', reposition, true);
    const focusTarget = () => {
      if (isSearchable) searchRef.current?.focus();
      else {
        const index = visibleOptions.findIndex(option => option.value === value);
        optionRefs.current[index >= 0 ? index : 0]?.focus();
      }
    };
    requestAnimationFrame(focusTarget);
    return () => {
      window.removeEventListener('resize', reposition);
      document.removeEventListener('scroll', reposition, true);
    };
  }, [open, positionMenu, isSearchable, value, visibleOptions]);

  function openMenu() {
    if (disabled) return;
    positionMenu();
    setOpen(true);
  }

  function moveFocus(index: number) {
    const next = Math.max(0, Math.min(index, visibleOptions.length - 1));
    optionRefs.current[next]?.focus();
  }

  return (
    <div ref={rootRef} className={`relative inline-flex min-w-0 items-center gap-1 ${fullWidth ? 'w-full' : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => open ? close() : openMenu()}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (!open) openMenu();
          } else if (event.key === 'Escape' && open) {
            event.preventDefault(); close(true);
          }
        }}
        className={`inline-flex min-w-0 items-center gap-1.5 rounded-lg border bg-white font-medium text-[#374151] transition-colors duration-150 hover:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 ${fullWidth ? 'h-10 w-full justify-between px-3 text-sm' : 'h-9 whitespace-nowrap px-3 text-sm'} ${active ? 'border-brand-500 text-brand-700' : 'border-neutral-300'} ${className}`}
      >
        {icon && <span className="flex-shrink-0" aria-hidden="true">{icon}</span>}
        <span className={`min-w-0 truncate ${fullWidth ? 'flex-1 text-left' : ''}`}>{selected?.label ?? placeholder}</span>
        <svg className="h-3.5 w-3.5 flex-shrink-0 text-[#9CA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {active && (
        <button type="button" aria-label={`Clear ${selected?.label ?? 'filter'}`} onClick={() => { onChange(''); close(); }}
          className="inline-flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-[#6B7280] hover:bg-neutral-100 hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      )}

      {open && menuStyle && createPortal(
        <div ref={menuRef} style={menuStyle}
          onKeyDown={event => {
            if (event.key === 'Escape') { event.preventDefault(); close(true); }
            else if (event.key === 'ArrowDown') { event.preventDefault(); moveFocus(optionRefs.current.findIndex(option => option === document.activeElement) + 1); }
            else if (event.key === 'ArrowUp') { event.preventDefault(); moveFocus(optionRefs.current.findIndex(option => option === document.activeElement) - 1); }
            else if (event.key === 'Home') { event.preventDefault(); moveFocus(0); }
            else if (event.key === 'End') { event.preventDefault(); moveFocus(visibleOptions.length - 1); }
          }}
          className="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-lg">
          {isSearchable && (
            <div className="flex-shrink-0 border-b border-neutral-100 p-2">
              <input ref={searchRef} type="search" value={query} onChange={event => setQuery(event.target.value)}
                placeholder="Search options…" aria-label={`Search ${placeholder.toLowerCase()}`}
                className="h-8 w-full rounded-md border border-neutral-300 px-2.5 text-xs text-[#374151] outline-none focus-visible:ring-2 focus-visible:ring-brand-500" />
            </div>
          )}
          <div id={listboxId} role="listbox" aria-label={ariaLabel ?? placeholder} className="min-h-0 overflow-y-auto py-1" style={{ maxHeight: Math.max(60, Number(menuStyle.maxHeight ?? 280) - (isSearchable ? 48 : 8)) }}>
            {visibleOptions.length === 0 ? (
              <p className="px-3 py-2 text-xs text-[#6B7280]">No options found</p>
            ) : visibleOptions.map((option, index) => {
              const isSelected = option.value === value;
              return (
                <button key={option.value} ref={node => { optionRefs.current[index] = node; }} type="button" role="option" aria-selected={isSelected}
                  tabIndex={-1} onClick={() => { onChange(option.value); close(true); }}
                  className={`flex min-h-8 w-full items-center justify-between gap-3 px-3 text-left text-sm focus-visible:outline-none focus-visible:bg-brand-50 ${isSelected ? 'bg-brand-50 font-medium text-brand-700' : 'text-[#374151] hover:bg-neutral-50'}`}>
                  <span className="truncate">{option.label}</span>
                  {isSelected && <svg className="h-3.5 w-3.5 flex-shrink-0 text-brand-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>}
                </button>
              );
            })}
          </div>
        </div>, document.body,
      )}
    </div>
  );
}

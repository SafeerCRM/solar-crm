'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

export type SearchableOption = {
  value: string;
  label: string;
  description?: string;
  searchText?: string;
};

type Props = {
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  allowClear?: boolean;
  ariaLabel?: string;
};

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search by name...',
  emptyLabel = 'No matching records found.',
  loading = false,
  disabled = false,
  allowClear = true,
  ariaLabel = 'Search and select',
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const listId = useId();

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);

  const selected = options.find(
    (option) => option.value === value,
  );

  const terms = search
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const filteredOptions = options.filter((option) => {
    const searchable = [
      option.label,
      option.description,
      option.searchText,
      option.value,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return terms.every((term) =>
      searchable.includes(term),
    );
  });

  const visibleOptions: SearchableOption[] =
    allowClear && !search.trim()
      ? [
          {
            value: '',
            label: placeholder,
          },
          ...filteredOptions,
        ]
      : filteredOptions;

  useEffect(() => {
    if (!open) return;

    searchRef.current?.focus();

    const handleOutsideClick = (
      event: PointerEvent,
    ) => {
      if (
        rootRef.current &&
        !rootRef.current.contains(
          event.target as Node,
        )
      ) {
        setOpen(false);
      }
    };

    document.addEventListener(
      'pointerdown',
      handleOutsideClick,
    );

    return () => {
      document.removeEventListener(
        'pointerdown',
        handleOutsideClick,
      );
    };
  }, [open]);

  useEffect(() => {
    if (disabled || loading) {
      setOpen(false);
    }
  }, [disabled, loading]);

  useEffect(() => {
    if (activeIndex < 0) return;

    document
      .getElementById(
        `${listId}-option-${activeIndex}`,
      )
      ?.scrollIntoView({
        block: 'nearest',
      });
  }, [activeIndex, listId]);

  const close = () => {
    setOpen(false);
    setSearch('');
    setActiveIndex(-1);
  };

  const selectOption = (
    option: SearchableOption,
  ) => {
    onChange(option.value);
    close();
    triggerRef.current?.focus();
  };

  const openDropdown = () => {
    if (disabled || loading) return;

    setSearch('');
    setActiveIndex(-1);
    setOpen(true);
  };

  return (
    <div
      ref={rootRef}
      className="relative min-w-0"
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(
            event.relatedTarget as Node,
          )
        ) {
          close();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          close();
          triggerRef.current?.focus();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled || loading}
        onClick={() =>
          open ? close() : openDropdown()
        }
        onKeyDown={(event) => {
          if (
            !open &&
            event.key === 'ArrowDown'
          ) {
            event.preventDefault();
            openDropdown();
          }
        }}
        className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border bg-white px-3 py-2.5 text-left text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-70 ${
          open
            ? 'border-blue-500 ring-2 ring-blue-100'
            : 'border-slate-300'
        }`}
      >
        <div className="min-w-0 flex-1">
          <p
            className={`truncate ${
              selected
                ? 'font-medium text-slate-900'
                : 'text-slate-500'
            }`}
          >
            {loading
              ? 'Loading options...'
              : selected?.label ||
                (value
                  ? 'Selected record unavailable'
                  : placeholder)}
          </p>

          {selected?.description && (
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {selected.description}
            </p>
          )}
        </div>

        <svg
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        >
          <path
            d="m5 7.5 5 5 5-5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 p-2">
            <input
              ref={searchRef}
              type="text"
              role="combobox"
              aria-label={searchPlaceholder}
              aria-expanded={true}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={
                activeIndex >= 0 &&
                activeIndex < visibleOptions.length
                  ? `${listId}-option-${activeIndex}`
                  : undefined
              }
              autoComplete="off"
              placeholder={searchPlaceholder}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setActiveIndex(-1);
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();

                  setActiveIndex((previous) =>
                    Math.min(
                      previous + 1,
                      visibleOptions.length - 1,
                    ),
                  );
                }

                if (event.key === 'ArrowUp') {
                  event.preventDefault();

                  setActiveIndex((previous) =>
                    Math.max(previous - 1, 0),
                  );
                }

                if (
                  event.key === 'Enter' &&
                  activeIndex >= 0 &&
                  visibleOptions[activeIndex]
                ) {
                  event.preventDefault();

                  selectOption(
                    visibleOptions[activeIndex],
                  );
                }
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base outline-none focus:border-blue-500 sm:text-sm"
            />
          </div>

          <div
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            className="max-h-64 overflow-y-auto overscroll-contain p-1"
          >
            {visibleOptions.length === 0 && (
              <p className="px-3 py-5 text-center text-sm text-slate-500">
                {emptyLabel}
              </p>
            )}

            {visibleOptions.map(
              (option, index) => {
                const isSelected =
                  option.value === value;

                return (
                  <button
                    key={option.value}
                    id={`${listId}-option-${index}`}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={isSelected}
                    onMouseDown={(event) =>
                      event.preventDefault()
                    }
                    onMouseEnter={() =>
                      setActiveIndex(index)
                    }
                    onClick={() =>
                      selectOption(option)
                    }
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-3 text-left transition ${
                      isSelected
                        ? 'bg-blue-50 text-blue-800'
                        : activeIndex === index
                          ? 'bg-slate-100 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">
                        {option.label}
                      </p>

                      {option.description && (
                        <p className="mt-1 break-words text-xs text-slate-500">
                          {option.description}
                        </p>
                      )}
                    </div>

                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="shrink-0 font-bold text-blue-600"
                      >
                        ✓
                      </span>
                    )}
                  </button>
                );
              },
            )}
          </div>

          <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
            {filteredOptions.length} of{' '}
            {options.length} options
          </div>
        </div>
      )}
    </div>
  );
}

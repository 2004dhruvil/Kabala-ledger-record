"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Plus, Search } from "lucide-react";

export interface SelectOption {
  id: string;
  label: string;
  sublabel?: string;
}

interface SearchableSelectProps {
  label?: string;
  placeholder?: string;
  options: SelectOption[];
  value: string;
  onChange: (id: string) => void;
  onAddNew?: () => void;
  addNewLabel?: string;
  required?: boolean;
  disabled?: boolean;
}

export function SearchableSelect({
  label,
  placeholder = "Select...",
  options,
  value,
  onChange,
  onAddNew,
  addNewLabel = "+ Add New",
  required,
  disabled,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((o) => o.id === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setQuery("");
    }
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <label className="block text-sm font-semibold text-stone-700 mb-1.5">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-left flex items-center justify-between gap-2 text-base hover:border-emerald-600 disabled:bg-stone-100"
      >
        <div className="truncate">
          {selected ? (
            <span>
              <span className="font-semibold text-stone-900">{selected.label}</span>
              {selected.sublabel && (
                <span className="text-stone-500 text-sm ml-1.5">({selected.sublabel})</span>
              )}
            </span>
          ) : (
            <span className="text-stone-400">{placeholder}</span>
          )}
        </div>
        <ChevronDown className="w-5 h-5 text-stone-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full bg-white border border-stone-300 rounded-xl shadow-xl overflow-hidden">
          <div className="p-2 border-b border-stone-200 flex items-center gap-2 bg-stone-50">
            <Search className="w-4 h-4 text-stone-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type to search..."
              className="w-full bg-transparent text-base py-1 outline-none"
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
                if (e.key === "Enter" && filtered.length > 0) {
                  e.preventDefault();
                  onChange(filtered[0].id);
                  setOpen(false);
                }
              }}
            />
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-stone-100">
            {filtered.length === 0 ? (
              <div className="p-3 text-sm text-stone-500 text-center">No matches</div>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChange(opt.id);
                    setOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 text-left hover:bg-emerald-50 flex items-center justify-between ${
                    opt.id === value ? "bg-emerald-50 font-semibold text-emerald-900" : ""
                  }`}
                >
                  <span className="text-base">{opt.label}</span>
                  {opt.sublabel && (
                    <span className="text-xs text-stone-500 ml-2 shrink-0">{opt.sublabel}</span>
                  )}
                </button>
              ))
            )}
          </div>

          {onAddNew && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddNew();
              }}
              className="w-full px-3.5 py-3 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-sm border-t border-amber-200 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{addNewLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}


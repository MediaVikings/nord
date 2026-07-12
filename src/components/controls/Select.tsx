"use client";

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}

/** Compact labelled dropdown for enum-valued layer properties. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: SelectProps<T>) {
  return (
    <label className="block select-none">
      <div className="mb-1 text-xs uppercase tracking-wide text-ink-dim">
        {label}
      </div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="w-full rounded-md border border-panel-line bg-panel px-2 py-1.5 text-sm capitalize text-ink outline-none focus:border-accent"
      >
        {options.map((opt) => (
          <option key={opt} value={opt} className="capitalize">
            {opt}
          </option>
        ))}
      </select>
    </label>
  );
}

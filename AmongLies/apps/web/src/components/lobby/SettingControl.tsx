"use client";

import type { GameSettingSchema, Locale } from "@amonglies/shared";

interface Props {
  schema: GameSettingSchema;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled: boolean;
  locale: Locale;
  /** Para los controles sin texto propio (deslizador, interruptor). */
  ariaLabel?: string;
}

/** Un ajuste del schema de un juego: deslizador, interruptor u opciones. */
export function SettingControl({ schema, value, onChange, disabled, locale, ariaLabel }: Props) {
  if (schema.type === "number") {
    return (
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={schema.min}
          max={schema.max}
          value={value as number}
          onChange={(e) => onChange(Number(e.target.value))}
          disabled={disabled}
          aria-label={ariaLabel}
          className="flex-1 accent-primary"
        />
        <span className="text-sm font-mono text-primary min-w-8 text-right">
          {value === 0 && schema.zeroLabel ? schema.zeroLabel[locale] : (value as number)}
        </span>
      </div>
    );
  }
  if (schema.type === "boolean") {
    return (
      <button
        role="switch"
        aria-checked={value === true}
        aria-label={ariaLabel}
        onClick={() => onChange(value !== true)}
        disabled={disabled}
        className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed ${
          value === true ? "bg-primary" : "bg-bg-surface-light border border-border"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
            value === true ? "translate-x-5" : ""
          }`}
        />
      </button>
    );
  }
  return (
    <div className="flex gap-2 flex-wrap">
      {schema.options?.map((opt) => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          disabled={disabled}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
            value === opt.value
              ? "bg-primary text-white"
              : "bg-bg-surface-light text-text-secondary hover:text-text-primary border border-border"
          } disabled:cursor-not-allowed`}
        >
          {opt.label[locale]}
        </button>
      ))}
    </div>
  );
}

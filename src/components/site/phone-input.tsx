"use client";

import { ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type PhoneCountryOption = { code: string; name: string; dial: string };

/** 🇮🇳 from "IN" (shows as letters on systems without flag emoji, e.g. Windows). */
export const flagEmoji = (code: string) => String.fromCodePoint(...[...code.toUpperCase()].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65));

/**
 * Country code picker + local number. The real <select> sits invisibly on top of a compact
 * "🇮🇳 +91" label, so it keeps native keyboard, mobile and screen-reader behaviour.
 */
export function PhoneInput({ id, options, country, onCountryChange, defaultValue, invalid, describedBy }: {
  id: string;
  options: PhoneCountryOption[];
  country: string;
  onCountryChange: (code: string) => void;
  defaultValue?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const selected = options.find((option) => option.code === country) ?? options[0];
  return (
    <div className="flex gap-2">
      <div className={cn("relative flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-input bg-transparent px-2.5 text-sm shadow-xs has-[select:focus-visible]:border-ring has-[select:focus-visible]:ring-[3px] has-[select:focus-visible]:ring-ring/50", invalid && "border-destructive")}>
        <span aria-hidden="true" className="text-base leading-none">{flagEmoji(selected.code)}</span>
        <span aria-hidden="true" className="tabular-nums">{selected.dial}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        {/* Uncontrolled and re-keyed on change: survives React's form reset after a server action. */}
        <select
          key={selected.code}
          name="phoneCountry"
          defaultValue={selected.code}
          onChange={(event) => onCountryChange(event.target.value)}
          aria-label="Country code for phone number"
          autoComplete="tel-country-code"
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          {options.map((option) => <option key={option.code} value={option.code}>{option.name} ({option.dial})</option>)}
        </select>
      </div>
      <Input
        id={id}
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        defaultValue={defaultValue}
        maxLength={25}
        placeholder={selected.code === "IN" ? "98765 43210" : "Phone number"}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        required
        className="min-w-0 flex-1"
      />
    </div>
  );
}

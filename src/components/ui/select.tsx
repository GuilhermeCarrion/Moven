"use client";

import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type SelectOption = { value: string; label: string };

/**
 * Select do sistema. Em formulário funciona como o nativo: `name` e `required` valem no FormData
 * e na validação, e o reset do form (botão "Limpar") volta para o valor inicial.
 */
export function Select({
  id,
  name,
  value,
  defaultValue = "",
  onValueChange,
  options,
  placeholder = "Selecione...",
  required,
  className = "",
  "aria-label": ariaLabel,
}: {
  id?: string;
  name?: string;
  value?: string; // controlado; sem ele, o próprio select guarda o valor
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  required?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const [inner, setInner] = useState(defaultValue);
  const trigger = useRef<HTMLButtonElement>(null);
  const controlled = value !== undefined;

  // o reset do form não chega no estado do React
  useEffect(() => {
    const form = trigger.current?.closest("form");
    if (!form || controlled) return;
    const onReset = () => setInner(defaultValue);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [controlled, defaultValue]);

  return (
    <SelectPrimitive.Root
      name={name}
      required={required}
      items={options}
      // modal={false}: não mexe no scroll da página nem briga com o Modal em volta
      modal={false}
      value={(controlled ? value : inner) || null}
      onValueChange={(next) => {
        setInner(next ?? "");
        onValueChange?.(next ?? "");
      }}
    >
      <SelectPrimitive.Trigger
        ref={trigger}
        id={id}
        aria-label={ariaLabel}
        className={`group flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--mv-line)] bg-[var(--mv-field)] px-3 text-left text-base text-[var(--mv-text)] outline-none transition-colors hover:bg-[var(--mv-brand-50)] focus-visible:border-[var(--mv-brand)] focus-visible:ring-4 focus-visible:ring-[var(--mv-brand)]/15 data-[popup-open]:border-[var(--mv-brand)] data-[popup-open]:ring-4 data-[popup-open]:ring-[var(--mv-brand)]/15 ${className}`}
      >
        {/* valor fora das opções (lista ainda carregando): sem isto apareceria o id cru */}
        <SelectPrimitive.Value className="min-w-0 truncate data-[placeholder]:text-[var(--mv-text-soft)]">
          {(v: string | null) => options.find((o) => o.value === v)?.label ?? placeholder}
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon className="flex-shrink-0 text-[var(--mv-text-soft)] transition-transform group-data-[popup-open]:rotate-180">
          <ChevronDown className="h-[18px] w-[18px]" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      {/* dentro do .mv-app para herdar os tokens, a cor da academia e o tema (como o Modal) */}
      <SelectPrimitive.Portal
        container={typeof document === "undefined" ? undefined : document.querySelector<HTMLElement>(".mv-app")}
      >
        <SelectPrimitive.Positioner alignItemWithTrigger={false} sideOffset={6} className="z-[80] outline-none">
          <SelectPrimitive.Popup className="w-[var(--anchor-width)] min-w-40 overflow-hidden rounded-2xl border border-[var(--mv-line)] bg-[var(--mv-surface)] shadow-[0_18px_40px_-16px_rgb(11_21_48/0.45)] outline-none transition-[opacity,transform] duration-150 data-[ending-style]:opacity-0 data-[starting-style]:-translate-y-1 data-[starting-style]:opacity-0 motion-reduce:transition-none">
            <SelectPrimitive.List className="max-h-[min(var(--available-height),18rem)] overflow-y-auto p-1">
              {options.map((o) => (
                <SelectPrimitive.Item
                  key={o.value}
                  value={o.value}
                  className="flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-xl px-3 py-2 text-sm text-[var(--mv-text)] outline-none data-[highlighted]:bg-[var(--mv-brand-50)] data-[selected]:font-semibold data-[selected]:text-[var(--mv-brand-700)] sm:min-h-10"
                >
                  <SelectPrimitive.ItemText className="min-w-0 flex-1 truncate">{o.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator>
                    <Check className="h-4 w-4 flex-shrink-0" />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
              {!options.length && (
                <p className="px-3 py-2.5 text-sm text-[var(--mv-text-soft)]">Nenhuma opção</p>
              )}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

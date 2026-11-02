"use client";

import { DashCard } from "@/components/dashboard/DashCard";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useUpdateSettings } from "@/hooks/useSettings";
import { apiError } from "@/lib/apiError";
import { BRAND_PALETTES, DEFAULT_BRAND } from "@/lib/brand";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const chip =
  "flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors";
const chipOn = "border-[var(--mv-brand)] bg-[var(--mv-brand-50)] text-[var(--mv-text)]";
const chipOff =
  "border-[var(--mv-line)] text-[var(--mv-text-soft)] hover:bg-[var(--mv-brand-50)] hover:text-[var(--mv-text)]";

export function BrandColorCard({ saved }: { saved: string | null }) {
  const { setBrandColor } = useAuth();
  const update = useUpdateSettings();
  const current = saved ?? DEFAULT_BRAND;
  const [draft, setDraft] = useState(current);
  const savedRef = useRef(current);

  // Prévia: o painel inteiro veste a cor enquanto escolhe; sair sem salvar volta para a salva
  useEffect(() => setBrandColor(draft), [draft, setBrandColor]);
  useEffect(() => () => setBrandColor(savedRef.current), [setBrandColor]);

  const save = () =>
    update.mutate(
      { brandColor: draft },
      {
        onSuccess: () => {
          savedRef.current = draft;
          toast.success("Cor da academia salva");
        },
        onError: (e) => toast.error(apiError(e)),
      },
    );

  const custom = !BRAND_PALETTES.some((p) => p.color === draft);

  return (
    <DashCard
      title="Cor da academia"
      subtitle="Vale para o painel e o portal do aluno. A tela de login continua com a cor do Moven."
    >
      <div className="flex flex-wrap gap-2">
        {BRAND_PALETTES.map((p) => (
          <button
            key={p.color}
            type="button"
            onClick={() => setDraft(p.color)}
            aria-pressed={draft === p.color}
            className={`${chip} ${draft === p.color ? chipOn : chipOff}`}
          >
            <span aria-hidden className="h-4 w-4 rounded-full" style={{ background: p.color }} />
            {p.name}
          </button>
        ))}
        <label className={`${chip} cursor-pointer ${custom ? chipOn : chipOff}`}>
          <input
            type="color"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="h-5 w-5 cursor-pointer rounded-full border-0 bg-transparent p-0 [&::-moz-color-swatch]:rounded-full [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-0"
          />
          Personalizada
        </label>
      </div>
      <p className="mt-3 text-sm text-[var(--mv-text-soft)]">
        Cores muito claras podem dificultar a leitura do texto branco nos botões.
      </p>
      <Button
        onClick={save}
        disabled={update.isPending || draft === current}
        className="mt-4 w-full"
      >
        {update.isPending ? "Salvando..." : "Salvar cor"}
      </Button>
    </DashCard>
  );
}

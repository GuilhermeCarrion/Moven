"use client";

import { apiError } from "@/lib/apiError";
import { AlertTriangle, Ban, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

/**
 * Confirmação de ação perigosa (cancelar, inativar, excluir...). Com `error`, o mesmo diálogo vira
 * o aviso de "não é possível" vindo da API, e sobra só o botão de fechar.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirmar",
  cancelLabel = "Voltar",
  onConfirm,
  onCancel,
  pending = false,
  error,
  children,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  pending?: boolean;
  error?: string | null;
  children?: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Esc fecha (menos durante o envio)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !pending && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending, onCancel]);

  if (!mounted || !open) return null;

  return createPortal(
    <>
      <div
        className="animate-in fade-in-0 fixed inset-0 z-[60] bg-[rgb(11_21_48/0.22)] backdrop-blur-[2px]"
        onClick={() => !pending && onCancel()}
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        className="animate-in slide-in-from-bottom-6 sm:zoom-in-95 fixed inset-x-0 bottom-0 z-[70] rounded-t-[28px] border border-[var(--mv-glass-line)] bg-[var(--mv-surface)]/85 p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-[inset_0_1px_0_var(--mv-glass-hi),0_30px_60px_-20px_var(--mv-glass-shadow)] backdrop-blur-2xl backdrop-saturate-150 sm:inset-0 sm:m-auto sm:h-fit sm:max-w-sm sm:rounded-[28px] sm:pb-6"
      >
        <div
          className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full ${
            error ? "bg-red-500/15" : "bg-amber-500/15"
          }`}
        >
          {error ? (
            <Ban className="h-6 w-6 text-red-600 dark:text-red-400" />
          ) : (
            <AlertTriangle className="h-6 w-6 text-amber-600 dark:text-amber-400" />
          )}
        </div>
        <h3 id="confirm-title" className="text-center text-lg font-bold text-[var(--mv-text)]">
          {title}
        </h3>
        <p id="confirm-message" className="mt-2 text-center text-[var(--mv-text-soft)]">
          {message}
        </p>
        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-red-500/10 p-3 text-center text-sm font-medium text-red-700 dark:text-red-300"
          >
            {error}
          </p>
        ) : (
          children
        )}
        {/* celular: empilhado, ação em cima e "Voltar" embaixo */}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row">
          <button
            onClick={onCancel}
            disabled={pending}
            className="h-12 rounded-xl border border-[var(--mv-line)] bg-[var(--mv-surface)] font-semibold text-[var(--mv-text)] transition-colors hover:bg-[var(--mv-brand-50)] disabled:opacity-60 sm:flex-1"
          >
            {error ? "Entendi" : cancelLabel}
          </button>
          {!error && (
            <button
              onClick={onConfirm}
              disabled={pending}
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-red-600 font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-70 sm:flex-1"
            >
              {pending && <Loader2 className="h-[18px] w-[18px] animate-spin" />}
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </>,
    // dentro do .mv-app para herdar tokens, cor da academia e tema
    document.querySelector(".mv-app") ?? document.body,
  );
}

type DangerAction = {
  title: string;
  message: string;
  confirmLabel: string;
  action: () => Promise<unknown>;
  success: string; // toast quando der certo
};

/**
 * Padrão das ações perigosas: `confirm({...})` abre o diálogo; a ação só roda no "confirmar",
 * e o erro da API (ex.: "possui movimentações") aparece dentro do próprio diálogo.
 * Renderize `dialog` uma vez na tela.
 */
export function useConfirmAction() {
  const [ask, setAsk] = useState<DangerAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const run = async () => {
    if (!ask) return;
    setPending(true);
    try {
      await ask.action();
      toast.success(ask.success);
      setAsk(null);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setPending(false);
    }
  };

  return {
    confirm: (a: DangerAction) => {
      setError(null);
      setAsk(a);
    },
    dialog: (
      <ConfirmDialog
        open={!!ask}
        title={ask?.title ?? ""}
        message={ask?.message ?? ""}
        confirmLabel={ask?.confirmLabel}
        pending={pending}
        error={error}
        onConfirm={run}
        onCancel={() => setAsk(null)}
      />
    ),
  };
}

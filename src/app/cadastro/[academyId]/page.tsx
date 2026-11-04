"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, Check, Copy, Loader2, MessageCircle } from "lucide-react";
import { CloudField } from "@/components/landing/CloudField";
import { MovenLogo } from "@/components/layout/MovenLogo";
import { StudentForm } from "@/components/students/StudentForm";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { apiError } from "@/lib/apiError";
import { apiPublic } from "@/lib/axios";
import { DEFAULT_BRAND } from "@/lib/brand";

const WHATS_TEXT =
  "Terminei meu cadastro! Vamos marcar minha aula experimental?";
const FORM_ID = "cadastro";

type Academy = { name: string; brandColor: string | null };
type Credentials = { cpf: string; birthDate: string };

// O cadastro é para uma academia: o nome e a cor dela vêm na frente. No celular o painel é
// baixo, para o formulário aparecer logo (mesmo desenho do login do portal).
export default function CadastroPage() {
  const { academyId } = useParams<{ academyId: string }>();
  const router = useRouter();
  const [academy, setAcademy] = useState<Academy | null>();
  // Só em memória: o botão do portal entra com o que a pessoa acabou de digitar
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [sending, setSending] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    apiPublic
      .get<Academy>(`/public/academies/${academyId}`)
      .then((r) => setAcademy(r.data))
      .catch(() => setAcademy(null));
  }, [academyId]);

  const submit = async (data: Record<string, unknown>) => {
    setSending(true);
    try {
      await apiPublic.post(`/public/academies/${academyId}/students`, data);
      setCredentials({
        cpf: data.cpf as string,
        birthDate: data.birthDate as string,
      });
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSending(false);
    }
  };

  const openPortal = async () => {
    setOpening(true);
    try {
      await apiPublic.post("/student/login", credentials);
      router.push("/aluno/aulas");
    } catch {
      router.push("/aluno/login"); // não entrou sozinho: entra digitando
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(WHATS_TEXT);
    toast.success("Texto copiado!");
  };

  // espera a cor para não piscar o azul antes da cor da academia
  if (academy === undefined) return <div className="mv-app min-h-svh" />;

  if (academy === null)
    return (
      <div className="mv-app flex min-h-svh flex-col items-center justify-center gap-6 px-6 text-center">
        <MovenLogo />
        <div>
          <h1 className="text-2xl font-bold text-[var(--mv-text)]">
            Link de cadastro inválido
          </h1>
          <p className="mt-2 text-[var(--mv-text-soft)]">
            Não encontramos esta academia. Peça o link certo na recepção.
          </p>
        </div>
      </div>
    );

  return (
    <div
      className="mv-app min-h-svh lg:grid lg:grid-cols-2"
      style={
        {
          "--mv-brand": academy.brandColor ?? DEFAULT_BRAND,
        } as React.CSSProperties
      }
    >
      <aside className="relative m-2 flex flex-col overflow-hidden rounded-[24px] border border-[var(--mv-line)] bg-[var(--mv-panel)] sm:m-3 lg:sticky lg:top-3 lg:h-[calc(100svh-24px)] lg:rounded-[32px]">
        {/* sem o M: o texto fica por cima das nuvens, e aqui o destaque é a academia */}
        <div
          className="absolute inset-0"
          style={{ "--mv-ambient-alpha": 0.55 } as React.CSSProperties}
        >
          <CloudField ambient spotlight={false} />
        </div>

        <div className="relative flex items-center justify-between p-4 sm:p-6 lg:p-8">
          <MovenLogo />
          <ThemeToggle />
        </div>

        <div className="relative px-6 pb-7 text-center lg:mt-[12svh]">
          <span className="mv-mono inline-flex items-center gap-2 rounded-full border border-[var(--mv-line)] bg-[var(--mv-bg)]/60 px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-[var(--mv-text-soft)] backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--mv-brand)]" />
            Cadastro de aluno
          </span>
          <h1 className="mt-4 break-words text-4xl font-bold leading-[1.05] tracking-[-0.04em] text-[var(--mv-text)] sm:text-5xl lg:text-6xl">
            {academy.name}
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-[var(--mv-text-soft)]">
            {credentials
              ? "Você já faz parte desta academia."
              : "Você está se cadastrando nesta academia."}
          </p>
        </div>
      </aside>

      <main className="flex justify-center px-5 pb-12 pt-6 sm:px-8 lg:items-center lg:py-12">
        <div className="w-full max-w-[480px]">
          {credentials ? (
            <>
              <div className="text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <Check className="h-7 w-7" />
                </span>
                <h2 className="mt-4 text-3xl font-bold tracking-tight text-[var(--mv-text)]">
                  Cadastro concluído!
                </h2>
                <p className="mt-2 text-[var(--mv-text-soft)]">
                  Você já pode ver a agenda da academia no portal do aluno.
                </p>
              </div>

              <Button
                onClick={openPortal}
                disabled={opening}
                className="mt-6 h-12 w-full text-base"
              >
                {opening ? (
                  <Loader2 className="h-[18px] w-[18px] animate-spin" />
                ) : (
                  <CalendarDays className="h-[18px] w-[18px]" />
                )}
                Ver agenda da academia
              </Button>
              <p className="mt-3 text-center text-sm text-[var(--mv-text-soft)]">
                Para entrar depois, use seu CPF e sua data de nascimento.
              </p>

              <div className="my-8 h-px bg-[var(--mv-line)]" />

              <h3 className="font-semibold text-[var(--mv-text)]">
                Marque sua aula experimental
              </h3>
              <p className="mt-1 text-sm text-[var(--mv-text-soft)]">
                Volte ao WhatsApp da academia para combinar com um profissional.
              </p>
              <p className="mt-4 rounded-2xl border border-[var(--mv-line)] bg-[var(--mv-surface)] p-4 text-[var(--mv-text)]">
                “{WHATS_TEXT}”
              </p>
              <Button
                variant="secondary"
                onClick={copy}
                className="mt-3 w-full"
              >
                <Copy className="h-4 w-4" /> Copiar mensagem
              </Button>
              <p className="mt-3 flex items-center justify-center gap-1.5 text-sm text-[var(--mv-text-soft)]">
                <MessageCircle className="h-4 w-4" /> Cole no WhatsApp da
                academia
              </p>
            </>
          ) : (
            <>
              <h2 className="text-3xl font-bold tracking-tight text-[var(--mv-text)]">
                Fazer meu cadastro
              </h2>
              <p className="mb-7 mt-2 text-[var(--mv-text-soft)]">
                Preencha seus dados para começar.
              </p>

              <StudentForm formId={FORM_ID} requireBirthDate onSubmit={submit} />

              <Button
                type="submit"
                form={FORM_ID}
                disabled={sending}
                className="mt-7 h-12 w-full text-base"
              >
                {sending && (
                  <Loader2 className="h-[18px] w-[18px] animate-spin" />
                )}
                {sending ? "Enviando..." : "Enviar cadastro"}
              </Button>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

import {
  ArrowRight,
  Check,
  Clock,
  Handshake,
  Headset,
  LayoutDashboard,
  MessageCircle,
  Minus,
  Settings2,
  Sparkles,
  Wrench,
} from "lucide-react";
import { waText } from "./contact";
import { Reveal } from "./Reveal";

/**
 * Planos: Gestão (sem WhatsApp), Destaque (tudo) e Personalizado (módulos sob medida).
 * Configuração, suporte e manutenção entram em todos; funcionalidade nova é por hora.
 */

const gestaoItems = [
  "Alunos, professores e equipe",
  "Planos, pacotes e créditos com validade",
  "Grade fixa, agenda e lotação",
  "Chamada de presença",
  "Portal do aluno: reserva, cancela e monta a agenda fixa",
  "Autocadastro por link",
  "Painel com indicadores",
  "Suas cores e sua marca",
];
const gestaoOut = ["WhatsApp automático", "Lembretes e aviso de vencimento", "Inbox de mensagens"];

const destaqueItems = [
  "Confirmação de presença no WhatsApp, com Confirmar e Cancelar",
  "Boas-vindas e aviso de vencimento do pacote",
  "Inbox: o WhatsApp da academia dentro do sistema",
  "Cada conversa ligada à ficha do aluno",
  "Reenvio automático se uma mensagem falhar",
];

const customSteps = [
  { title: "Conversa", desc: "Você conta como a academia funciona hoje." },
  { title: "Levantamento", desc: "Escolhemos juntos os módulos e as regras." },
  { title: "Proposta", desc: "Valor fechado conforme os módulos." },
];

const included = [
  { icon: Settings2, label: "Configuração inicial" },
  { icon: Headset, label: "Suporte" },
  { icon: Wrench, label: "Manutenção" },
];

const stagger = (i: number) => ({ "--i": i }) as React.CSSProperties;

function Price({ value, gradient = false }: { value: number; gradient?: boolean }) {
  return (
    <p className="mt-6 flex items-start gap-1.5 text-white">
      <span className="mt-2 text-lg font-semibold text-white/55">R$</span>
      <span
        className={`text-6xl font-extrabold leading-none tracking-[-0.045em] tabular-nums ${
          gradient
            ? "bg-[linear-gradient(180deg,#fff_30%,var(--mv-brand-light))] bg-clip-text text-transparent"
            : ""
        }`}
      >
        {value}
      </span>
      <span className="self-end pb-1 text-sm text-white/50">/mês</span>
    </p>
  );
}

export function Plans() {
  return (
    <section id="planos" className="scroll-mt-24 px-5 pb-24">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mv-mono text-xs uppercase tracking-[0.18em] text-[var(--mv-brand-light)]">
            Planos
          </p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-white md:text-5xl">
            Preço fechado.{" "}
            <span className="mv-serif font-normal italic tracking-[-0.01em] text-white/90">
              Sem surpresa.
            </span>
          </h2>
          <p className="mt-5 text-lg leading-relaxed">
            Configuração, suporte e manutenção já estão no valor de todos os planos.
          </p>
        </div>

        <div className="mt-14 grid gap-5 lg:grid-cols-3 lg:gap-4">
          {/* Gestão */}
          <Reveal>
            <article className="mv-glass flex h-full flex-col rounded-[28px] p-7 transition-transform duration-500 hover:-translate-y-1">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-[var(--mv-brand-light)] ring-1 ring-white/15">
                  <LayoutDashboard className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-2xl font-extrabold text-white">Gestão</h3>
                  <p className="text-sm">Para organizar a casa.</p>
                </div>
              </div>
              <Price value={200} />

              <div className="flex-1">
                <ul className="mv-stagger mt-7 space-y-3 text-sm">
                  {gestaoItems.map((it, i) => (
                    <li key={it} style={stagger(i)} className="flex gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--mv-brand-light)]" />
                      <span className="text-white/80">{it}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-6 border-t border-white/10 pt-5">
                  <p className="mv-mono text-[10px] uppercase tracking-[0.18em] text-white/35">
                    Fica de fora
                  </p>
                  <ul className="mt-3 space-y-2 text-sm text-white/35">
                    {gestaoOut.map((it) => (
                      <li key={it} className="flex gap-2.5">
                        <Minus className="mt-0.5 h-4 w-4 flex-shrink-0" />
                        {it}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <a
                href={waText("Olá! Quero saber mais sobre o plano Gestão do Moven.")}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-8 inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 font-semibold text-[var(--mv-ink)] transition-transform hover:-translate-y-0.5"
              >
                Começar pelo Gestão <ArrowRight className="h-4 w-4" />
              </a>
            </article>
          </Reveal>

          {/* Destaque: borda em degradê girando + prévia da mensagem no WhatsApp */}
          <Reveal delay={90} className="lg:-my-5">
            <div className="mv-spin-border h-full rounded-[30px] p-[2px] shadow-[0_50px_100px_-40px_var(--mv-brand)] transition-transform duration-500 hover:-translate-y-1">
              <article className="relative flex h-full flex-col overflow-hidden rounded-[28px] bg-[linear-gradient(165deg,var(--mv-brand-deep),#070a14_68%)] p-7 lg:py-12">
                <span
                  aria-hidden
                  className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-[var(--mv-brand)]/35 blur-3xl"
                />

                <span className="absolute right-5 top-5 rounded-full bg-[var(--mv-accent)] px-2.5 py-1 text-xs font-bold text-white">
                  Mais completo
                </span>
                <div className="relative flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mv-brand)] text-white shadow-[0_10px_24px_-10px_var(--mv-brand)]">
                    <Sparkles className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-2xl font-extrabold text-white">Destaque</h3>
                    <p className="text-sm text-white/65">Inteligência que trabalha por você.</p>
                  </div>
                </div>
                <div className="relative">
                  <Price value={280} gradient />
                </div>

                {/* o diferencial em uma cena: a pergunta que a recepção não precisa mais fazer */}
                <div className="relative mt-6 rounded-2xl bg-black/30 p-3 ring-1 ring-white/10">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-white/45">
                    <MessageCircle className="h-3.5 w-3.5 text-[#25d366]" /> 12h antes da aula, sozinho
                  </p>
                  <p className="mt-2 rounded-xl rounded-tl-sm bg-[#1f2c34] px-3 py-2 text-[13px] leading-snug text-white/90">
                    Oi, Ana! Sua aula é amanhã às 07:00. Você confirma?
                  </p>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-center text-xs font-semibold text-[#53bdeb]">
                    <span className="rounded-lg bg-[#1f2c34] py-1.5">Confirmar</span>
                    <span className="rounded-lg bg-[#1f2c34] py-1.5">Cancelar</span>
                  </div>
                </div>

                <div className="relative flex-1">
                  <p className="mt-7 text-sm font-semibold text-white">Tudo do Gestão, mais:</p>
                  <ul className="mv-stagger mt-3 space-y-3 text-sm">
                    {destaqueItems.map((it, i) => (
                      <li key={it} style={stagger(i)} className="flex gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--mv-accent)]" />
                        <span className="text-white/85">{it}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href={waText("Olá! Quero saber mais sobre o plano Destaque do Moven.")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mv-sheen relative mt-8 inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--mv-brand)] px-5 py-3 font-semibold text-white shadow-[0_16px_32px_-14px_var(--mv-brand)] transition-transform hover:-translate-y-0.5"
                >
                  Quero o Destaque <ArrowRight className="h-4 w-4" />
                </a>
              </article>
            </div>
          </Reveal>

          {/* Personalizado: papel quadriculado, como um projeto ainda em desenho */}
          <Reveal delay={180}>
            <article className="mv-blueprint flex h-full flex-col rounded-[28px] border border-dashed border-white/20 bg-[var(--mv-canvas)]/75 p-7 backdrop-blur-xl transition-[border-color,transform] duration-500 hover:-translate-y-1 hover:border-white/40">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-white/30 text-white">
                  <Handshake className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-2xl font-extrabold text-white">Personalizado</h3>
                  <p className="text-sm">Montado em conversa com você.</p>
                </div>
              </div>
              <p className="mv-serif mt-6 text-5xl italic leading-none text-white">A combinar</p>
              <p className="mt-2 text-sm text-white/50">conforme os módulos escolhidos</p>

              <ol className="mv-stagger relative mt-7 flex-1 space-y-5 before:absolute before:bottom-6 before:left-4 before:top-4 before:w-px before:bg-gradient-to-b before:from-white/30 before:to-transparent">
                {customSteps.map((s, i) => (
                  <li key={s.title} style={stagger(i)} className="relative flex gap-4">
                    <span className="mv-mono flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-white/25 bg-[var(--mv-canvas)] text-[11px] text-white">
                      0{i + 1}
                    </span>
                    <div>
                      <p className="font-semibold text-white">{s.title}</p>
                      <p className="mt-0.5 text-sm text-white/55">{s.desc}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <a
                href="#personalizado"
                className="mt-6 text-sm font-semibold text-[var(--mv-brand-light)] underline-offset-4 hover:underline"
              >
                Ver exemplos do que dá pra ajustar
              </a>
              <a
                href={waText("Olá! Quero montar um plano personalizado do Moven para a minha academia.")}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-2xl border border-white/30 px-5 py-3 font-semibold text-white transition-colors hover:bg-white/10"
              >
                Marcar uma conversa <ArrowRight className="h-4 w-4" />
              </a>
            </article>
          </Reveal>
        </div>

        {/* O que vale para todos + como funciona o que ainda não existe */}
        <Reveal className="mt-12">
          <div className="mv-glass grid gap-6 rounded-[28px] p-6 md:grid-cols-[auto_minmax(0,1fr)] md:items-center md:gap-10 md:p-7">
            <div>
              <p className="mv-mono text-[10px] uppercase tracking-[0.18em] text-white/45">
                Em todos os planos
              </p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {included.map(({ icon: Icon, label }) => (
                  <li
                    key={label}
                    className="inline-flex items-center gap-2 rounded-full bg-white/[0.07] px-3.5 py-2 text-sm font-semibold text-white ring-1 ring-white/10"
                  >
                    <Icon className="h-4 w-4 text-[var(--mv-brand-light)]" /> {label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex gap-4 border-t border-white/10 pt-6 md:border-l md:border-t-0 md:pl-10 md:pt-0">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-[var(--mv-accent)]/15 text-[var(--mv-accent)]">
                <Clock className="h-5 w-5" />
              </span>
              <div>
                <p className="font-bold text-white">Precisa de uma funcionalidade nova?</p>
                <p className="mt-1 text-sm leading-relaxed">
                  Fazemos o levantamento com você e cobramos só as horas de desenvolvimento. A
                  manutenção do que for criado já entra nesse valor.
                </p>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

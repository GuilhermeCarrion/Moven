"use client";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useImportStudents } from "@/hooks/useStudents";
import { apiError } from "@/lib/apiError";
import { readSheet, toImport, type ImportRow, type ImportStatus } from "@/lib/studentImport";
import { Student } from "@/types/models";
import { ChevronDown, CircleCheck, CircleX, Copy, FileUp, TriangleAlert, UserCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

const soft = "text-[var(--mv-text-soft)]";

// Ordem da lista: o que precisa de atenção primeiro
const STATUS: Record<ImportStatus, { label: [string, string]; icon: typeof CircleCheck; tone: string; rank: number }> = {
  erro: { label: ["com erro", "com erro"], icon: CircleX, tone: "text-red-600 dark:text-red-300", rank: 0 },
  aviso: { label: ["com aviso", "com aviso"], icon: TriangleAlert, tone: "text-amber-700 dark:text-amber-300", rank: 1 },
  repetida: { label: ["repetida", "repetidas"], icon: Copy, tone: soft, rank: 2 },
  cadastrada: { label: ["já cadastrada", "já cadastradas"], icon: UserCheck, tone: soft, rank: 3 },
  pronta: { label: ["pronta", "prontas"], icon: CircleCheck, tone: "text-emerald-700 dark:text-emerald-300", rank: 4 },
};

// .csv do Excel "comum" vem em Windows-1252: lido como UTF-8, os acentos viram "�"
async function readFile(file: File) {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder().decode(buf);
  return utf8.includes("�") ? new TextDecoder("windows-1252").decode(buf) : utf8;
}

function Row({ row, open, onToggle }: { row: ImportRow; open: boolean; onToggle: () => void }) {
  const s = STATUS[row.status];
  return (
    <li className="py-2.5">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-2.5 text-left">
        <s.icon className={`mt-0.5 h-[18px] w-[18px] flex-shrink-0 ${s.tone}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-[var(--mv-text)]">
            Linha {row.line} · {row.cells[1].raw || "(sem nome)"}
          </span>
          <span className={`block text-sm ${row.reason ? s.tone : soft}`}>
            {row.reason || "Pronta para importar"}
          </span>
        </span>
        <ChevronDown className={`mt-0.5 h-4 w-4 flex-shrink-0 ${soft} transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {/* Detalhe: valor da planilha → como o sistema leu, e o que corrigir */}
      {open && (
        <dl className="mt-2 ml-7 grid gap-1.5 rounded-xl bg-[var(--mv-brand-50)] p-3 text-sm">
          {row.cells.map((c) => (
            <div key={c.label} className="grid grid-cols-[6rem_1fr] gap-2">
              <dt className={soft}>{c.label}</dt>
              <dd className="min-w-0 break-words text-[var(--mv-text)]">
                {c.raw || <span className={soft}>em branco</span>}
                {c.read && c.read !== c.raw && <span className={soft}> → {c.read}</span>}
                {(c.error || c.warn) && (
                  <span className={`block ${c.error ? STATUS.erro.tone : STATUS.aviso.tone}`}>{c.error ?? c.warn}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

/** Importar alunos: colar as células da planilha (ou enviar .csv), conferir linha por linha e gravar só as válidas. */
export function ImportStudents({ open, onClose, students }: { open: boolean; onClose: () => void; students: Student[] }) {
  const importMany = useImportStudents();
  const [text, setText] = useState("");
  const [openLine, setOpenLine] = useState<number | null>(null);

  const existing = useMemo(() => new Set(students.map((s) => s.cpf)), [students]);
  const result = useMemo(() => (text.trim() ? readSheet(text, existing) : null), [text, existing]);
  const rows = useMemo(
    () => [...(result?.rows ?? [])].sort((a, b) => STATUS[a.status].rank - STATUS[b.status].rank || a.line - b.line),
    [result],
  );
  const ready = toImport(rows);
  const count = (st: ImportStatus) => rows.filter((r) => r.status === st).length;

  const close = () => {
    setText("");
    setOpenLine(null);
    onClose();
  };

  const submit = () =>
    importMany.mutate(ready, {
      onSuccess: ({ created, skipped }) => {
        const left = count("erro");
        toast.success(
          [
            `${created} ${created === 1 ? "aluno importado" : "alunos importados"}`,
            skipped && `${skipped} já ${skipped === 1 ? "estava cadastrado" : "estavam cadastrados"}`,
            left && `${left} ${left === 1 ? "linha com erro ficou" : "linhas com erro ficaram"} de fora`,
          ]
            .filter(Boolean)
            .join(" · "),
        );
        close();
      },
      onError: (e) => toast.error(apiError(e)),
    });

  return (
    <Modal
      open={open}
      onClose={close}
      title="Importar alunos"
      description="Cole as células da planilha, com a linha dos títulos, ou envie um .csv. Nada é gravado antes de você conferir."
      footer={
        <>
          <Button variant="secondary" onClick={close} className="hidden sm:inline-flex">
            Cancelar
          </Button>
          <Button onClick={submit} disabled={!ready.length || importMany.isPending} className="w-full sm:w-auto sm:min-w-44">
            {importMany.isPending
              ? "Importando..."
              : `Importar ${ready.length} ${ready.length === 1 ? "aluno" : "alunos"}`}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <textarea
          aria-label="Células da planilha"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpenLine(null);
          }}
          rows={result?.rows.length ? 3 : 7}
          placeholder="Na planilha, selecione da linha dos títulos até o último aluno, copie e cole aqui"
          className="w-full resize-y rounded-xl border border-[var(--mv-line)] bg-[var(--mv-field)] px-3.5 py-2.5 font-mono text-sm text-[var(--mv-text)] outline-none placeholder:font-sans placeholder:text-base placeholder:text-[var(--mv-text-soft)]/70 focus-visible:border-[var(--mv-brand)] focus-visible:ring-4 focus-visible:ring-[var(--mv-brand)]/15"
        />

        <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-[var(--mv-brand-700)] hover:underline">
          <FileUp className="h-4 w-4" /> Enviar .csv
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) setText(await readFile(file));
              e.target.value = ""; // permite enviar o mesmo arquivo de novo depois de corrigir
            }}
          />
        </label>

        {result?.error && (
          <p className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">{result.error}</p>
        )}

        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
              {(Object.keys(STATUS) as ImportStatus[])
                .filter((st) => count(st))
                .map((st) => {
                  const s = STATUS[st];
                  const n = count(st);
                  return (
                    <span key={st} className={`flex items-center gap-1.5 font-semibold ${s.tone}`}>
                      <s.icon className="h-4 w-4" /> {n} {s.label[n === 1 ? 0 : 1]}
                    </span>
                  );
                })}
            </div>
            <p className={`text-sm ${soft}`}>
              Entram as prontas e as com aviso. Corrija as com erro na planilha e cole de novo: quem já entrou não
              duplica. Toque na linha para ver como cada campo foi lido.
            </p>
            <ul className="divide-y divide-[var(--mv-line)]">
              {rows.map((row) => (
                <Row
                  key={row.line}
                  row={row}
                  open={openLine === row.line}
                  onToggle={() => setOpenLine(openLine === row.line ? null : row.line)}
                />
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}

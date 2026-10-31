import Image from "next/image";

/** Marca Moven: M sem fundo + nome. O texto segue --mv-text (tema); sem ele, branco (landing). */
export function MovenLogo() {
  return (
    <span className="group flex items-center gap-2.5">
      <Image
        src="/MovenMark.png"
        alt=""
        width={36}
        height={25}
        priority
        className="drop-shadow-[0_4px_12px_rgb(20_99_255/0.45)] transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110"
      />
      <span className="text-xl font-extrabold tracking-tight text-[var(--mv-text,#fff)]">
        Moven
      </span>
    </span>
  );
}

import { NextResponse } from "next/server";

export function devOnly() {
  // Rotas sem login: só existem na máquina de quem desenvolve. Staging é igual à produção
  if (process.env.NODE_ENV === "production")
    return NextResponse.json({ error: "Not Found" }, { status: 404 });
  return null;
}

// next dev com o dev.env (banco local e WhatsApp simulado). O Next repassa as opções do node aos
// processos dele e recusa --env-file, por isso o arquivo é carregado aqui
process.loadEnvFile("dev.env");
if (!process.env.DATABASE_URL.includes("@localhost:"))
  throw new Error("DATABASE_URL não é local. Feche o terminal e tente de novo.");
process.argv.push("dev", "-p", "3001");
require("next/dist/bin/next");

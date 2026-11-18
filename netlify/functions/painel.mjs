// Painel do Escritório: devolve o que os agentes fizeram hoje e liga/desliga tudo ("PARAR TUDO").
// Protegido por PAINEL_TOKEN (variável de ambiente no Netlify). Sem token, nada é exposto.
//
// GET  /api/painel            → status do dia
// POST /api/painel {"acao": "pausar" | "religar"}

import { memoria, atividadeDoDia, estaPausado, registrar } from "../lib/ghr.mjs";

export const config = { path: "/api/painel" };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (corpo, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

  const token = process.env.PAINEL_TOKEN;
  const enviado = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token || token.length < 16 || enviado !== token) return json({ erro: "não autorizado" }, 401);

  const store = memoria();

  if (req.method === "POST") {
    const { acao } = await req.json().catch(() => ({}));
    if (acao !== "pausar" && acao !== "religar") return json({ erro: "ação inválida" }, 400);
    await store.setJSON("controle", { pausado: acao === "pausar", em: new Date().toISOString() });
    await registrar("Painel", acao === "pausar" ? "PAROU TUDO" : "religou o escritório", "");
    return json({ pausado: acao === "pausar" });
  }

  const [atividade, pausado, vigia, leads] = await Promise.all([
    atividadeDoDia(),
    estaPausado(),
    store.get("vigia/estado", { type: "json" }),
    store.list({ prefix: "lead/" }),
  ]);

  const conta = (agente, trecho) =>
    atividade.filter((a) => a.agente === agente && (!trecho || a.acao.includes(trecho))).length;

  return json({
    pausado,
    hoje: {
      leadsSite: conta("Caio", "novo lead"),
      atendimentosWhatsApp: conta("Lia", "respondeu") + conta("Lia", "passou") + conta("Lia", "mídia"),
      passadosParaHumano: conta("Lia", "passou"),
      leadsTotais: leads.blobs.length,
    },
    vigia: vigia || null,
    atividade: atividade.slice(-60).reverse(),
  });
};

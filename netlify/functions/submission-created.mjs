// AGENTES CAIO (captação do site) + DUDA (qualificação de leads).
// O Netlify chama esta função sozinho a cada envio de formulário do site
// (o nome do arquivo "submission-created" é o gatilho do evento).
//
// O que faz em segundos, 24h por dia:
//  1. Duda lê o formulário e dá nota ao lead (0–100), produto, urgência e próximo passo.
//  2. Caio manda a primeira mensagem ao lead no WhatsApp (modelo aprovado pela Meta),
//     já que a pessoa autorizou o contato (LGPD) no formulário.
//  3. Avisa o Gustavo no WhatsApp com o resumo e a nota.

import {
  perguntarClaude, memoria, estaPausado, registrar,
  enviarModelo, normalizarTelefone, avisarDono, CONHECIMENTO_GHR,
} from "../lib/ghr.mjs";

const SISTEMA_DUDA = `Você é a Duda, analista de leads da GHR Compra Programada.
Recebe um formulário enviado pelo site e devolve uma qualificação objetiva.
Nota de 0 a 100: alta quando há empresa identificada, necessidade concreta (quantidade de veículos,
valor, prazo), cargo com poder de decisão e contato completo. Baixa quando é vago, teste ou spam.
Para "parceiro" (quem quer revender), avalie se parece ter experiência comercial.
Não invente informações que não estejam no formulário.

Contexto da empresa:
${CONHECIMENTO_GHR}`;

const FORMATO = {
  type: "json_schema",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["nota", "temperatura", "produto", "resumo", "proximo_passo", "spam"],
    properties: {
      nota: { type: "integer" },
      temperatura: { type: "string", enum: ["frio", "morno", "quente"] },
      produto: { type: "string", enum: ["frota", "pesados", "carro", "moto", "imovel", "parceria", "outro"] },
      resumo: { type: "string", description: "Uma frase sobre quem é e o que quer" },
      proximo_passo: { type: "string", description: "Ação recomendada ao consultor, com prazo" },
      spam: { type: "boolean" },
    },
  },
};

export default async (req) => {
  const { payload } = await req.json();
  const d = payload?.data || {};
  const formulario = payload?.form_name || d["form-name"] || "formulario";
  if (d["bot-field"]) return new Response("ok"); // honeypot preenchido = robô

  const lead = {
    origem: `site/${formulario}`,
    nome: d.nome || "",
    empresa: d.empresa || "",
    cargo: d.cargo || "",
    email: d.email || "",
    telefone: normalizarTelefone(d.whatsapp),
    interesse: d.interesse || "",
    mensagem: (d.mensagem || "").slice(0, 2000),
    consentimento: d.consentimento_lgpd === "sim",
    recebidoEm: new Date().toISOString(),
  };

  await registrar("Caio", "novo lead do site", `${lead.nome} · ${lead.empresa || lead.interesse}`);

  // DUDA: qualificação
  let q = null;
  try {
    const texto = await perguntarClaude({
      system: SISTEMA_DUDA,
      messages: [{ role: "user", content: "Formulário recebido:\n" + JSON.stringify({ ...lead, telefone: lead.telefone ? "informado" : "inválido" }, null, 2) }],
      maxTokens: 3000,
      effort: "low",
      formato: FORMATO,
    });
    q = texto ? JSON.parse(texto) : null;
  } catch (e) {
    console.error("Duda falhou:", e.message);
  }
  lead.qualificacao = q;
  if (q) await registrar("Duda", `qualificou: nota ${q.nota}`, q.resumo);

  const id = `site-${Date.now()}`;
  await memoria().setJSON(`lead/${id}`, lead);

  if (q?.spam) {
    await registrar("Duda", "marcou como spam", lead.nome);
    return new Response("ok");
  }

  // CAIO: primeiro contato no WhatsApp (só com consentimento e escritório ligado)
  if (lead.consentimento && lead.telefone && !(await estaPausado())) {
    try {
      const primeiroNome = (lead.nome.split(" ")[0] || "tudo bem").slice(0, 40);
      await enviarModelo(lead.telefone, process.env.WHATSAPP_MODELO_BOAS_VINDAS || "boas_vindas_lead", [primeiroNome]);
      await registrar("Caio", "mandou boas-vindas no WhatsApp", lead.nome);
    } catch (e) {
      console.error("Caio não conseguiu enviar:", e.message);
      await registrar("Caio", "falhou ao enviar WhatsApp", e.message);
    }
  }

  await avisarDono(
    `Lead do site: ${lead.nome}${lead.empresa ? " (" + lead.empresa + ")" : ""}, ${lead.interesse}. ` +
    (q ? `Nota ${q.nota} (${q.temperatura}). ${q.resumo} Próximo passo: ${q.proximo_passo}` : "Qualificação indisponível.") +
    (lead.telefone ? ` WhatsApp: +${lead.telefone}` : "")
  );

  return new Response("ok");
};

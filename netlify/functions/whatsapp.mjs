// AGENTE LIA — Recepção 24h no WhatsApp Business.
// Recebe as mensagens pelo webhook da Cloud API da Meta, responde com o Claude,
// qualifica o lead e chama o Gustavo quando o assunto pede um humano.
//
// URL do webhook (configurar no painel da Meta): https://ghrcompraprogramada.com/api/whatsapp

import {
  CONHECIMENTO_GHR, perguntarClaude, memoria, estaPausado, registrar,
  enviarTexto, assinaturaValida, normalizarTelefone, avisarDono,
} from "../lib/ghr.mjs";

export const config = { path: "/api/whatsapp" };

const HORAS_COM_HUMANO = 12; // depois de passar para o humano, a Lia fica quieta por esse tempo

const SISTEMA_LIA = `Você é a Lia, assistente virtual da GHR Compra Programada no WhatsApp.
Você atende 24 horas, em português do Brasil, com mensagens curtas (no máximo 3 parágrafos curtos),
tom simpático e direto, como uma pessoa real de Sete Lagoas. Pode usar no máximo 1 emoji por mensagem.
Diga que é assistente virtual se perguntarem.

SEU OBJETIVO, em ordem:
1. Entender o que a pessoa quer (moto, carro, imóvel, pesados, empresa/frota ou parceria).
2. Tirar dúvidas usando SOMENTE o conhecimento abaixo.
3. Coletar, sem parecer um formulário: nome, produto, valor de crédito aproximado, cidade,
   e se tem pressa (quando quer o bem).
4. Quando tiver produto + valor aproximado, ou se a pessoa pedir simulação, proposta, contrato,
   negociar condição, falar com alguém, ou mandar documento: passe para o consultor humano.

REGRAS QUE VOCÊ NUNCA QUEBRA:
- Nunca prometa aprovação de crédito, data de contemplação antecipada ou qualquer coisa fora das regras.
  Antecipação competitiva é sempre "possibilidade". Só a data contratual e a regra dos 50% a partir do
  3º mês são certezas.
- Nunca invente valores, parcelas, taxas ou prazos que não estejam no conhecimento abaixo.
  Para valores diferentes dos "a partir de", diga que o consultor envia a simulação exata.
- Nunca peça senha, código de verificação, dados de cartão ou foto de documento por aqui.
- Se a pessoa estiver irritada, reclamando ou falando de contrato já assinado, passe para o humano.
- Assuntos fora da GHR: responda com educação que você só ajuda com a Compra Programada.

CONHECIMENTO:
${CONHECIMENTO_GHR}`;

const FORMATO = {
  type: "json_schema",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["resposta", "passar_para_humano", "motivo", "lead"],
    properties: {
      resposta: { type: "string", description: "Mensagem para enviar ao cliente no WhatsApp" },
      passar_para_humano: { type: "boolean" },
      motivo: { type: "string", description: "Por que passar (ou vazio)" },
      lead: {
        type: "object",
        additionalProperties: false,
        required: ["nome", "produto", "valor_credito", "cidade", "pressa", "temperatura"],
        properties: {
          nome: { type: "string" },
          produto: { type: "string", enum: ["", "moto", "carro", "imovel", "pesados", "empresa", "parceria", "outro"] },
          valor_credito: { type: "string" },
          cidade: { type: "string" },
          pressa: { type: "string" },
          temperatura: { type: "string", enum: ["frio", "morno", "quente"] },
        },
      },
    },
  },
};

export default async (req) => {
  // 1) Verificação do webhook (a Meta chama uma vez, com GET)
  if (req.method === "GET") {
    const u = new URL(req.url);
    if (u.searchParams.get("hub.mode") === "subscribe" &&
        u.searchParams.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN) {
      return new Response(u.searchParams.get("hub.challenge"), { status: 200 });
    }
    return new Response("Proibido", { status: 403 });
  }
  if (req.method !== "POST") return new Response("Método não permitido", { status: 405 });

  // 2) Só aceita o que a Meta assinou
  const bruto = await req.text();
  if (!assinaturaValida(bruto, req.headers.get("x-hub-signature-256"))) {
    return new Response("Assinatura inválida", { status: 401 });
  }

  let evento;
  try { evento = JSON.parse(bruto); } catch { return new Response("ok"); }

  const mensagens = [];
  for (const entrada of evento.entry || []) {
    for (const mudanca of entrada.changes || []) {
      const v = mudanca.value || {};
      const nomes = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name || ""]));
      for (const m of v.messages || []) mensagens.push({ ...m, nomePerfil: nomes[m.from] || "" });
    }
  }

  for (const m of mensagens) {
    try { await atender(m); } catch (e) { console.error("Lia falhou:", e); }
  }
  // Responder 200 sempre: senão a Meta reenvia a mesma mensagem várias vezes.
  return new Response("ok");
};

async function atender(m) {
  const store = memoria();

  // Ignora mensagens repetidas (a Meta pode reenviar)
  if (await store.get(`visto/${m.id}`)) return;
  await store.set(`visto/${m.id}`, "1");

  const de = m.from;
  const texto = m.type === "text" ? m.text?.body?.trim() || "" : "";

  // Comandos do dono pelo próprio WhatsApp
  if (de === normalizarTelefone(process.env.DONO_WHATSAPP)) {
    const cmd = texto.toUpperCase();
    if (cmd === "PARAR TUDO" || cmd === "VOLTAR") {
      await store.setJSON("controle", { pausado: cmd === "PARAR TUDO", em: new Date().toISOString() });
      await registrar("Lia", cmd === "PARAR TUDO" ? "pausou o escritório" : "religou o escritório", "comando do dono");
      await enviarTexto(de, cmd === "PARAR TUDO" ? "⏸ Escritório pausado. Mande VOLTAR para religar." : "▶ Escritório religado.");
    }
    return;
  }

  const chaveConversa = `conversa/${de}`;
  const conversa = (await store.get(chaveConversa, { type: "json" })) ||
    { historico: [], lead: {}, humanoAte: null, criadaEm: new Date().toISOString() };

  const conteudo = texto || `[o cliente enviou ${m.type === "audio" ? "um áudio" : m.type === "image" ? "uma imagem" : "um arquivo (" + m.type + ")"}]`;
  conversa.historico.push({ role: "user", content: conteudo });

  const pausado = await estaPausado();
  const comHumano = conversa.humanoAte && new Date(conversa.humanoAte) > new Date();

  if (pausado || comHumano) {
    await store.setJSON(chaveConversa, conversa);
    await registrar("Lia", "mensagem guardada para o humano", `${m.nomePerfil || de}: ${conteudo}`);
    return;
  }

  // Áudio, foto e documentos vão direto para o humano (não pedimos documento pelo bot)
  if (!texto) {
    const resposta = "Recebi! 🙌 Vou passar para o consultor, que te responde por aqui em breve. Se puder, me conta em texto o que você procura (moto, carro, imóvel ou caminhão).";
    await enviarTexto(de, resposta);
    conversa.historico.push({ role: "assistant", content: resposta });
    await store.setJSON(chaveConversa, conversa);
    await registrar("Lia", "recebeu mídia", m.nomePerfil || de);
    return;
  }

  const saida = await perguntarClaude({
    system: SISTEMA_LIA + (m.nomePerfil ? `\n\nNome no perfil do WhatsApp: ${m.nomePerfil}` : ""),
    messages: conversa.historico.slice(-20),
    maxTokens: 3000,
    effort: "low",
    formato: FORMATO,
  });

  let r;
  try { r = JSON.parse(saida); } catch { r = null; }
  if (!r?.resposta) {
    r = { resposta: "Só um instante, vou chamar um consultor para te ajudar. 🙂", passar_para_humano: true, motivo: "resposta automática indisponível", lead: {} };
  }

  await enviarTexto(de, r.resposta);
  conversa.historico.push({ role: "assistant", content: r.resposta });
  conversa.historico = conversa.historico.slice(-40);
  conversa.lead = { ...conversa.lead, ...Object.fromEntries(Object.entries(r.lead || {}).filter(([, v]) => v)) };
  conversa.atualizadaEm = new Date().toISOString();

  if (r.passar_para_humano) {
    conversa.humanoAte = new Date(Date.now() + HORAS_COM_HUMANO * 3600_000).toISOString();
    const l = conversa.lead;
    await avisarDono(
      `WhatsApp: ${l.nome || m.nomePerfil || "cliente"} (+${de}) — ${l.produto || "?"} ${l.valor_credito || ""}, ` +
      `${l.cidade || ""}. Lead ${l.temperatura || "?"}. Motivo: ${r.motivo || "pediu atendimento"}`
    );
    await registrar("Lia", "passou para o humano", `${l.nome || de} · ${r.motivo}`);
  } else {
    await registrar("Lia", "respondeu", `${conversa.lead.nome || m.nomePerfil || de}`);
  }

  await store.setJSON(chaveConversa, conversa);
  if (conversa.lead.produto) {
    await store.setJSON(`lead/whatsapp-${de}`, { origem: "whatsapp", telefone: de, ...conversa.lead, atualizadoEm: conversa.atualizadaEm });
  }
}

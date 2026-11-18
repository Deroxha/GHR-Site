// Código compartilhado pelos agentes do Escritório GHR (funções do Netlify).
// Tudo o que é segredo vem de variáveis de ambiente configuradas no painel do Netlify,
// nunca deste arquivo: o repositório é público.

import Anthropic from "@anthropic-ai/sdk";
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

export const MODELO = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const GRAPH = "https://graph.facebook.com/v21.0";

// ---------------------------------------------------------------------------
// Conhecimento público da GHR (o mesmo texto que já está no site).
// Regras comerciais internas NÃO entram aqui: o repositório é público.
// ---------------------------------------------------------------------------
export const CONHECIMENTO_GHR = `
EMPRESA: GHR Compra Programada — Gustavo Henrique Rocha, representante autorizado CRED CAR,
certificação ABAC PCA-10, atendimento local em Sete Lagoas/MG. Site: ghrcompraprogramada.com.
Instagram: @ghrcompraprogramada.

O QUE É: Compra Programada é uma modalidade de consórcio. Sem sorteio, sem juros bancários
(há taxa de administração diluída no plano). A data de entrega já nasce definida em contrato.
Grupos de 120 participantes, 2 entregas garantidas por mês ao grupo. Prazo máximo do grupo: 80 meses.

COMO ACELERAR:
- Aceleração Pontual (GARANTIDA): a partir do 3º mês, antecipando exatamente 50% do valor total,
  o crédito é liberado imediatamente, sem concorrência.
- Antecipação Competitiva (POSSIBILIDADE, nunca garantia): desde o 1º mês, antecipar de 15% a 40%;
  quem faz a maior antecipação do grupo no mês é contemplado.
Só duas coisas podem ser prometidas como certeza: a data contratual e a regra dos 50% a partir do 3º mês.

PRODUTOS (valores "a partir de", conforme o site):
- Moto: crédito a partir de R$ 20.000, parcelas a partir de R$ 350/mês + 1ª parcela de R$ 2.750.
- Carro: crédito a partir de R$ 100.000, parcelas a partir de R$ 1.000/mês do 1º ao 12º mês; depois R$ 1.296,29.
- Imóvel: crédito a partir de R$ 200.000, parcelas a partir de R$ 1.228,07/mês após 12x de R$ 1.500 (plano convencional).
- Pesados (caminhões): crédito a partir de R$ 220.000, parcelas a partir de R$ 2.200/mês do 1º ao 12º mês; depois R$ 2.607,40 (plano flex).
- Empresas: frotas, transportadoras, agronegócio e programa de parceria para vendedores.
Existem 4 variações de plano; o consultor mostra a melhor opção.

ANÁLISE: flexível. Renda informal ou restrição no nome não encerram a conversa; cada caso é analisado
por um humano. Documentos: RG e CPF (ou CNH), comprovante de residência, comprovante de renda
(ou análise alternativa), comprovante de estado civil.

AVISO LEGAL: crédito sujeito a análise e aprovação. Não há promessa de aprovação nem de contemplação
fora das regras contratuais.
`.trim();

// ---------------------------------------------------------------------------
// Claude
// ---------------------------------------------------------------------------
let _cliente;
export function claude() {
  // timeout curto: as funções síncronas do Netlify têm limite de execução.
  if (!_cliente) _cliente = new Anthropic({ timeout: 20_000, maxRetries: 1 });
  return _cliente;
}

/** Chama o Claude e devolve só o texto. Usa fallback automático do servidor em caso de recusa. */
export async function perguntarClaude({ system, messages, maxTokens = 2000, effort = "low", formato }) {
  const params = {
    model: MODELO,
    max_tokens: maxTokens,
    system,
    messages: arrumarHistorico(messages),
    output_config: { effort, ...(formato ? { format: formato } : {}) },
  };
  let resposta;
  if (MODELO === "claude-opus-5-5" || MODELO === "claude-sonnet-5-5") {
    resposta = await claude().beta.messages.create({
      ...params,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } else {
    resposta = await claude().messages.create(params);
  }
  if (resposta.stop_reason === "refusal" || resposta.stop_reason === "max_tokens") return null;
  return resposta.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

/** Histórico sempre começando pelo cliente e alternando cliente/assistente. */
function arrumarHistorico(mensagens) {
  const saida = [];
  for (const m of mensagens) {
    if (!saida.length && m.role !== "user") continue;
    const ultima = saida[saida.length - 1];
    if (ultima && ultima.role === m.role) ultima.content += "\n" + m.content;
    else saida.push({ role: m.role, content: m.content });
  }
  return saida;
}

// ---------------------------------------------------------------------------
// Memória (Netlify Blobs): conversas, leads, controle e registro de atividades
// ---------------------------------------------------------------------------
export const memoria = () => getStore("escritorio-ghr");

export async function estaPausado() {
  const ctrl = await memoria().get("controle", { type: "json" });
  return Boolean(ctrl?.pausado);
}

const hoje = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }); // AAAA-MM-DD

/** Registra uma ação de um agente; o painel lê esse registro. */
export async function registrar(agente, acao, detalhe = "") {
  const store = memoria();
  const chave = `atividade/${hoje()}`;
  const lista = (await store.get(chave, { type: "json" })) || [];
  lista.push({ hora: new Date().toISOString(), agente, acao, detalhe: String(detalhe).slice(0, 200) });
  await store.setJSON(chave, lista.slice(-500));
}

export async function atividadeDoDia(dia = hoje()) {
  return (await memoria().get(`atividade/${dia}`, { type: "json" })) || [];
}

// ---------------------------------------------------------------------------
// WhatsApp Business (Cloud API da Meta)
// ---------------------------------------------------------------------------
async function chamarWhatsApp(corpo) {
  const id = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const token = process.env.WHATSAPP_TOKEN;
  if (!id || !token) throw new Error("WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_TOKEN não configurados");
  const r = await fetch(`${GRAPH}/${id}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...corpo }),
  });
  if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${await r.text()}`);
  return r.json();
}

/** Texto livre: só funciona dentro da janela de 24h após a última mensagem do cliente. */
export const enviarTexto = (para, texto) =>
  chamarWhatsApp({ to: para, type: "text", text: { body: texto.slice(0, 4000) } });

/** Modelo aprovado pela Meta: necessário para iniciar conversa (ex.: lead do site). */
export const enviarModelo = (para, nome, variaveis = []) =>
  chamarWhatsApp({
    to: para,
    type: "template",
    template: {
      name: nome,
      language: { code: "pt_BR" },
      components: variaveis.length
        ? [{ type: "body", parameters: variaveis.map((t) => ({ type: "text", text: String(t).slice(0, 900) })) }]
        : [],
    },
  });

/** Confere a assinatura X-Hub-Signature-256 enviada pela Meta. */
export function assinaturaValida(corpoBruto, cabecalho) {
  const segredo = process.env.META_APP_SECRET;
  if (!segredo || !cabecalho?.startsWith("sha256=")) return false;
  const esperado = crypto.createHmac("sha256", segredo).update(corpoBruto).digest("hex");
  const recebido = cabecalho.slice(7);
  return (
    recebido.length === esperado.length &&
    crypto.timingSafeEqual(Buffer.from(recebido, "hex"), Buffer.from(esperado, "hex"))
  );
}

/** Normaliza telefone brasileiro para o formato da API (só dígitos, com 55). */
export function normalizarTelefone(bruto) {
  let d = String(bruto || "").replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("0")) d = d.replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return d.length >= 12 && d.length <= 13 ? d : null;
}

/** Avisa o dono (Gustavo) no WhatsApp pelo modelo "alerta_equipe". Nunca derruba quem chamou. */
export async function avisarDono(texto) {
  const dono = normalizarTelefone(process.env.DONO_WHATSAPP);
  if (!dono) return;
  try {
    await enviarModelo(dono, process.env.WHATSAPP_MODELO_ALERTA || "alerta_equipe", [texto]);
  } catch (e) {
    console.error("Falha ao avisar o dono:", e.message);
  }
}

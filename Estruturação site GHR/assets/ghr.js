// GHR Compra Programada — comportamento comum a todas as páginas:
// menu, simulador (um só para o site todo), custo comparado e contagem de leads.
// Todos os valores vêm de dados/tabela-produtos.json (window.tabelaProdutos).

const WHATSAPP = "5531971746067";
const $ = id => document.getElementById(id);
const reais = v => "R$\u00a0" + v.toLocaleString("pt-BR", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });

// ---------- Menu do celular ----------
(() => {
  const topo = document.querySelector(".topo"), botao = topo && topo.querySelector(".abre-menu");
  if (!botao) return;
  const abrir = aberto => {
    topo.classList.toggle("menu-aberto", aberto);
    botao.setAttribute("aria-expanded", String(aberto));
    botao.setAttribute("aria-label", aberto ? "Fechar menu" : "Abrir menu");
  };
  botao.addEventListener("click", () => abrir(!topo.classList.contains("menu-aberto")));
  topo.querySelectorAll(".menu a").forEach(a => a.addEventListener("click", () => abrir(false)));
  document.addEventListener("keydown", e => { if (e.key === "Escape") abrir(false); });
})();

// ---------- Simulador ----------
(() => {
  const painel = $("simulador");
  if (!painel || !painel.dataset.produtos) return;

  const PRODUTOS = {
    moto: { nome: "Motocicleta", planos: ["A", "B", "C", "D"] },
    carro: { nome: "Automóvel", planos: ["MIX"] },
    imovel: { nome: "Imóvel residencial", planos: ["CONV", "FLEX", "B77"] },
    pesados: { nome: "Veículos pesados", planos: ["CONV", "FLEX"] }
  };
  const NOME_PLANO = { A: "Plano A", B: "Plano B", C: "Plano C", D: "Plano D", MIX: "MIX FLEX", CONV: "Convencional", FLEX: "Flex", B77: "B77" };
  const disponiveis = painel.dataset.produtos.split(",");
  const frota = "frota" in painel.dataset;
  const regua = $("credito");
  let t, produto, plano, linhas;

  const parte = (s, linha) => (s.qtd === 1 ? "1ª parcela de " : `${s.qtd} primeiras de `) + reais(linha[s.coluna]);

  function calcular() {
    const linha = linhas[+regua.value], { segmentos } = t.planos[produto][plano];
    const credito = linha[0], prazo = segmentos.reduce((a, s) => a + s.qtd, 0);
    const total = segmentos.reduce((a, s) => a + s.qtd * linha[s.coluna], 0);
    const principal = segmentos.reduce((a, b) => (b.qtd > a.qtd ? b : a));
    const inicial = segmentos.find(s => s !== principal);
    const qtd = frota ? Math.min(50, Math.max(1, Math.round(+$("qtd").value) || 1)) : 1;

    regua.style.setProperty("--p", (regua.value / regua.max) * 100 + "%");
    regua.setAttribute("aria-valuetext", reais(credito));
    $("creditoValor").textContent = reais(credito);
    $("menos").disabled = +regua.value === 0;
    $("mais").disabled = regua.value === regua.max;
    $("resQtd").textContent = `${principal.qtd}x de`;
    $("resValor").textContent = reais(linha[principal.coluna]);
    $("resInicial").textContent = "+ " + parte(inicial, linha);
    $("fita").innerHTML = segmentos.map(s => `<span class="${s === inicial ? "inicial" : ""}" style="flex-grow:${s.qtd}"></span>`).join("");
    $("resPrazo").textContent = `${prazo} meses`;
    $("resTotal").textContent = reais(total);
    if (frota) $("resFrota").textContent = reais(total * qtd);
    document.querySelectorAll("[data-prazo]").forEach(e => { e.textContent = prazo; });

    const msg = ["Olá! Fiz uma simulação no site da GHR e quero uma análise.", "",
      `• Produto: ${PRODUTOS[produto].nome}`, `• Crédito: ${reais(credito)}`,
      ...(frota ? [`• Quantidade: ${qtd} veículo(s)`] : []),
      `• Plano: ${NOME_PLANO[plano]} (${prazo} meses)`,
      `• Parcelas: ${segmentos.map(s => `${s.qtd}x ${reais(linha[s.coluna])}`).join(" + ")}`].join("\n");
    $("enviar").href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`;
  }

  // mantém o crédito escolhido ao trocar de plano (ou a linha mais próxima da tabela)
  function escolherPlano(id, credito) {
    plano = id;
    linhas = t.tabelas[t.planos[produto][id].tabela];
    const perto = linhas.reduce((m, l, i) => (Math.abs(l[0] - credito) < Math.abs(linhas[m][0] - credito) ? i : m), 0);
    regua.max = linhas.length - 1;
    regua.value = perto;
    $("creditoMin").textContent = reais(linhas[0][0]);
    $("creditoMax").textContent = reais(linhas.at(-1)[0]);
    calcular();
  }

  function escolher(novo, id, credito) {
    produto = novo;
    const { planos } = PRODUTOS[produto], v = t.vitrine[produto];
    if (!planos.includes(id)) id = v.plano;
    $("planos").innerHTML = planos.map(p => `<label class="plano"><input type="radio" name="plano" value="${p}"${p === id ? " checked" : ""}>` +
      `<span>${NOME_PLANO[p]}<small>${t.planos[produto][p].segmentos.map(s => s.qtd + "x").join(" + ")}</small></span></label>`).join("");
    painel.querySelectorAll(".aba").forEach(a => a.setAttribute("aria-pressed", String(a.dataset.produto === produto)));
    escolherPlano(id, credito || v.credito);
  }

  window.tabelaProdutos.then(dados => {
    t = dados;
    const q = new URLSearchParams(location.search); // links de anúncio: /?produto=carro&credito=150000
    const pedido = disponiveis.includes(q.get("produto")) ? q.get("produto") : null;
    escolher(pedido || disponiveis[0], q.get("plano"), +q.get("credito"));

    painel.addEventListener("submit", e => e.preventDefault());
    painel.querySelectorAll(".aba").forEach(a => a.addEventListener("click", () => escolher(a.dataset.produto)));
    regua.addEventListener("input", calcular);
    $("menos").addEventListener("click", () => { regua.stepDown(); calcular(); });
    $("mais").addEventListener("click", () => { regua.stepUp(); calcular(); });
    $("planos").addEventListener("change", e => escolherPlano(e.target.value, linhas[+regua.value][0]));
    if (frota) {
      $("qtd").addEventListener("input", calcular);
      $("qtdMenos").addEventListener("click", () => { $("qtd").stepDown(); calcular(); });
      $("qtdMais").addEventListener("click", () => { $("qtd").stepUp(); calcular(); });
    }
    // botões "Simular" espalhados pela página: abrem o simulador já no produto certo
    document.querySelectorAll("[data-simular]").forEach(b => b.addEventListener("click", () => escolher(b.dataset.simular || produto)));
    document.querySelectorAll(".exemplo").forEach(b => b.addEventListener("click", () => {
      escolher(produto, b.dataset.plano, +b.dataset.credito);
      painel.scrollIntoView({ block: "center" });
      regua.focus({ preventScroll: true });
    }));
  }).catch(() => { $("resInicial").textContent = "Não foi possível carregar a tabela agora. Chame no WhatsApp para simular."; });
})();

// ---------- Vitrine do topo (página inicial): troca de produto, com valores da tabela ----------
(() => {
  const vitrine = $("vitrine");
  if (!vitrine) return;
  const TEXTOS = {
    moto: ["Moto nova?", "Sem esperar pela sorte.", "Miniatura de uma moto preta e verde"],
    carro: ["Carro novo?", "Com data no contrato.", "Miniatura de um carro branco na garagem"],
    imovel: ["Casa própria?", "Com plano, sem sorteio.", "Miniatura de uma casa moderna com jardim"],
    pesados: ["Frota própria?", "Sem travar o caixa.", "Miniatura de um caminhão verde na estrada"]
  };
  const botoes = [...vitrine.querySelectorAll("[data-oferta]")];
  const mostrar = mod => window.tabelaProdutos.then(t => {
    const { plano, credito } = t.vitrine[mod], { tabela, segmentos } = t.planos[mod][plano];
    const linha = t.tabelas[tabela].find(l => l[0] === credito);
    const principal = segmentos.reduce((a, b) => (b.qtd > a.qtd ? b : a)), inicial = segmentos.find(s => s !== principal);
    const [inteiro, centavos] = linha[principal.coluna].toLocaleString("pt-BR", { minimumFractionDigits: 2 }).split(",");
    const [grande, leve, alt] = TEXTOS[mod];
    $("chamada").innerHTML = `${grande}<span>${leve}</span>`;
    $("precoQtd").textContent = `${principal.qtd} parcelas de`;
    $("precoValor").innerHTML = `<small>R$</small>${inteiro}<sup>,${centavos}</sup>`;
    $("precoInicial").textContent = (inicial.qtd === 1 ? "+ 1ª parcela de " : `+ ${inicial.qtd} primeiras de `) + reais(linha[inicial.coluna]);
    $("ofertaCredito").textContent = reais(credito);
    $("ofertaPrazo").textContent = segmentos.reduce((a, s) => a + s.qtd, 0);
    $("vitrineSimular").dataset.simular = mod;
    botoes.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.oferta === mod)));
    const img = new Image();
    img.alt = alt; img.width = img.height = 1100;
    img.onload = () => $("mini").replaceChildren(img);
    img.src = `/img/mini-${mod}.webp`;
  });
  // passa uma vez pelos quatro produtos e para; qualquer toque ou foco na vitrine também para
  let i = 0, giro = null;
  const parar = () => clearInterval(giro);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) giro = setInterval(() => {
    if (document.hidden || vitrine.matches(":hover")) return;
    mostrar(botoes[++i % botoes.length].dataset.oferta);
    if (i >= botoes.length) parar();
  }, 6000);
  ["pointerdown", "focusin"].forEach(e => vitrine.addEventListener(e, parar));
  botoes.forEach(b => b.addEventListener("click", () => mostrar(b.dataset.oferta)));
  const pedido = new URLSearchParams(location.search).get("produto");
  if (TEXTOS[pedido]) { parar(); mostrar(pedido); }
})();

// ---------- Modo dia/noite da vitrine ----------
(() => {
  const botao = document.querySelector(".lua");
  if (!botao) return;
  const aplicar = noite => {
    document.documentElement.classList.toggle("noite", noite);
    botao.setAttribute("aria-label", noite ? "Mudar para modo dia" : "Mudar para modo noite");
  };
  let salvo = null;
  try { salvo = localStorage.getItem("ghr-noite"); } catch {}
  aplicar(salvo === "1");
  botao.addEventListener("click", () => {
    const noite = !document.documentElement.classList.contains("noite");
    aplicar(noite);
    try { localStorage.setItem("ghr-noite", noite ? "1" : "0"); } catch {}
  });
})();

// ---------- Efeitos de rolagem: cartões empilhados e frases que acendem ----------
(() => {
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cartoes = [...document.querySelectorAll(".pilha li")], acende = document.querySelector(".acende");
  const frases = acende ? [...acende.querySelectorAll(".frases span")] : [];
  let pedido = false;
  const atualizar = () => {
    pedido = false;
    cartoes.forEach((li, i) => {
      const prox = cartoes[i + 1];
      if (!prox) return;
      const cobre = Math.min(1, Math.max(0, 1 - (prox.getBoundingClientRect().top - li.getBoundingClientRect().top) / li.offsetHeight));
      li.firstElementChild.style.transform = `scale(${1 - cobre * 0.035 * (cartoes.length - 1 - i)})`;
    });
    if (acende) {
      const r = acende.getBoundingClientRect(), p = -r.top / (r.height - innerHeight);
      const atual = Math.min(frases.length - 1, Math.max(0, Math.floor(p * frases.length)));
      frases.forEach((f, i) => f.classList.toggle("acesa", i === atual));
    }
  };
  if (calmo) return;
  addEventListener("scroll", () => { if (!pedido) { pedido = true; requestAnimationFrame(atualizar); } }, { passive: true });
  atualizar();
})();

// ---------- No celular, o WhatsApp fixo sai da frente enquanto o resultado do simulador (que tem botão próprio) aparece ----------
(() => {
  const zap = document.querySelector(".zap"), resultado = document.querySelector(".painel-resultado");
  if (zap && resultado) new IntersectionObserver(([e]) => zap.classList.toggle("recolhido", e.isIntersecting), { threshold: .3 }).observe(resultado);
})();

// ---------- Comparativo com abas ----------
(() => {
  const caixa = document.querySelector(".compara");
  if (!caixa) return;
  const botoes = caixa.querySelectorAll("[data-opcao]");
  botoes.forEach(b => b.addEventListener("click", () => {
    botoes.forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    caixa.querySelectorAll(".foto p").forEach(p => { p.textContent = p.dataset[b.dataset.opcao]; });
  }));
})();

// ---------- Custo total comparado (página inicial) ----------
if ($("custo")) window.tabelaProdutos.then(t => {
  const CREDITO = 60000, TAXA_MES = 0.018, PRAZO = 60; // financiamento de exemplo, tabela Price
  const parcela = CREDITO * TAXA_MES / (1 - (1 + TAXA_MES) ** -PRAZO);
  const totalFin = Math.round(parcela * PRAZO);
  const linha = t.tabelas.veiculos80.find(l => l[0] === CREDITO);
  const totalCP = linha[1] + linha[5] * 79;
  const inteiro = v => reais(Math.round(v));
  $("custoNota").textContent = `Simulação ilustrativa, com prazos diferentes. Financiamento: ${PRAZO}x de ${inteiro(parcela)}, com taxa de exemplo de ` +
    `${(TAXA_MES * 100).toLocaleString("pt-BR")}% ao mês (tabela Price), sem entrada. Compra Programada: tabela CRED CAR 80x, ` +
    `1 parcela de ${inteiro(linha[1])} + 79x de ${inteiro(linha[5])}. Valores sujeitos a reajuste conforme contrato.`;
  $("custoFin").textContent = inteiro(totalFin);
  $("custoCP").textContent = inteiro(totalCP);
  $("custo").hidden = false;
  const maior = Math.max(totalFin, totalCP);
  new IntersectionObserver((e, obs) => {
    if (!e[0].isIntersecting) return;
    $("barraFin").style.width = totalFin / maior * 100 + "%";
    $("barraCP").style.width = totalCP / maior * 100 + "%";
    obs.disconnect();
  }).observe($("custo"));
});

// ---------- Leads: clique no WhatsApp e envio do formulário (GA4 e Pixel da Meta) ----------
(() => {
  const pagina = location.pathname.replace(/^\/|\.html$/g, "") || "inicio";
  if (pagina === "obrigado") return; // o lead já foi contado no envio do formulário
  const lead = metodo => {
    if (window.gtag) gtag("event", "generate_lead", { method: metodo, pagina });
    if (window.fbq) fbq("track", "Lead", { content_name: pagina, content_category: metodo });
  };
  document.addEventListener("click", e => { if (e.target.closest('a[href*="wa.me/"]')) lead("whatsapp"); });
  $("formB2B")?.addEventListener("submit", () => lead("formulario"));
})();

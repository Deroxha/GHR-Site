// AGENTE VIGIA — TI do site. Roda sozinho a cada hora.
// Confere se as páginas principais respondem rápido, se o botão de WhatsApp e o formulário
// de empresas continuam no lugar, e avisa o Gustavo só quando algo quebra ou volta ao normal.

import { memoria, registrar, avisarDono } from "../lib/ghr.mjs";

export const config = { schedule: "@hourly" };

const SITE = process.env.SITE_URL || "https://ghrcompraprogramada.com";
const PAGINAS = ["/", "/carro.html", "/moto.html", "/imovel.html", "/pesados.html", "/empresas.html"];

export default async () => {
  const problemas = [];
  for (const p of PAGINAS) {
    const inicio = Date.now();
    try {
      const r = await fetch(SITE + p, { redirect: "follow", signal: AbortSignal.timeout(8000) });
      const ms = Date.now() - inicio;
      if (!r.ok) problemas.push(`${p} respondeu ${r.status}`);
      else {
        const html = await r.text();
        if (!html.includes("wa.me/")) problemas.push(`${p} está sem o botão de WhatsApp`);
        if (p === "/empresas.html" && !html.includes('data-netlify="true"')) problemas.push("formulário de empresas sumiu");
        if (ms > 5000) problemas.push(`${p} lenta (${ms} ms)`);
      }
    } catch (e) {
      problemas.push(`${p} fora do ar (${e.name})`);
    }
  }

  const store = memoria();
  const anterior = (await store.get("vigia/estado", { type: "json" })) || { problemas: [] };
  await store.setJSON("vigia/estado", { problemas, verificadoEm: new Date().toISOString() });

  const novos = problemas.filter((x) => !anterior.problemas.includes(x));
  if (novos.length) {
    await registrar("Vigia", "encontrou problema no site", novos.join("; "));
    await avisarDono(`Site com problema: ${novos.join("; ")}`);
  } else if (!problemas.length && anterior.problemas.length) {
    await registrar("Vigia", "site normalizado", "");
    await avisarDono("Site voltou ao normal. ✅");
  } else {
    await registrar("Vigia", problemas.length ? "problema continua" : "site ok", problemas.join("; "));
  }
  return new Response("ok");
};

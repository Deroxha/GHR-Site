// Comportamentos comuns a todas as páginas.
// Dúvidas frequentes: o clique já é tratado em cada página; aqui entram teclado e leitor de tela.
document.querySelectorAll(".faq-q").forEach((q, i) => {
  const item = q.parentElement, resposta = item.querySelector(".faq-a");
  resposta.id = resposta.id || `resposta-${i + 1}`;
  q.setAttribute("role", "button");
  q.setAttribute("tabindex", "0");
  q.setAttribute("aria-controls", resposta.id);
  const marcar = () => q.setAttribute("aria-expanded", String(item.classList.contains("open")));
  marcar();
  new MutationObserver(marcar).observe(item, { attributes: true, attributeFilter: ["class"] });
  q.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); q.click(); }
  });
});

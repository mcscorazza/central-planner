// =====================================
// assets/js/modules/relogio.js
// =====================================

export function iniciarRelogio() {
  const elHora = document.getElementById('relogio-hora');
  const elData = document.getElementById('relogio-data');

  if (!elHora || !elData) return;

  function atualizarTempo() {
    const agora = new Date();

    // Formata a hora no padrão brasileiro (ex: 15:30:45)
    // O { hour12: false } garante o formato 24h
    const horaFormatada = agora.toLocaleTimeString('pt-BR', { hour12: false });

    // Formata a data (ex: sexta-feira, 28 de agosto)
    const opcoesData = { weekday: 'long', day: '2-digit', month: 'long' };
    const dataFormatada = agora.toLocaleDateString('pt-BR', opcoesData);

    // Injeta na tela
    elHora.innerText = horaFormatada;
    elData.innerText = dataFormatada;
  }

  // 1. Roda a função na mesma hora para não ficar mostrando "00:00:00" ao carregar a página
  atualizarTempo();

  // 2. Cria o loop infinito que atualiza o relógio a cada 1 segundo (1000ms)
  setInterval(atualizarTempo, 1000);
}
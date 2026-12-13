// =====================================
// assets/js/modules/relogio.js
// =====================================

export function iniciarRelogio() {
  const elHora = document.getElementById('relogio-hora');

  if (!elHora) return;
  function atualizarTempo() {
    const agora = new Date();
    const horaFormatada = agora.toLocaleTimeString('pt-BR', { hour12: false });
    elHora.innerText = horaFormatada;
  }
  atualizarTempo();
  setInterval(atualizarTempo, 1000);
}
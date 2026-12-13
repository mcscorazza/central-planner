// =====================================
// assets/js/modules/utils.js
// Helpers compartilhados: escape de HTML, avisos (toast) e gravação com tratamento de erro
// =====================================

// ---------- Escape de HTML ----------
// Use SOMENTE ao montar innerHTML (inclusive em atributos como title="...").
// Nunca guarde o texto já escapado e não escape o que vai para textContent/innerText/.value/confirm().
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escaparHtml(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

// ---------- Avisos (toast) ----------
const MAX_TOASTS = 3;
const DURACAO_TOAST_MS = 6000;
let areaToasts = null;

function obterAreaToasts() {
  if (areaToasts) return areaToasts;
  areaToasts = document.createElement('div');
  areaToasts.id = 'toast-area';
  // popover="manual" coloca a área na camada superior do navegador, acima dos <dialog> abertos
  if ('showPopover' in areaToasts) areaToasts.setAttribute('popover', 'manual');
  document.body.appendChild(areaToasts);
  return areaToasts;
}

function elevarAreaToasts(area) {
  if (!area.hasAttribute('popover')) return;
  try {
    // Reabrir a cada aviso garante que ele fique acima de um modal aberto depois dele
    if (area.matches(':popover-open')) area.hidePopover();
    area.showPopover();
  } catch { /* sem suporte: o CSS cai no position: fixed */ }
}

function removerToast(toast) {
  toast.remove();
  if (areaToasts && !areaToasts.children.length && areaToasts.hasAttribute('popover')) {
    try { areaToasts.hidePopover(); } catch { /* já fechado */ }
  }
}

export function notificar(mensagem, tipo = 'erro') {
  const area = obterAreaToasts();

  // Evita empilhar o mesmo aviso (ex.: vários módulos falhando ao carregar sem rede)
  const repetido = [...area.children].find((t) => t.textContent === mensagem);
  if (repetido) removerToast(repetido);

  const toast = document.createElement('div');
  toast.className = `toast toast-${tipo}`;
  toast.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  toast.textContent = mensagem; // textContent: a mensagem pode conter texto digitado pelo usuário
  toast.title = 'Clique para fechar';
  toast.addEventListener('click', () => removerToast(toast));
  area.appendChild(toast);

  while (area.children.length > MAX_TOASTS) area.firstElementChild.remove();
  elevarAreaToasts(area);
  setTimeout(() => removerToast(toast), DURACAO_TOAST_MS);
}

// ---------- Gravação / leitura com tratamento de erro ----------
function montarMensagem(base, erro) {
  const texto = String(erro?.message ?? '');
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(texto)) {
    return `${base} Sem conexão com o servidor.`;
  }
  if (/jwt|not authenticated|refresh token/i.test(texto) || erro?.status === 401) {
    return `${base} Sua sessão expirou: saia e entre novamente.`;
  }
  return base;
}

/**
 * Executa uma consulta do Supabase sem nunca lançar exceção.
 * Retorna sempre { data, error }; em caso de falha mostra um aviso (a menos que silencioso).
 * Quem chama decide o que fazer com `error` (reverter, manter o modal aberto etc.).
 */
export async function executar(consulta, mensagemErro, { silencioso = false } = {}) {
  let resultado;
  try {
    resultado = await consulta;
  } catch (e) {
    resultado = { data: null, error: e };
  }

  const error = resultado?.error ?? null;
  if (error) {
    console.error(mensagemErro, error);
    if (!silencioso) notificar(montarMensagem(mensagemErro, error));
    return { data: null, error };
  }
  return { data: resultado?.data ?? null, error: null };
}

// Leitura inicial de um widget: a mensagem é única, então vários módulos falhando geram um aviso só
export function executarLeitura(consulta) {
  return executar(consulta, 'Não foi possível carregar os dados do servidor.');
}

// Desabilita o botão enquanto a tarefa roda (evita envio duplo em formulários de modal)
export async function comBotaoOcupado(botao, tarefa) {
  if (botao) botao.disabled = true;
  try {
    return await tarefa();
  } finally {
    if (botao) botao.disabled = false;
  }
}

// ==================================
// assets/js/main.js
// ==================================
import { supabaseClient } from './modules/supabase.js';
import { carregarBuJo, iniciarEventosBuJo } from './modules/bujo.js';
import { carregarProjetos, iniciarEventosProjetos } from './modules/projects.js';
import { carregarTimebox, iniciarEventosTimebox } from './modules/timebox.js';
import { carregarFinanceiro, iniciarEventosFinanceiro, renderizarFinanceiro } from './modules/finance.js';
import { carregarHabitos, iniciarEventosHabitos } from './modules/habits.js';
import { carregarConsultas, iniciarEventosConsultas } from './modules/apointments.js';
import { carregarCursos, iniciarEventosCursos } from './modules/courses.js';
import { carregarAniversarios, iniciarEventosAniversarios, renderizarAniversarios } from './modules/aniversaries.js';
import { renderizarCalendario } from './modules/calendar.js';
import { carregarPlanejamento, iniciarEventosPlanejamento, iniciarRecolhimentoSemana, destacarDiaAtual } from './modules/planning.js';
import { iniciarRelogio } from './modules/relogio.js';
import { zerarSemanaSeNecessario, segundaDaSemana } from './modules/semana.js';

const telaLogin = document.getElementById('tela-login');
const dashboardApp = document.getElementById('dashboard-app');
const formLogin = document.getElementById('form-login');

async function verificarSessao() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) {
    mostrarDashboard();
  } else {
    mostrarLogin();
  }
}

function mostrarDashboard() {
  telaLogin.classList.add('hidden');
  dashboardApp.classList.remove('hidden');
  carregarBuJo();
  carregarProjetos();
  carregarTimebox();
  carregarFinanceiro();
  carregarSemana();            // hábitos e focos (zera antes, se a semana virou)
  carregarConsultas();
  carregarCursos();
  carregarAniversarios();
  renderizarCalendario();
  // Logar de novo depois da meia-noite (Sair → Entrar) também precisa atualizar o dia destacado
  destacarDiaAtual();
  diaRenderizado = new Date().toDateString();
  semanaRenderizada = segundaDaSemana();
}

// ==================================
// SEMANA NOVA (segunda-feira)
// ==================================
let zeragemPendente = false;

// Zera antes de carregar, para a tela já mostrar a semana nova
async function carregarSemana() {
  ({ pendente: zeragemPendente } = await zerarSemanaSeNecessario());
  carregarHabitos();
  carregarPlanejamento();
}

// Nova tentativa depois de uma falha: sem repetir o aviso e só recarrega se algo mudou
async function retentarZeragem() {
  const { pendente, zerou } = await zerarSemanaSeNecessario({ silencioso: true });
  zeragemPendente = pendente;
  if (zerou) {
    carregarHabitos();
    carregarPlanejamento();
  }
}

function mostrarLogin() {
  dashboardApp.classList.add('hidden');
  telaLogin.classList.remove('hidden');
}

// ==================================
// VIRADA DO DIA
// O painel fica aberto por horas (ou dias) numa tela. Tudo que depende de "hoje" é desenhado uma
// vez; sem isto, depois da meia-noite calendário, D-1/Hoje/D+1, destaque da semana, aniversários
// e "Vence: Hoje" continuariam no dia anterior.
// ==================================
let diaRenderizado = new Date().toDateString();
let semanaRenderizada = segundaDaSemana();

function verificarViradaDoDia() {
  // Deslogado: o login redesenha tudo ao entrar
  if (dashboardApp.classList.contains('hidden')) return;
  // Não reconstrói a grade do timebox sob um modal aberto; o próximo ciclo tenta de novo
  if (document.querySelector('dialog[open]')) return;

  const hoje = new Date().toDateString();
  if (hoje === diaRenderizado) {
    if (zeragemPendente) retentarZeragem();
    return;
  }
  diaRenderizado = hoje;

  renderizarCalendario();      // também troca o mês/ano no título
  destacarDiaAtual();
  renderizarFinanceiro();      // "Hoje/Ontem/Amanhã" e o vermelho de vencidas (usa os dados já carregados)
  renderizarAniversarios();    // inclusive a troca de mês (usa os dados já carregados)
  carregarTimebox();           // os 3 dias visíveis mudaram

  // Domingo → segunda: zera e relê do servidor (outro aparelho pode já ter zerado)
  if (segundaDaSemana() !== semanaRenderizada) {
    semanaRenderizada = segundaDaSemana();
    carregarSemana();
  } else if (zeragemPendente) {
    retentarZeragem();
  }
}

// Comparar a data a cada minuto é mais robusto que agendar um setTimeout até a meia-noite
// (timers derivam e se perdem quando o computador suspende). Ao voltar o foco, confere na hora.
setInterval(verificarViradaDoDia, 60_000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') verificarViradaDoDia();
});
window.addEventListener('focus', verificarViradaDoDia);

const campoSenha = document.getElementById('login-senha');
const msgErroLogin = document.getElementById('login-erro');
const btnEntrar = document.getElementById('btn-entrar');

function traduzirErroLogin(error) {
  if (/invalid login credentials/i.test(error.message)) return 'E-mail ou senha incorretos.';
  if (/email not confirmed/i.test(error.message)) return 'E-mail ainda não confirmado.';
  if (/failed to fetch|network/i.test(error.message)) return 'Sem conexão. Verifique sua internet.';
  return error.message || 'Não foi possível entrar. Tente novamente.';
}

formLogin.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = campoSenha.value;

  msgErroLogin.textContent = '';
  btnEntrar.disabled = true;
  btnEntrar.textContent = 'Entrando…';

  try {
    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

    if (error) {
      msgErroLogin.textContent = traduzirErroLogin(error);
      campoSenha.select();
      return;
    }

    campoSenha.value = '';
    mostrarDashboard();
  } catch (err) {
    msgErroLogin.textContent = traduzirErroLogin(err);
  } finally {
    btnEntrar.disabled = false;
    btnEntrar.textContent = 'Entrar';
  }
});

document.getElementById('btn-sair').addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
  formLogin.reset();
  msgErroLogin.textContent = '';
  mostrarLogin();
});

iniciarEventosBuJo();
iniciarEventosProjetos();
iniciarEventosTimebox();
iniciarEventosFinanceiro();
iniciarEventosHabitos();
iniciarEventosConsultas();
iniciarAcordeonsWidgets();
iniciarEventosCursos();
iniciarEventosAniversarios();
iniciarEventosPlanejamento();
iniciarRecolhimentoSemana();
iniciarRelogio();
destacarDiaAtual();


function iniciarAcordeonsWidgets() {
  const widgetsFechados = JSON.parse(localStorage.getItem('widgetsFechados')) || {};

  document.querySelectorAll('.widget.collapsible').forEach(widget => {
    const header = widget.querySelector('h3');
    const widgetId = widget.id;

    // Se estiver salvo como fechado, aplica a classe ao carregar
    if (widgetsFechados[widgetId]) {
      widget.classList.add('collapsed');
    }

    // Evento de clique no cabeçalho (h3) para abrir/fechar
    if (header) {
      header.addEventListener('click', () => {
        widget.classList.toggle('collapsed');

        // Atualiza o estado e salva localmente
        widgetsFechados[widgetId] = widget.classList.contains('collapsed');
        localStorage.setItem('widgetsFechados', JSON.stringify(widgetsFechados));
      });
    }
  });
}


verificarSessao();
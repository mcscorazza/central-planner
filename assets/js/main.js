// ==================================
// assets/js/main.js
// ==================================
import { supabaseClient } from './modules/supabase.js';
import { carregarBuJo, iniciarEventosBuJo } from './modules/bujo.js';
import { carregarProjetos, iniciarEventosProjetos } from './modules/projects.js';
import { carregarTimebox, iniciarEventosTimebox } from './modules/timebox.js';
import { carregarFinanceiro, iniciarEventosFinanceiro } from './modules/finance.js';
import { carregarHabitos, iniciarEventosHabitos } from './modules/habits.js';
import { carregarConsultas, iniciarEventosConsultas } from './modules/apointments.js';
import { carregarCursos, iniciarEventosCursos } from './modules/courses.js';
import { carregarAniversarios, iniciarEventosAniversarios } from './modules/aniversaries.js';
import { renderizarCalendario } from './modules/calendar.js';
import { carregarPlanejamento, iniciarEventosPlanejamento, iniciarRecolhimentoSemana, destacarDiaAtual } from './modules/planning.js';
import { iniciarRelogio } from './modules/relogio.js';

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
  carregarHabitos();
  carregarConsultas();
  carregarCursos();
  carregarAniversarios();
  carregarPlanejamento();
  renderizarCalendario();
}

function mostrarLogin() {
  dashboardApp.classList.add('hidden');
  telaLogin.classList.remove('hidden');
}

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
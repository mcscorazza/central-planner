// =====================================
// assets/js/modules/apointments.js
// =====================================

import { supabaseClient } from './supabase.js';
import { escaparHtml, executar, executarLeitura, comBotaoOcupado } from './utils.js';

let consultas = [];

export async function carregarConsultas() {
  const { data, error } = await executarLeitura(
    supabaseClient
      .from('dash_consultas')
      .select('*')
      .order('created_at', { ascending: true })
  );

  if (!error) {
    consultas = data;
    renderizarConsultas();
  }
}

function renderizarConsultas() {
  const lista = document.getElementById('lista-consultas');
  if (!lista) return;

  lista.innerHTML = '';

  consultas.forEach((consulta) => {
    const li = document.createElement('li');
    li.className = 'consulta-item';

    // data_marcada é texto livre digitado pelo usuário: sempre escapar
    li.innerHTML = `
      <div class="consulta-info">
        <span class="consulta-data">${escaparHtml(consulta.data_marcada)}</span>
        <span class="consulta-desc">${escaparHtml(consulta.titulo)}</span>
      </div>
      <span class="consulta-deletar" title="Cancelar Agendamento">✖</span>
    `;

    // Evento: Deletar Consulta (só some da tela depois que o servidor confirma)
    li.querySelector('.consulta-deletar').addEventListener('click', async () => {
      if (!confirm(`Deseja remover o agendamento: ${consulta.titulo}?`)) return;

      li.classList.add('salvando');
      const { error } = await executar(
        supabaseClient.from('dash_consultas').delete().eq('id', consulta.id),
        `Não foi possível remover o agendamento "${consulta.titulo}".`
      );

      if (error) {
        li.classList.remove('salvando');
        return;
      }
      consultas = consultas.filter(c => c.id !== consulta.id);
      renderizarConsultas();
    });

    lista.appendChild(li);
  });

  // Mantive a sua estilização exata de quando a lista está vazia
  if (consultas.length === 0) {
    lista.innerHTML = `<li style="text-align: center; color: var(--text-muted); font-size: 0.85rem; padding: 10px 0;">Nenhuma consulta agendada</li>`;
  }
}

export function iniciarEventosConsultas() {
  const modalConsulta = document.getElementById('modal-consulta');
  const formConsulta = document.getElementById('form-consulta');
  const btnCancelarCons = document.getElementById('btn-cancelar-cons');

  // O botão que fica na interface para abrir o modal (ajuste o ID se necessário)
  const btnNovaConsulta = document.getElementById('btn-nova-consulta');

  // 1. Abrir Modal
  if (btnNovaConsulta) {
    btnNovaConsulta.addEventListener('click', () => {
      // Limpa os campos antes de abrir
      document.getElementById('cons-input-data').value = '';
      document.getElementById('cons-input-desc').value = '';
      modalConsulta.showModal();
    });
  }

  // 2. Cancelar / Fechar Modal
  if (btnCancelarCons) {
    btnCancelarCons.addEventListener('click', () => {
      modalConsulta.close();
    });
  }

  // 3. Salvar (Interceptar o formulário)
  if (formConsulta) {
    formConsulta.addEventListener('submit', async (e) => {
      e.preventDefault();

      const dataMarcada = document.getElementById('cons-input-data').value.trim();
      const titulo = document.getElementById('cons-input-desc').value.trim();
      if (!dataMarcada || !titulo) return;

      await comBotaoOcupado(document.getElementById('btn-salvar-cons'), async () => {
        const { data, error } = await executar(
          supabaseClient
            .from('dash_consultas')
            .insert([{
              titulo: titulo,
              data_marcada: dataMarcada,
              realizado: false
            }])
            .select(),
          'Não foi possível agendar a consulta.'
        );

        const nova = data?.[0];
        // Falhou: o modal continua aberto com os dados digitados
        if (error || !nova) return;

        consultas.push(nova);
        renderizarConsultas();
        modalConsulta.close();
      });
    });
  }
}

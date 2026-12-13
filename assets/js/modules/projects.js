// =====================================
// assets/js/modules/projetos.js
// =====================================

import { supabaseClient } from './supabase.js';
import { escaparHtml, executar, executarLeitura, comBotaoOcupado } from './utils.js';

let projetosAtivos = [];

// Fecha no banco todos os projetos abertos. É só estado de visualização, então a falha
// é registrada no console mas não gera aviso (offline geraria um aviso a cada clique).
function fecharTodosNoBanco() {
  return executar(
    supabaseClient.from('dash_projetos').update({ aberto: false }).eq('aberto', true),
    'Não foi possível salvar o estado dos projetos.',
    { silencioso: true }
  );
}

export async function carregarProjetos() {
  const { data, error } = await executarLeitura(
    supabaseClient
      .from('dash_projetos')
      .select('*, dash_tarefas(*)')
      .order('created_at', { ascending: true })
      .order('concluida', { foreignTable: 'dash_tarefas', ascending: true })
  );

  if (error) return;

  projetosAtivos = data;
  renderizarProjetos();
}

function renderizarProjetos() {
  const container = document.getElementById('lista-projetos-container');
  container.innerHTML = '';

  projetosAtivos.forEach(projeto => {
    const divItem = document.createElement('div');
    divItem.className = `projeto-item ${projeto.aberto ? '' : 'collapsed'}`;

    // Cabeçalho do Projeto
    const divHeader = document.createElement('div');
    divHeader.className = 'projeto-header';
    divHeader.innerHTML = `
      <div class="projeto-titulo">${escaparHtml(projeto.nome)}</div>
      <div class="projeto-acoes">
        <button class="btn-add-tarefa" title="Adicionar Tarefa">+ tarefa</button>
        <span class="btn-deletar-projeto" title="Excluir Projeto">✖</span>
      </div>
    `;

    // Acordeon e Banco de Dados (Exclusivo: abre um, fecha os outros)
    divHeader.querySelector('.projeto-titulo').addEventListener('click', async () => {
      const estavaAberto = projeto.aberto;

      // Atualiza o visual e estado local
      projetosAtivos.forEach(p => p.aberto = false);
      if (!estavaAberto) projeto.aberto = true;
      renderizarProjetos();

      // Salva no banco o estado aberto/fechado em background
      await fecharTodosNoBanco();
      if (projeto.aberto) {
        await executar(
          supabaseClient.from('dash_projetos').update({ aberto: true }).eq('id', projeto.id),
          'Não foi possível salvar o estado dos projetos.',
          { silencioso: true }
        );
      }
    });

    // Modal de Nova Tarefa
    divHeader.querySelector('.btn-add-tarefa').addEventListener('click', (e) => {
      e.stopPropagation();
      document.getElementById('input-id-projeto-tarefa').value = projeto.id;
      document.getElementById('input-desc-tarefa').value = '';
      document.getElementById('modal-nova-tarefa').showModal();
    });

    // Deletar Projeto (Delete Cascade atuará aqui). Só some da tela depois que o servidor confirma.
    divHeader.querySelector('.btn-deletar-projeto').addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm(`Tem certeza que deseja excluir o projeto "${projeto.nome}" e todas as tarefas?`)) return;

      divItem.classList.add('salvando');
      const { error } = await executar(
        supabaseClient.from('dash_projetos').delete().eq('id', projeto.id),
        `Não foi possível excluir o projeto "${projeto.nome}".`
      );

      if (error) {
        divItem.classList.remove('salvando');
        return;
      }
      projetosAtivos = projetosAtivos.filter(p => p.id !== projeto.id);
      renderizarProjetos();
    });

    // Lista de Tarefas
    const ulTarefas = document.createElement('ul');
    ulTarefas.className = 'lista-tarefas';

    const tarefasOrdenadas = projeto.dash_tarefas.sort((a, b) => {
      // Se uma está concluída e a outra não, a pendente (false/0) sobe e a concluída (true/1) desce
      if (a.concluida !== b.concluida) {
        return a.concluida - b.concluida;
      }
      // Se as duas tiverem o mesmo status, desempata pela data de criação
      return new Date(a.created_at) - new Date(b.created_at);
    });

    tarefasOrdenadas.forEach(tarefa => {
      const li = document.createElement('li');
      li.className = `tarefa-item ${tarefa.concluida ? 'concluida' : ''}`;
      li.innerHTML = `
        <input type="checkbox" class="tarefa-checkbox" ${tarefa.concluida ? 'checked' : ''}>
        <span>${escaparHtml(tarefa.descricao)}</span>
      `;

      // Atualizar Tarefa no Banco (otimista: reverte se o servidor recusar)
      li.querySelector('input').addEventListener('change', async (e) => {
        const isChecked = e.target.checked;
        tarefa.concluida = isChecked;
        renderizarProjetos();

        const { error } = await executar(
          supabaseClient.from('dash_tarefas').update({ concluida: isChecked }).eq('id', tarefa.id),
          'Não foi possível atualizar a tarefa.'
        );

        if (error) {
          tarefa.concluida = !isChecked;
          renderizarProjetos();
        }
      });

      ulTarefas.appendChild(li);
    });

    if (projeto.dash_tarefas.length === 0) {
      ulTarefas.innerHTML = `<li class="tarefa-item" style="color: var(--text-muted); font-style: italic; justify-content: center;">Nenhuma tarefa pendente</li>`;
    }

    divItem.appendChild(divHeader);
    divItem.appendChild(ulTarefas);
    container.appendChild(divItem);
  });
}

// Configura os modais e os envios de formulário
export function iniciarEventosProjetos() {
  const modalNovoProj = document.getElementById('modal-novo-projeto');
  const modalNovaTarefa = document.getElementById('modal-nova-tarefa');

  // NOVO PROJETO
  document.getElementById('btn-novo-projeto').addEventListener('click', () => {
    document.getElementById('input-nome-projeto').value = '';
    modalNovoProj.showModal();
  });

  document.getElementById('btn-cancelar-projeto').addEventListener('click', () => modalNovoProj.close());

  document.getElementById('form-novo-projeto').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = document.getElementById('input-nome-projeto').value.trim();
    if (!nome) return;

    await comBotaoOcupado(document.getElementById('btn-salvar-projeto'), async () => {
      // Fecha os outros e cria o novo no banco
      await fecharTodosNoBanco();

      const { data, error } = await executar(
        supabaseClient
          .from('dash_projetos')
          .insert([{ nome: nome, aberto: true }])
          .select('*, dash_tarefas(*)'),
        'Não foi possível criar o projeto.'
      );

      const novo = data?.[0];
      // Falhou: o modal continua aberto com o nome digitado
      if (error || !novo) return;

      projetosAtivos.forEach(p => p.aberto = false);
      projetosAtivos.push(novo);
      renderizarProjetos();
      modalNovoProj.close();
    });
  });

  // NOVA TAREFA
  document.getElementById('btn-cancelar-tarefa').addEventListener('click', () => modalNovaTarefa.close());

  document.getElementById('form-nova-tarefa').addEventListener('submit', async (e) => {
    e.preventDefault();
    const idProj = document.getElementById('input-id-projeto-tarefa').value;
    const desc = document.getElementById('input-desc-tarefa').value.trim();
    if (!desc) return;

    await comBotaoOcupado(document.getElementById('btn-salvar-tarefa'), async () => {
      const { data, error } = await executar(
        supabaseClient
          .from('dash_tarefas')
          .insert([{ projeto_id: idProj, descricao: desc, concluida: false }])
          .select(),
        'Não foi possível adicionar a tarefa.'
      );

      const nova = data?.[0];
      // Falhou: o modal continua aberto com a descrição digitada
      if (error || !nova) return;

      modalNovaTarefa.close();

      // Acha o projeto localmente e insere a tarefa
      const projeto = projetosAtivos.find(p => p.id === idProj);
      if (projeto) {
        projeto.dash_tarefas.push(nova);
        projeto.aberto = true; // Força abrir para mostrar
        renderizarProjetos();
        // Atualiza banco pra deixar aberto
        await executar(
          supabaseClient.from('dash_projetos').update({ aberto: true }).eq('id', idProj),
          'Não foi possível salvar o estado dos projetos.',
          { silencioso: true }
        );
      }
    });
  });
}

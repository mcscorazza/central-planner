// =====================================
// assets/js/modules/planejamento.js
// =====================================

import { supabaseClient } from './supabase.js';
import { escaparHtml, executar, executarLeitura, comBotaoOcupado } from './utils.js';

// =====================================
// 1. FUNÇÃO PARA DESENHAR NA TELA
// =====================================
function desenharTarefaNaTela(listaContainer, id, texto, concluida) {
  const novaLi = document.createElement('li');
  novaLi.dataset.id = id;
  if (concluida) novaLi.classList.add('concluida');
  novaLi.innerHTML = `
    <span class="foco-texto">${escaparHtml(texto)}</span>
    <button class="btn-deletar-foco" title="Remover foco">✖</button>
  `;
  listaContainer.appendChild(novaLi);
}

// =====================================
// 2. CARREGAR OS DADOS DO BANCO
// =====================================
export async function carregarPlanejamento() {
  const { data, error } = await executarLeitura(
    supabaseClient
      .from('dash_macro_semana')
      .select('*')
      .order('created_at', { ascending: true })
  );

  if (error) return;

  document.querySelectorAll('.macro-tarefas').forEach(ul => ul.innerHTML = '');
  data.forEach(tarefa => {
    // Comparação direta (não monta seletor CSS com valor vindo do banco)
    const cardCorreto = [...document.querySelectorAll('.dia-card')].find(c => c.dataset.dia === tarefa.dia_semana);
    if (cardCorreto) {
      const listaTarefas = cardCorreto.querySelector('.macro-tarefas');
      desenharTarefaNaTela(listaTarefas, tarefa.id, tarefa.texto, tarefa.concluida);
    }
  });
}

// =====================================
// 3. EVENTOS: ADICIONAR, EDITAR E DELETAR
// =====================================
export function iniciarEventosPlanejamento() {
  const modalFoco = document.getElementById('modal-foco');
  const formFoco = document.getElementById('form-foco');
  const inputDiaOculto = document.getElementById('input-foco-dia');
  const inputTextoFoco = document.getElementById('input-foco-texto');
  const tituloModal = document.getElementById('modal-foco-titulo');

  document.querySelectorAll('.btn-add-foco').forEach(botao => {
    botao.addEventListener('click', (e) => {
      const cardDia = e.target.closest('.dia-card');
      const diaDaSemana = cardDia.dataset.dia;

      inputDiaOculto.value = diaDaSemana;
      inputTextoFoco.value = '';

      const nomesDias = {
        segunda: 'Segunda-feira', terca: 'Terça-feira', quarta: 'Quarta-feira',
        quinta: 'Quinta-feira', sexta: 'Sexta-feira', sabado: 'Sábado', domingo: 'Domingo'
      };
      tituloModal.innerText = `🎯 Foco para ${nomesDias[diaDaSemana]}`;

      modalFoco.showModal();
    });
  });

  document.getElementById('btn-cancelar-foco')?.addEventListener('click', () => modalFoco.close());

  // --- SALVAR NO BANCO ---
  if (formFoco) {
    formFoco.addEventListener('submit', async (e) => {
      e.preventDefault();

      const texto = inputTextoFoco.value.trim();
      const dia = inputDiaOculto.value;

      if (texto) {
        await comBotaoOcupado(formFoco.querySelector('[type="submit"]'), async () => {
          // Insere no banco de dados
          const { data, error } = await executar(
            supabaseClient
              .from('dash_macro_semana')
              .insert([{ dia_semana: dia, texto: texto, concluida: false }])
              .select(),
            'Não foi possível salvar o foco.'
          );

          const tarefaSalva = data?.[0];
          // Falhou: o modal continua aberto com o texto digitado
          if (error || !tarefaSalva) return;

          const cardCorreto = document.querySelector(`.dia-card[data-dia="${dia}"]`);
          const listaTarefas = cardCorreto.querySelector('.macro-tarefas');
          desenharTarefaNaTela(listaTarefas, tarefaSalva.id, tarefaSalva.texto, tarefaSalva.concluida);

          modalFoco.close();
        });
      }
    });
  }

  // --- ATUALIZAR STATUS E DELETAR ---
  const gridSemana = document.querySelector('.semana-grid');
  if (gridSemana) {
    gridSemana.addEventListener('click', async (e) => {

      const li = e.target.closest('li');
      if (!li) return;

      const idDaTarefa = li.dataset.id;

      // DELETAR
      if (e.target.classList.contains('btn-deletar-foco')) {
        if (confirm('Remover este foco?')) {
          li.classList.add('salvando');
          const { error } = await executar(
            supabaseClient.from('dash_macro_semana').delete().eq('id', idDaTarefa),
            'Não foi possível remover o foco.'
          );

          if (error) {
            li.classList.remove('salvando');
            return;
          }
          li.remove(); // só some da tela depois que o servidor confirma
        }
        return;
      }

      // MARCAR CONCLUÍDO
      const clicouNoTexto = e.target.classList.contains('foco-texto');
      const clicouNaLinha = e.target.tagName === 'LI';

      if (clicouNoTexto || clicouNaLinha) {
        // Otimista: reverte a marcação se o servidor recusar
        const estaConcluida = li.classList.toggle('concluida');
        const { error } = await executar(
          supabaseClient.from('dash_macro_semana').update({ concluida: estaConcluida }).eq('id', idDaTarefa),
          'Não foi possível atualizar o foco.'
        );

        if (error) li.classList.toggle('concluida', !estaConcluida);
      }
    });
  }
}

// =====================================
// RECOLHER / EXPANDIR A SEMANA
// =====================================
const CHAVE_SEMANA_ABERTA = 'planejamentoSemanalAberto';

export function iniciarRecolhimentoSemana() {
  const secao = document.getElementById('planejamento-semanal');
  const botao = document.getElementById('btn-toggle-semana');
  if (!secao || !botao) return;

  const aplicar = (aberto) => {
    secao.classList.toggle('collapsed', !aberto);
    botao.setAttribute('aria-expanded', String(aberto));
  };

  // Padrão: recolhido. Só abre se o usuário deixou aberto da última vez.
  aplicar(localStorage.getItem(CHAVE_SEMANA_ABERTA) === 'true');

  botao.addEventListener('click', () => {
    const abrir = secao.classList.contains('collapsed');
    aplicar(abrir);
    localStorage.setItem(CHAVE_SEMANA_ABERTA, String(abrir));
  });
}

// =====================================
// 4. DESTACAR O DIA DE HOJE
// =====================================
export function destacarDiaAtual() {
  // O JavaScript conta os dias de 0 a 6. 
  // Criamos um array na mesma ordem batendo com os seus 'data-dia'
  const diasDaSemana = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

  // Pega o número do dia de hoje e acha a palavra correspondente
  const hoje = new Date().getDay();
  const nomeDiaDeHoje = diasDaSemana[hoje];

  // 1. Remove a classe 'atual' de TODOS os cards (limpa o HTML fixo)
  document.querySelectorAll('.dia-card').forEach(card => {
    card.classList.remove('atual');
  });

  // 2. Acha o card de hoje e adiciona a classe 'atual'
  const cardHoje = document.querySelector(`.dia-card[data-dia="${nomeDiaDeHoje}"]`);
  if (cardHoje) {
    cardHoje.classList.add('atual');
  }
}
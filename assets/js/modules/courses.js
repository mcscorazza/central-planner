// =====================================
// assets/js/modules/courses.js
// =====================================

import { supabaseClient } from './supabase.js';
import { escaparHtml, executar, executarLeitura } from './utils.js';

let cursos = [];
// Ids dos cursos expandidos. renderizarCursos() recria todos os <details> a cada
// alteração, então o estado aberto/fechado precisa viver fora do DOM.
const cursosAbertos = new Set();

export async function carregarCursos() {
  const { data, error } = await executarLeitura(
    supabaseClient
      .from('dash_cursos')
      .select('*')
      .order('created_at', { ascending: true })
  );

  if (!error) {
    cursos = data;
    renderizarCursos();
  }
}

function renderizarCursos() {
  const container = document.getElementById('lista-cursos-container');
  if (!container) return;

  container.innerHTML = '';

  cursos.forEach((curso) => {
    // Usamos <details> nativo do HTML para o Acordeon
    const details = document.createElement('details');
    details.className = 'curso-item';
    details.open = cursosAbertos.has(curso.id);
    details.addEventListener('toggle', () => {
      if (details.open) cursosAbertos.add(curso.id);
      else cursosAbertos.delete(curso.id);
    });

    const estacoesTotal = curso.estacoes.length;
    const estacoesConcluidas = curso.estacoes.filter(e => e.concluida).length;
    let progresso = estacoesTotal > 0 ? Math.round((estacoesConcluidas / estacoesTotal) * 100) : 0;

    const summary = document.createElement('summary');
    summary.innerHTML = `
      <div class="curso-header">
        <span class="curso-titulo">${escaparHtml(curso.titulo)}</span>
        <div class="curso-acoes">
          <span class="curso-progresso">${progresso}%</span>
          <span class="curso-deletar" title="Excluir Roadmap">✖</span>
        </div>
      </div>
    `;

    summary.querySelector('.curso-deletar').addEventListener('click', async (e) => {
      e.preventDefault();
      if (!confirm(`Remover o roadmap "${curso.titulo}" inteiro?`)) return;

      details.classList.add('salvando');
      const { error } = await executar(
        supabaseClient.from('dash_cursos').delete().eq('id', curso.id),
        `Não foi possível remover o roadmap "${curso.titulo}".`
      );

      if (error) {
        details.classList.remove('salvando');
        return;
      }
      cursosAbertos.delete(curso.id);
      // Filtra por id: o índice do forEach pode estar defasado depois do await
      cursos = cursos.filter(c => c.id !== curso.id);
      renderizarCursos();
    });

    details.appendChild(summary);
    const ulEstacoes = document.createElement('ul');
    ulEstacoes.className = 'lista-estacoes';

    curso.estacoes.forEach((estacao) => {
      const li = document.createElement('li');
      li.className = `estacao-item ${estacao.concluida ? 'concluida' : ''}`;

      li.innerHTML = `
        <input type="checkbox" class="estacao-checkbox" ${estacao.concluida ? 'checked' : ''}>
        <span>${escaparHtml(estacao.nome)}</span>
      `;

      // Otimista: reverte a estação se o servidor recusar
      li.querySelector('input').addEventListener('change', async (e) => {
        const marcada = e.target.checked;
        estacao.concluida = marcada;
        renderizarCursos();

        const { error } = await executar(
          supabaseClient.from('dash_cursos').update({ estacoes: curso.estacoes }).eq('id', curso.id),
          'Não foi possível atualizar o roadmap.'
        );

        if (error) {
          estacao.concluida = !marcada;
          renderizarCursos();
        }
      });

      ulEstacoes.appendChild(li);
    });

    const btnNovaEstacao = document.createElement('button');
    btnNovaEstacao.className = 'btn-add-estacao';
    btnNovaEstacao.innerText = '+ Adicionar Estação';
    btnNovaEstacao.addEventListener('click', async () => {
      const nomeEstacao = prompt(`Nome da nova estação/tópico para o roadmap "${curso.titulo}":`);
      if (nomeEstacao && nomeEstacao.trim() !== '') {
        const nova = { nome: nomeEstacao.trim(), concluida: false };
        curso.estacoes.push(nova);
        cursosAbertos.add(curso.id); // mantém aberto após o redesenho
        renderizarCursos();

        const { error } = await executar(
          supabaseClient.from('dash_cursos').update({ estacoes: curso.estacoes }).eq('id', curso.id),
          `Não foi possível adicionar a estação "${nova.nome}".`
        );

        if (error) {
          curso.estacoes = curso.estacoes.filter(e => e !== nova);
          renderizarCursos();
        }
      }
    });

    const acoesContainer = document.createElement('div');
    acoesContainer.className = 'estacao-acoes-container';
    acoesContainer.appendChild(btnNovaEstacao);

    details.appendChild(ulEstacoes);
    details.appendChild(acoesContainer);
    container.appendChild(details);
  });
}

export function iniciarEventosCursos() {
  const btnNovoCurso = document.getElementById('btn-novo-curso');
  if (btnNovoCurso) {
    btnNovoCurso.addEventListener('click', async () => {
      const titulo = prompt('Qual o nome do novo Roadmap ou Curso?');
      if (titulo && titulo.trim() !== '') {
        const { data, error } = await executar(
          supabaseClient
            .from('dash_cursos')
            .insert([{ titulo: titulo.trim(), estacoes: [] }])
            .select(),
          `Não foi possível criar o roadmap "${titulo.trim()}".`
        );

        if (!error && data?.[0]) {
          cursos.push(data[0]);
          renderizarCursos();
        }
      }
    });
  }
}

// =====================================
// assets/js/modules/courses.js
// =====================================

import { supabaseClient } from './supabase.js';

let cursos = [];
// Ids dos cursos expandidos. renderizarCursos() recria todos os <details> a cada
// alteração, então o estado aberto/fechado precisa viver fora do DOM.
const cursosAbertos = new Set();

export async function carregarCursos() {
  const { data, error } = await supabaseClient
    .from('dash_cursos')
    .select('*')
    .order('created_at', { ascending: true });

  if (!error) {
    cursos = data;
    renderizarCursos();
  }
}

function renderizarCursos() {
  const container = document.getElementById('lista-cursos-container');
  if (!container) return;

  container.innerHTML = '';

  cursos.forEach((curso, indexCurso) => {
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
        <span class="curso-titulo">${curso.titulo}</span>
        <div class="curso-acoes">
          <span class="curso-progresso">${progresso}%</span>
          <span class="curso-deletar" title="Excluir Roadmap">✖</span>
        </div>
      </div>
    `;

    summary.querySelector('.curso-deletar').addEventListener('click', async (e) => {
      e.preventDefault();
      if (confirm(`Remover o roadmap "${curso.titulo}" inteiro?`)) {
        const idDoCurso = curso.id;
        cursosAbertos.delete(idDoCurso);
        cursos.splice(indexCurso, 1);
        renderizarCursos();

        await supabaseClient.from('dash_cursos').delete().eq('id', idDoCurso);
      }
    });

    details.appendChild(summary);
    const ulEstacoes = document.createElement('ul');
    ulEstacoes.className = 'lista-estacoes';

    curso.estacoes.forEach((estacao, indexEstacao) => {
      const li = document.createElement('li');
      li.className = `estacao-item ${estacao.concluida ? 'concluida' : ''}`;

      li.innerHTML = `
        <input type="checkbox" class="estacao-checkbox" ${estacao.concluida ? 'checked' : ''}>
        <span>${estacao.nome}</span>
      `;

      li.querySelector('input').addEventListener('change', async (e) => {
        curso.estacoes[indexEstacao].concluida = e.target.checked;
        renderizarCursos();

        await supabaseClient
          .from('dash_cursos')
          .update({ estacoes: curso.estacoes })
          .eq('id', curso.id);
      });

      ulEstacoes.appendChild(li);
    });

    const btnNovaEstacao = document.createElement('button');
    btnNovaEstacao.className = 'btn-add-estacao';
    btnNovaEstacao.innerText = '+ Adicionar Estação';
    btnNovaEstacao.addEventListener('click', async () => {
      const nomeEstacao = prompt(`Nome da nova estação/tópico para o roadmap "${curso.titulo}":`);
      if (nomeEstacao && nomeEstacao.trim() !== '') {
        curso.estacoes.push({ nome: nomeEstacao.trim(), concluida: false });
        cursosAbertos.add(curso.id); // mantém aberto após o redesenho
        renderizarCursos();
        await supabaseClient
          .from('dash_cursos')
          .update({ estacoes: curso.estacoes })
          .eq('id', curso.id);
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
        const { data, error } = await supabaseClient
          .from('dash_cursos')
          .insert([{ titulo: titulo.trim(), estacoes: [] }])
          .select();

        if (!error && data) {
          cursos.push(data[0]);
          renderizarCursos();
        }
      }
    });
  }
}
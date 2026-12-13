// =======================================
// assets/js/modules/habits.js
// =======================================

import { supabaseClient } from './supabase.js';
import { escaparHtml, executar, executarLeitura } from './utils.js';

let habitos = [];
const iniciaisDias = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export async function carregarHabitos() {
  const { data, error } = await executarLeitura(
    supabaseClient
      .from('dash_habitos')
      .select('*')
      .order('created_at', { ascending: true })
  );

  if (!error) {
    habitos = data;
    renderizarHabitos();
  }
}

function renderizarHabitos() {
  const container = document.getElementById('lista-habitos-container');
  container.innerHTML = '';

  habitos.forEach((habito) => {
    const divItem = document.createElement('div');
    divItem.className = 'habito-item';

    // Nome do hábito e botão de deletar
    const divInfo = document.createElement('div');
    divInfo.style.display = 'flex';
    divInfo.style.alignItems = 'center';
    divInfo.innerHTML = `
      <span class="habito-nome" title="${escaparHtml(habito.nome)}">${escaparHtml(habito.nome)}</span>
      <span class="habito-deletar" title="Excluir hábito">✖</span>
    `;

    // Evento: Deletar hábito (só some da tela depois que o servidor confirma)
    divInfo.querySelector('.habito-deletar').addEventListener('click', async () => {
      if (!confirm(`Remover o hábito "${habito.nome}"?`)) return;

      divItem.classList.add('salvando');
      const { error } = await executar(
        supabaseClient.from('dash_habitos').delete().eq('id', habito.id),
        `Não foi possível remover o hábito "${habito.nome}".`
      );

      if (error) {
        divItem.classList.remove('salvando');
        return;
      }
      // Filtra por id: o índice do forEach pode estar defasado depois do await
      habitos = habitos.filter(h => h.id !== habito.id);
      renderizarHabitos();
    });

    // Grid de dias
    const divDias = document.createElement('div');
    divDias.className = 'habito-dias';

    habito.dias.forEach((concluido, indexDia) => {
      const divDia = document.createElement('div');
      divDia.className = `dia ${concluido ? 'concluido' : ''}`;
      divDia.innerText = iniciaisDias[indexDia];
      divDia.title = iniciaisDias[indexDia];

      // Evento: Alternar status do dia ao clicar (otimista: reverte se o servidor recusar)
      divDia.addEventListener('click', async () => {
        const novoValor = !habito.dias[indexDia];
        habito.dias[indexDia] = novoValor;
        renderizarHabitos(); // Atualiza a tela imediatamente

        const { error } = await executar(
          supabaseClient.from('dash_habitos').update({ dias: habito.dias }).eq('id', habito.id),
          'Não foi possível salvar o hábito.'
        );

        if (error) {
          habito.dias[indexDia] = !novoValor;
          renderizarHabitos();
        }
      });

      divDias.appendChild(divDia);
    });

    divItem.appendChild(divInfo);
    divItem.appendChild(divDias);
    container.appendChild(divItem);
  });
}

export function iniciarEventosHabitos() {
  const btnNovo = document.getElementById('btn-novo-habito');

  const btnLimparSemana = document.getElementById('btn-limpar-habitos');

  if (btnLimparSemana) {
    btnLimparSemana.addEventListener('click', async () => {
      if (habitos.length === 0) return;

      if (confirm('Tem certeza que deseja zerar todos os dias para iniciar uma nova semana?')) {
        const arrayVazio = [false, false, false, false, false, false, false];
        const ids = habitos.map(h => h.id);

        // Uma única atualização: ou zera todos os hábitos ou nenhum
        btnLimparSemana.disabled = true;
        const { error } = await executar(
          supabaseClient.from('dash_habitos').update({ dias: arrayVazio }).in('id', ids),
          'Não foi possível zerar os hábitos.'
        );
        btnLimparSemana.disabled = false;
        if (error) return;

        habitos.forEach(habito => {
          habito.dias = [...arrayVazio];
        });
        renderizarHabitos();
      }
    });
  }

  btnNovo.addEventListener('click', async () => {
    const nome = prompt('Qual o nome do novo hábito?');
    if (nome && nome.trim() !== '') {
      const arrayVazio = [false, false, false, false, false, false, false];

      const { data, error } = await executar(
        supabaseClient
          .from('dash_habitos')
          .insert([{ nome: nome.trim(), dias: arrayVazio }])
          .select(),
        `Não foi possível criar o hábito "${nome.trim()}".`
      );

      if (!error && data?.[0]) {
        habitos.push(data[0]);
        renderizarHabitos();
      }
    }
  });
}

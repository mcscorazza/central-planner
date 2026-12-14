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

// Novas consultas são gravadas como "AAAA-MM-DDTHH:MM". As antigas são texto livre ("12/08 às 14:00").
const FORMATO_ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;
const FORMATO_ANTIGO = /^\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?:\D{0,5}?(\d{1,2})\s*[:h]\s*(\d{2})?)?/i;

// Data local, ou null se o dia/mês não existir
function montarData(ano, mes, dia, hora = 0, minuto = 0) {
  const data = new Date(ano, mes - 1, dia, hora, minuto);
  return data.getMonth() === mes - 1 && data.getDate() === dia ? data : null;
}

function dataDaConsulta({ data_marcada, created_at }) {
  const texto = String(data_marcada ?? '');

  const iso = texto.match(FORMATO_ISO);
  if (iso) return montarData(...iso.slice(1).map(Number));

  const antigo = texto.match(FORMATO_ANTIGO);
  if (!antigo) return null;
  const [dia, mes, ano, hora, minuto] = antigo.slice(1).map(v => Number(v ?? 0));
  if (antigo[3]) return montarData(ano < 100 ? 2000 + ano : ano, mes, dia, hora, minuto);

  // Sem ano: consulta é marcada para depois do cadastro (com 30 dias de folga para registro atrasado)
  const cadastro = new Date(created_at ?? Date.now());
  const limite = cadastro.getTime() - 30 * 24 * 60 * 60 * 1000;
  const noAno = montarData(cadastro.getFullYear(), mes, dia, hora, minuto);
  return noAno && noAno.getTime() >= limite ? noAno : montarData(cadastro.getFullYear() + 1, mes, dia, hora, minuto);
}

// Texto exibido: formata as novas; as antigas aparecem como foram digitadas
function textoDaData(consulta) {
  if (!FORMATO_ISO.test(consulta.data_marcada)) return consulta.data_marcada;
  const data = dataDaConsulta(consulta);
  if (!data) return consulta.data_marcada;

  const dois = (n) => String(n).padStart(2, '0');
  const ano = data.getFullYear() === new Date().getFullYear() ? '' : `/${data.getFullYear()}`;
  return `${dois(data.getDate())}/${dois(data.getMonth() + 1)}${ano} às ${dois(data.getHours())}:${dois(data.getMinutes())}`;
}

// Mais próxima primeiro; texto que não é data vai para o fim, na ordem de cadastro
function ordenarPorData(lista) {
  const quando = (c) => dataDaConsulta(c)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return [...lista].sort((a, b) => quando(a) - quando(b));
}

function renderizarConsultas() {
  const lista = document.getElementById('lista-consultas');
  if (!lista) return;

  lista.innerHTML = '';

  ordenarPorData(consultas).forEach((consulta) => {
    const li = document.createElement('li');
    li.className = 'consulta-item';

    // data_marcada pode ser texto livre antigo: sempre escapar
    li.innerHTML = `
      <div class="consulta-info">
        <span class="consulta-data">${escaparHtml(textoDaData(consulta))}</span>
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

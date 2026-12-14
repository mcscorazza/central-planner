// =======================================
// assets/js/modules/finance.js
// =======================================

import { supabaseClient } from './supabase.js';
import { escaparHtml, executar, executarLeitura, comBotaoOcupado } from './utils.js';

let contas = [];

export async function carregarFinanceiro() {
  const { data, error } = await executarLeitura(
    supabaseClient
      .from('dash_financas')
      .select('*')
      .order('created_at', { ascending: true })
  );

  if (error) return;

  contas = data;
  renderizarFinanceiro();
}

// Converte "AAAA-MM-DD" (ou o legado "DD/MM/AAAA") em Date à meia-noite LOCAL.
// Não usar new Date("AAAA-MM-DD"): ela interpreta como UTC, que no Brasil é 21h do dia anterior.
function paraDataLocal(dataStr) {
  if (!dataStr) return null;

  let ano, mes, dia;
  if (dataStr.includes('-')) {
    [ano, mes, dia] = dataStr.split('-');
  } else if (dataStr.includes('/')) {
    [dia, mes, ano] = dataStr.split('/');
  } else {
    return null;
  }

  const data = new Date(parseInt(ano, 10), parseInt(mes, 10) - 1, parseInt(dia, 10));
  return isNaN(data.getTime()) ? null : data;
}

function inicioDeHoje() {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  return hoje;
}

// Vencida ou vencendo hoje (destaque em vermelho)
function venceAteHoje(dataStr) {
  const dataConta = paraDataLocal(dataStr);
  return dataConta !== null && dataConta <= inicioDeHoje();
}

function formatarTextoVencimento(dataStr) {
  if (!dataStr) return 'Sem data';

  const dataConta = paraDataLocal(dataStr);
  if (!dataConta) return dataStr;

  const hoje = inicioDeHoje();

  const amanha = new Date(hoje);
  amanha.setDate(hoje.getDate() + 1);
  
  const ontem = new Date(hoje);
  ontem.setDate(hoje.getDate() - 1);

  const tempoConta = dataConta.getTime();
  
  if (tempoConta === hoje.getTime()) return 'Hoje';
  if (tempoConta === amanha.getTime()) return 'Amanhã';
  if (tempoConta === ontem.getTime()) return 'Ontem';

  const dia = String(dataConta.getDate()).padStart(2, '0');
  const mes = String(dataConta.getMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${dataConta.getFullYear()}`;
}

export function renderizarFinanceiro() {
  const lista = document.getElementById('lista-financeira');
  lista.innerHTML = '';
  let totalPendente = 0;

  const contasOrdenadas = [...contas].sort((a, b) => {
    if (a.pago !== b.pago) {
      return a.pago - b.pago; 
    }

    // Sem data (ou data inválida) vai para o fim da lista
    const converterParaData = (dataStr) => {
      const data = paraDataLocal(dataStr);
      return data ? data.getTime() : 9999999999999;
    };

    const valorA = converterParaData(a.vencimento);
    const valorB = converterParaData(b.vencimento);

    // 2. Desempate: Menor data (mais próxima) fica no topo
    return valorA - valorB;
  });

  contasOrdenadas.forEach(conta => {
const li = document.createElement('li');
    li.className = `fin-item ${conta.pago ? 'pago' : ''}`;
    const textoVencimento = formatarTextoVencimento(conta.vencimento);
    
    let estiloData = '';
    if (!conta.pago && venceAteHoje(conta.vencimento)) {
       estiloData = 'color: var(--cor-falha); font-weight: bold;';
    }

    li.innerHTML = `
      <div class="fin-status" title="Clique para alterar o status"></div>
      <div class="fin-detalhes">
          <span class="fin-nome">${escaparHtml(conta.nome)}</span>
          <span class="fin-vencimento" style="${estiloData}">Vence: ${escaparHtml(textoVencimento)}</span>
      </div>
      <span class="fin-valor">R$ ${conta.valor.toFixed(2).replace('.', ',')}</span>
      <span class="fin-deletar" title="Excluir conta">✖</span>
    `;

    // Evento: Marcar/Desmarcar como Pago (otimista: reverte se o servidor recusar)
    li.querySelector('.fin-status').addEventListener('click', async () => {
      const novoPago = !conta.pago;
      conta.pago = novoPago;
      renderizarFinanceiro(); // Atualiza a tela (e o total) instantaneamente

      const { error } = await executar(
        supabaseClient.from('dash_financas').update({ pago: novoPago }).eq('id', conta.id),
        'Não foi possível atualizar a conta.'
      );

      if (error) {
        conta.pago = !novoPago;
        renderizarFinanceiro();
      }
    });

    // Evento: Deletar Conta (só some da tela depois que o servidor confirma)
    li.querySelector('.fin-deletar').addEventListener('click', async () => {
      if (!confirm(`Deseja remover a conta "${conta.nome}"?`)) return;

      li.classList.add('salvando');
      const { error } = await executar(
        supabaseClient.from('dash_financas').delete().eq('id', conta.id),
        `Não foi possível remover a conta "${conta.nome}".`
      );

      if (error) {
        li.classList.remove('salvando');
        return;
      }
      contas = contas.filter(c => c.id !== conta.id);
      renderizarFinanceiro();
    });

    lista.appendChild(li);

    if (!conta.pago) {
      totalPendente += parseFloat(conta.valor);
    }
  });

  // Atualiza o total na tela
  const spanTotal = document.getElementById('fin-total');
  spanTotal.innerText = `R$ ${totalPendente.toFixed(2).replace('.', ',')}`;
  
  if (totalPendente === 0) {
    spanTotal.style.color = 'var(--text-muted)';
  } else {
    spanTotal.style.color = 'var(--cor-falha)'; // Alerta visual quando há contas
  }
}

export function iniciarEventosFinanceiro() {
  const modalFin = document.getElementById('modal-financeiro');
  const btnNovaConta = document.getElementById('btn-nova-conta');
  const formFin = document.getElementById('form-financeiro');
  const btnCancelarFin = document.getElementById('btn-cancelar-fin');

  // Abre Modal
  btnNovaConta.addEventListener('click', () => {
    document.getElementById('fin-input-nome').value = '';
    document.getElementById('fin-input-vencimento').value = '';
    document.getElementById('fin-input-valor').value = '';
    modalFin.showModal();
  });

  // Cancela Modal
  btnCancelarFin.addEventListener('click', () => modalFin.close());

  // Salvar Nova Conta (Insert)
  formFin.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const nome = document.getElementById('fin-input-nome').value.trim();
    const vencimento = document.getElementById('fin-input-vencimento').value;
    const valor = parseFloat(document.getElementById('fin-input-valor').value);
    if (!nome || Number.isNaN(valor)) return;

    await comBotaoOcupado(document.getElementById('btn-salvar-fin'), async () => {
      const { data, error } = await executar(
        supabaseClient
          .from('dash_financas')
          .insert([{ nome, vencimento, valor, pago: false }])
          .select(),
        'Não foi possível adicionar a conta.'
      );

      const nova = data?.[0];
      // Falhou: o modal continua aberto com os dados digitados
      if (error || !nova) return;

      contas.push(nova);
      renderizarFinanceiro();
      modalFin.close();
    });
  });
}
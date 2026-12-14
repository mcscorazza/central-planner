// =====================================
// assets/js/modules/semana.js
// Zera hábitos e focos da semana na segunda-feira.
// A marca da última zeragem fica nos metadados do usuário (Supabase Auth), então vale para todos
// os aparelhos: um notebook ligado na terça não apaga o que foi marcado no monitor na segunda.
// =====================================

import { supabaseClient } from './supabase.js';
import { executar, notificar } from './utils.js';

const MENSAGEM_ERRO = 'Não foi possível zerar a semana. Vou tentar de novo.';

// Cada tabela tem a própria marca: se uma falhar, a outra não é zerada de novo na nova tentativa
const ZERAGENS = [
  {
    marca: 'habitos_zerados_em',
    tabela: 'dash_habitos',
    filtrar: (consulta) => consulta,
    valores: () => ({ dias: [false, false, false, false, false, false, false] }),
  },
  {
    marca: 'focos_zerados_em',
    tabela: 'dash_macro_semana',
    filtrar: (consulta) => consulta.eq('concluida', true), // desmarca; não apaga nada
    valores: () => ({ concluida: false }),
  },
];

// Segunda-feira (data local) da semana, "AAAA-MM-DD". O domingo pertence à semana iniciada 6 dias antes.
export function segundaDaSemana(data = new Date()) {
  const segunda = new Date(data.getFullYear(), data.getMonth(), data.getDate() - ((data.getDay() + 6) % 7));
  const mes = String(segunda.getMonth() + 1).padStart(2, '0');
  const dia = String(segunda.getDate()).padStart(2, '0');
  return `${segunda.getFullYear()}-${mes}-${dia}`;
}

async function zerarTabela({ tabela, filtrar, valores }, opcoes) {
  const { data: linhas, error } = await executar(
    filtrar(supabaseClient.from(tabela).select('id')), MENSAGEM_ERRO, opcoes
  );
  if (error) return false;
  if (!linhas?.length) return true;

  const { data: alteradas, error: erroUpdate } = await executar(
    supabaseClient.from(tabela).update(valores()).in('id', linhas.map(l => l.id)).select('id'),
    MENSAGEM_ERRO, opcoes
  );
  if (erroUpdate) return false;

  // Sem erro mas faltando linhas: o banco recusou em silêncio (RLS)
  if ((alteradas?.length ?? 0) < linhas.length) {
    if (!opcoes.silencioso) notificar(MENSAGEM_ERRO);
    return false;
  }
  return true;
}

async function zerar(opcoes) {
  // getUser() lê do servidor (getSession() poderia devolver uma marca antiga guardada no aparelho).
  // Silencioso: sem rede, o carregamento dos widgets já avisa.
  const { data, error } = await executar(supabaseClient.auth.getUser(), MENSAGEM_ERRO, { silencioso: true });
  if (error || !data?.user) return { pendente: true, zerou: false };

  const marcas = data.user.user_metadata ?? {};
  const semana = segundaDaSemana();
  const novasMarcas = {};
  let pendente = false;
  let zerou = false;

  for (const zeragem of ZERAGENS) {
    const ultima = marcas[zeragem.marca];
    if (ultima && ultima >= semana) continue; // já feita nesta semana, aqui ou em outro aparelho

    // Primeira vez: não dá para saber se o que está marcado já é desta semana, então só registra
    if (ultima) {
      if (!(await zerarTabela(zeragem, opcoes))) {
        pendente = true;
        continue;
      }
      zerou = true;
    }
    novasMarcas[zeragem.marca] = semana;
  }

  if (Object.keys(novasMarcas).length) {
    const { error: erroMarca } = await executar(
      supabaseClient.auth.updateUser({ data: novasMarcas }), MENSAGEM_ERRO, opcoes
    );
    if (erroMarca) pendente = true;
  }

  return { pendente, zerou };
}

let emAndamento = null;

/**
 * Zera o que ainda não foi zerado nesta semana. Chamadas simultâneas compartilham a mesma execução.
 * Retorna { pendente: algo falhou e precisa de nova tentativa, zerou: algum dado mudou no servidor }.
 */
export function zerarSemanaSeNecessario({ silencioso = false } = {}) {
  emAndamento ??= zerar({ silencioso }).finally(() => { emAndamento = null; });
  return emAndamento;
}

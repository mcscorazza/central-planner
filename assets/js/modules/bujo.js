// =======================================
// assets/js/modules/bujo.js
// =======================================

import { supabaseClient } from './supabase.js';
import { escaparHtml, executar, executarLeitura, notificar } from './utils.js';

const bujoList = document.getElementById('bujo-list');

const CARACTERES = { pendente: '•', concluido: '✓', migrado: '>', nota: '-' };
const PROXIMO_ESTADO = { pendente: 'concluido', concluido: 'migrado', migrado: 'nota', nota: 'pendente' };

export async function carregarBuJo() {
    const { data, error } = await executarLeitura(
        supabaseClient
            .from('bujo_items')
            .select('*')
            .order('estado', { ascending: false })
    );

    if (error) return;
    bujoList.innerHTML = '';
    [...data].sort(compararItens).forEach(item => renderizarItemBuJo(item.id, item.texto, item.estado));
}

// Mantém os grupos por estado (mesma ordem da consulta) e, dentro deles, os mais recentes no topo,
// que é onde um item novo aparece. Sem desempate o banco devolve os empates em ordem variável.
function compararItens(a, b) {
    return String(b.estado).localeCompare(String(a.estado))
        || (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0)
        || String(b.id).localeCompare(String(a.id), undefined, { numeric: true });
}

// Retorna true se salvou. Em caso de falha o aviso já foi mostrado por executar().
async function adicionarItemBuJo(texto) {
    const { data, error } = await executar(
        supabaseClient
            .from('bujo_items')
            .insert([{ texto, estado: 'pendente' }])
            .select(),
        'Não foi possível salvar a anotação.'
    );

    const item = data?.[0];
    if (error || !item) return false;

    renderizarItemBuJo(item.id, item.texto, item.estado, true);
    return true;
}

function renderizarItemBuJo(id, texto, estado, noTopo = false) {
    const li = document.createElement('li');
    li.className = `bujo-item ${estado}`;

    li.innerHTML = `
    <span class="bujo-bullet" data-estado="${escaparHtml(estado)}">${CARACTERES[estado] ?? '•'}</span>
    <span class="bujo-texto">${escaparHtml(texto)}</span>
    <span class="bujo-deletar" title="Excluir tarefa">✖</span>
  `;

    // --- Evento: Mudar Estado (Update otimista: reverte se o servidor recusar) ---
    const bullet = li.querySelector('.bujo-bullet');
    const aplicarEstado = (novoEstado) => {
        bullet.dataset.estado = novoEstado;
        bullet.innerText = CARACTERES[novoEstado] ?? '•';
        li.className = `bujo-item ${novoEstado}`;
    };

    bullet.addEventListener('click', async () => {
        const estadoAnterior = bullet.dataset.estado;
        const novoEstado = PROXIMO_ESTADO[estadoAnterior] ?? 'pendente';

        aplicarEstado(novoEstado);
        li.classList.add('salvando');

        const { error } = await executar(
            supabaseClient.from('bujo_items').update({ estado: novoEstado }).eq('id', id),
            'Não foi possível atualizar a anotação.'
        );

        li.classList.remove('salvando');
        if (error) aplicarEstado(estadoAnterior);
    });

    // --- Evento: Deletar (espera o servidor antes de remover da tela) ---
    const btnDeletar = li.querySelector('.bujo-deletar');
    btnDeletar.addEventListener('click', async () => {
        li.classList.add('salvando');

        const { error } = await executar(
            supabaseClient.from('bujo_items').delete().eq('id', id),
            'Não foi possível excluir a anotação.'
        );

        if (error) {
            li.classList.remove('salvando');
            return;
        }
        li.remove();
    });

    if (noTopo) {
        bujoList.prepend(li);
    } else {
        bujoList.appendChild(li);
    }
}

export function iniciarEventosBuJo() {
    const spotlightInput = document.getElementById('spotlight-input');
    const spotlight = document.getElementById('spotlight-modal');
    const btnMobile = document.getElementById('btn-mobile-spotlight');

    // Evento do botão flutuante no celular
    if (btnMobile) {
        btnMobile.addEventListener('click', () => {
            spotlight.showModal();
            spotlightInput.focus();
        });
    }


    // 1. O atalho Ctrl+K para abrir o modal
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (!spotlight.open) spotlight.showModal();
            spotlightInput.focus(); // Foca no campo de texto automaticamente
        }
    });

    // 2. Fechar ao clicar fora do modal (no espaço escuro)
    spotlight.addEventListener('click', (e) => {
        const dialogDimensions = spotlight.getBoundingClientRect();
        if (
            e.clientX < dialogDimensions.left ||
            e.clientX > dialogDimensions.right ||
            e.clientY < dialogDimensions.top ||
            e.clientY > dialogDimensions.bottom
        ) {
            spotlight.close();
        }
    });

    // 3. Adicionar a tarefa ao pressionar Enter (Ajustado para Celular)
    spotlightInput.addEventListener('keyup', async (e) => {
        if ((e.key === 'Enter' || e.keyCode === 13) && spotlightInput.value.trim() !== '') {
            const texto = spotlightInput.value.trim();

            spotlightInput.value = '';
            spotlight.close();
            spotlightInput.blur();

            const salvou = await adicionarItemBuJo(texto);
            if (salvou) return;

            // Falhou: devolve o texto para a caixa, para a captura rápida não se perder
            if (spotlightInput.value === '') {
                spotlightInput.value = texto;
                if (!spotlight.open) spotlight.showModal();
                spotlightInput.focus();
            } else {
                notificar(`Anotação não salva: "${texto}"`);
            }
        }
    });
}

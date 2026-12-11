// v1.6.12.2: atualização ao vivo (Supabase Realtime)
// Quando algo muda no banco (Telegram, outro aparelho, Drive), a tela recarrega os dados sozinha.
// Não atrapalha: espera fechar janelas abertas e terminar de digitar; ignora o eco das gravações deste aparelho.
import { sb, ultimaEscrita } from '../db.js';

export const TABELAS_AO_VIVO = ['lancamentos', 'contas', 'cartoes', 'categorias', 'investimentos', 'investimentos_historico', 'lotes_importacao', 'caixa_entrada', 'metas', 'dividas'];
const ECO_MS = 5000;      // mudança até 5 s depois de uma gravação deste aparelho = eco
const ESPERA_MS = 1500;   // junta várias mudanças seguidas numa recarga só

let canal = null, timer = null, aoMudar = null;
export let estado = 'desligado';   // 'conectando' | 'ao vivo' | 'desligado'

const ocupado = () => !!document.querySelector('.modal-fundo') ||
  (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && document.activeElement.closest('#tela'));

function agendar() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (document.hidden || ocupado()) { agendar(); return; }   // tenta de novo quando estiver livre
    timer = null;
    try { await aoMudar?.(); } catch (e) { console.warn('ao vivo', e.message); }
  }, ESPERA_MS);
}

export function ligarAoVivo(userId, cb) {
  desligarAoVivo();
  if (!sb?.channel) return;
  aoMudar = cb;
  estado = 'conectando';
  canal = sb.channel('ao-vivo-' + userId);
  for (const t of TABELAS_AO_VIVO) {
    canal.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `user_id=eq.${userId}` }, () => {
      if (Date.now() - ultimaEscrita < ECO_MS) return;
      agendar();
    });
  }
  canal.subscribe((st) => { estado = st === 'SUBSCRIBED' ? 'ao vivo' : (st === 'CLOSED' || st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') ? 'desligado' : 'conectando'; });
  // voltou para a aba depois de um tempo fora: se perdeu a conexão, recarrega uma vez
  document.addEventListener('visibilitychange', aoVoltar);
}

function aoVoltar() { if (!document.hidden && timer) agendar(); }

export function desligarAoVivo() {
  clearTimeout(timer); timer = null;
  document.removeEventListener('visibilitychange', aoVoltar);
  if (canal) { try { sb.removeChannel(canal); } catch { /* */ } }
  canal = null; aoMudar = null; estado = 'desligado';
}

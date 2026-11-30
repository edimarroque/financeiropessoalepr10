// Índices oficiais do Banco Central (SGS, grátis, sem IA): CDI, Selic e IPCA.
// POST /api/indices  Authorization: Bearer <login>   { desde: 'AAAA-MM-DD', series: ['CDI','SELIC','IPCA'] }
//   → { CDI: [{ data:'AAAA-MM-DD', valor }], SELIC: [...], IPCA: [{ data:'AAAA-MM-01', valor }] }
// CDI/Selic em % ao dia (só dias úteis); IPCA em % no mês. O app grava em public.indices_bcb.
import { usuarioDoPedido, responderErro, corpo, ErroHttp } from './_comum.js';

export const CODIGOS = { CDI: 12, SELIC: 11, IPCA: 433 };
const br = (iso) => iso.split('-').reverse().join('/');
const iso = (dmy) => dmy.split('/').reverse().join('-');

export function converterSGS(serie, lista) {
  return (Array.isArray(lista) ? lista : [])
    .map((x) => ({ data: iso(String(x.data || '')), valor: Number(String(x.valor).replace(',', '.')) }))
    .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.data) && Number.isFinite(x.valor))
    .map((x) => (serie === 'IPCA' ? { ...x, data: x.data.slice(0, 8) + '01' } : x));
}

export async function buscarSerie(serie, desde, ate, f = fetch) {
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${CODIGOS[serie]}/dados?formato=json&dataInicial=${br(desde)}&dataFinal=${br(ate)}`;
  const r = await f(url, { headers: { Accept: 'application/json' } });
  if (r.status === 404) return []; // sem dados no período (ex.: IPCA do mês ainda não saiu)
  if (!r.ok) throw new ErroHttp(502, `Banco Central respondeu ${r.status} para ${serie}.`);
  return converterSGS(serie, await r.json());
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });
  try {
    await usuarioDoPedido(req);
    const { desde, series } = corpo(req);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(desde || ''))) throw new ErroHttp(400, 'Data inicial inválida.');
    const hj = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    // a API do SGS aceita no máximo 10 anos por consulta nas séries diárias
    const min = `${Number(hj.slice(0, 4)) - 9}${hj.slice(4)}`;
    const ini = desde < min ? min : desde;
    const pedidas = (Array.isArray(series) ? series : Object.keys(CODIGOS)).filter((s) => CODIGOS[s]);
    const out = {};
    await Promise.all(pedidas.map(async (s) => { out[s] = await buscarSerie(s, s === 'IPCA' ? ini.slice(0, 8) + '01' : ini, hj); }));
    return res.status(200).json(out);
  } catch (e) { return responderErro(res, e); }
}

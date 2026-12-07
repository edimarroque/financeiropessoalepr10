// Leitor de planilhas Excel (.xlsx) sem biblioteca externa (v1.7.6).
// Um .xlsx é um ZIP com XMLs. Lemos o índice do ZIP, descompactamos com o
// DecompressionStream do navegador (também existe no Node 18+) e montamos
// cada aba como uma lista de linhas: [[célula, célula, ...], ...].
// Datas viram 'AAAA-MM-DD'; números viram Number; o resto, texto.

const u16 = (b, i) => b[i] | (b[i + 1] << 8);
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

async function inflar(dados) {
  const ds = new DecompressionStream('deflate-raw');
  const buf = await new Response(new Blob([dados]).stream().pipeThrough(ds)).arrayBuffer();
  return new Uint8Array(buf);
}

/** Lê o ZIP e devolve { 'xl/workbook.xml': Uint8Array, ... } */
export async function lerZip(buffer) {
  const b = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let fim = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw new Error('Arquivo não é um Excel (.xlsx) válido.');
  const total = u16(b, fim + 10);
  let p = u32(b, fim + 16);
  const arquivos = {};
  const dec = new TextDecoder();
  for (let n = 0; n < total; n++) {
    if (u32(b, p) !== 0x02014b50) break;
    const metodo = u16(b, p + 10), tamComp = u32(b, p + 20);
    const lNome = u16(b, p + 28), lExtra = u16(b, p + 30), lCom = u16(b, p + 32);
    const local = u32(b, p + 42);
    const nome = dec.decode(b.subarray(p + 46, p + 46 + lNome));
    p += 46 + lNome + lExtra + lCom;
    const ini = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    const bruto = b.subarray(ini, ini + tamComp);
    if (metodo === 0) arquivos[nome] = bruto;
    else if (metodo === 8) arquivos[nome] = bruto; // descompacta só quando precisar
    else continue;
    arquivos[nome]._metodo = metodo;
  }
  return {
    nomes: Object.keys(arquivos),
    async texto(nome) {
      const a = arquivos[nome];
      if (!a) return null;
      const d = a._metodo === 8 ? await inflar(a) : a;
      return dec.decode(d);
    },
  };
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const desescapar = (s) => s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m));
const attr = (tag, nome) => { const m = tag.match(new RegExp(`\\b${nome}="([^"]*)"`)); return m ? desescapar(m[1]) : null; };
const textoDe = (xml) => { let t = ''; xml.replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, (_, x) => { t += x; }); return desescapar(t); };

function colNum(ref) {
  const m = ref.match(/^([A-Z]+)/); let n = 0;
  for (const c of m[1]) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

/** Número de série do Excel → 'AAAA-MM-DD' */
export function serialParaData(n) {
  const d = new Date(Math.round((n - 25569) * 86400000));
  return d.toISOString().slice(0, 10);
}

function estilosDeData(xml) {
  if (!xml) return new Set();
  const custom = {};
  xml.replace(/<numFmt\b[^>]*>/g, (t) => { custom[attr(t, 'numFmtId')] = attr(t, 'formatCode') || ''; });
  const ehData = (id) => {
    const n = +id;
    if ((n >= 14 && n <= 22) || (n >= 45 && n <= 47)) return true;
    const f = (custom[id] || '').replace(/"[^"]*"|\[[^\]]*\]/g, '');
    return /[dy]/i.test(f) && !/[#0]/.test(f.replace(/[dmyhs]/gi, ''));
  };
  const datas = new Set();
  const xfs = (xml.match(/<cellXfs[\s\S]*?<\/cellXfs>/) || [''])[0];
  let i = 0;
  xfs.replace(/<xf\b[^>]*>/g, (t) => { if (ehData(attr(t, 'numFmtId') || '0')) datas.add(i); i++; });
  return datas;
}

/** Lê o .xlsx e devolve [{ nome: 'Aba', linhas: [[...], ...] }] */
export async function lerXlsx(buffer) {
  const z = await lerZip(buffer);
  const wb = await z.texto('xl/workbook.xml');
  if (!wb) throw new Error('Arquivo não é um Excel (.xlsx) válido.');
  const rels = (await z.texto('xl/_rels/workbook.xml.rels')) || '';
  const alvo = {};
  rels.replace(/<Relationship\b[^>]*>/g, (t) => { alvo[attr(t, 'Id')] = attr(t, 'Target'); });
  const ss = [];
  const ssx = await z.texto('xl/sharedStrings.xml');
  if (ssx) ssx.replace(/<si>([\s\S]*?)<\/si>/g, (_, x) => { ss.push(textoDe(x)); });
  const datas = estilosDeData(await z.texto('xl/styles.xml'));

  const abas = [];
  for (const t of wb.match(/<sheet\b[^>]*>/g) || []) {
    const nome = attr(t, 'name'), rid = attr(t, 'r:id');
    let caminho = alvo[rid] || '';
    caminho = caminho.startsWith('/') ? caminho.slice(1) : 'xl/' + caminho.replace(/^\.\//, '');
    const xml = await z.texto(caminho);
    if (!xml) continue;
    const linhas = [];
    xml.replace(/<row\b([^>]*)>([\s\S]*?)<\/row>/g, (_, ra, corpo) => {
      const r = +(attr(ra, 'r') || linhas.length + 1) - 1;
      const linha = [];
      corpo.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (__, ca, dentro = '') => {
        const ref = attr(ca, 'r'); const tipo = attr(ca, 't'); const s = +(attr(ca, 's') || 0);
        const v = (dentro.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        let val = null;
        if (tipo === 's') val = ss[+v] ?? '';
        else if (tipo === 'inlineStr') val = textoDe(dentro);
        else if (tipo === 'str') val = v != null ? desescapar(v) : '';
        else if (tipo === 'b') val = v === '1';
        else if (v != null) { const n = +v; val = datas.has(s) ? serialParaData(n) : n; }
        if (val === null || val === '') return;
        linha[ref ? colNum(ref) : linha.length] = val;
      });
      linhas[r] = linha;
    });
    for (let i = 0; i < linhas.length; i++) if (!linhas[i]) linhas[i] = [];
    abas.push({ nome, linhas });
  }
  return abas;
}

/* ทำนายทุกนัดพรีเมียร์ลีกที่กำลังจะถึง ด้วยโค้ดชุดเดียวกับแอป (bazi-football.jsx)
   ใช้:  node tools/predict.js [--from 2026-12-16] [--days 7]      วันที่เป็นวันสนาม
   คอลัมน์: ตัวหลัก (เจ้าบ้าน+ฟอร์ม+อันดับ) · ทิศเดินทาง · ตลาด (ถ้ามีราคา) · รวมดวง
   --check ออก JSON ของทุกนัดที่มีผลแล้ว ใช้เทียบกับการคำนวณภายนอก */
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), NM = path.join(ROOT, 'build', 'node_modules');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'duang-'));
const src = path.join(tmp, 'a.jsx'), out = path.join(tmp, 'a.cjs');
fs.writeFileSync(src, fs.readFileSync(path.join(ROOT, 'bazi-football.jsx'), 'utf8')
  + '\nexport const __E={PRESETS,VENUES,FIXTURES,SEED_RESULTS,ODDS_BY,slugify,kitsFor,presetPlayers,applySeedLineups,analyseMatch,buildVerdict,marketProbs,matchKeyDate,teamCode,leagueBook,leagueBase,travelEffectOf,baseRecord};');
require(path.join(NM, 'esbuild')).buildSync({ entryPoints:[src], outfile:out, bundle:true, format:'cjs', platform:'node', nodePaths:[NM], logLevel:'error' });
const { __E:E } = require(out);
const book = E.leagueBook(E.SEED_RESULTS);
if (process.argv.includes('--check')) {
  console.log(JSON.stringify({ record:E.baseRecord(book), games:book.games.map(g => {
    const b = E.leagueBase(book, g.home, g.away, g.date, E.travelEffectOf(g.home, g.away, g.date));
    return { d:g.date, h:g.home, a:g.away, ready:b.ready, form:b.h.form - b.a.form, rank:b.a.rank - b.h.rank, score:b.score, travel:b.travel }; }) }));
  process.exit(0);
}
const c = {}, list = Object.keys(E.PRESETS).map(n => { const slug = E.slugify(n); c[slug] = E.presetPlayers(n);
  return { slug, name:n, kit:E.PRESETS[n].kit, venue:E.VENUES[n] || null, kits:E.kitsFor(n) }; });
const teams = E.applySeedLineups(list, c).list, T = (n) => teams.find(t => t.name === n);
const from = arg('from', new Date().toISOString().slice(0, 10));
const to = new Date(Date.parse(from) + (+arg('days', 7)) * 864e5).toISOString().slice(0, 10);
const done = new Set(book.games.map(g => g.home + '|' + g.away));
for (const f of E.FIXTURES) {
  const d = E.matchKeyDate(f, E.VENUES);
  if (d < from || d >= to || done.has(f.home + '|' + f.away)) continue;
  const r = E.analyseMatch(T(f.home), T(f.away), f, c), b = E.leagueBase(book, f.home, f.away, d, r.B.travel ? r.B.travel.effect : 0);
  const V = E.buildVerdict(r.A, r.B, r.day, r.gap, r.travel), mp = E.marketProbs(E.ODDS_BY.get(d + '|' + f.home));
  const nm = (s) => E.teamCode(s > 0 ? f.home : f.away);
  const xi = [T(f.home), T(f.away)].every(t => t.lineup && t.lineup.confirmed && t.lineup.forDate === d);
  console.log(`${f.date} ${f.time} | ${f.home} – ${f.away} | `
    + (b.ready ? `ตัวหลัก ${nm(b.pick)} ${b.level} (${b.score.toFixed(2)}) ฟอร์ม ${b.h.form}-${b.a.form} อันดับ ${b.h.rank}-${b.a.rank}` : 'ตัวหลัก ยังไม่ครบ 5 นัด')
    + ` | ทิศ ${b.travel ? nm(b.travel) + (b.warn ? ' ขัด' : ' ตรง') : '—'}`
    + ` | ตลาด ${mp ? [mp.pH, mp.pD, mp.pA].map(x => Math.round(x * 100)).join('/') : 'ไม่มีราคา'}`
    + ` | รวมดวง ${V.tie ? 'เสมอ' : nm(V.winner === r.A ? 1 : -1)} (${r.gap.toFixed(2)})${xi ? '' : ' *ตัวจริงยังไม่ประกาศ'}`);
}
fs.rmSync(tmp, { recursive:true, force:true });

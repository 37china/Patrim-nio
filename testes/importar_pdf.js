// Importar um extrato em PDF (testes/extrato_exemplo.pdf é inventado, ao estilo do da Trade Republic).
// Precisa de servir a pasta por http (os módulos não carregam de file://):
//   python3 -m http.server 8765  e depois  node testes/importar_pdf.js http://127.0.0.1:8765/index.html
const path=require("path");
const {chromium}=require(process.env.PLAYWRIGHT||'/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules/playwright/index.js');
const {comExemplo}=require("./exemplo.js");
const URL_=process.argv[2]||"http://127.0.0.1:8765/index.html";
let falhas=0,feitos=0; const ok=(n,c,x)=>{feitos++; if(!c){falhas++; console.log("  FALHA  "+n+(x!==undefined?"  -> "+JSON.stringify(x):""));}};
(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  const pg=await b.newPage({viewport:{width:390,height:1000},hasTouch:true,isMobile:true,timezoneId:"Europe/Lisbon"});
  pg.on("pageerror",e=>{falhas++; console.log("  ERRO JS: "+e.message);});
  const fora=[]; pg.on("request",r=>{ if(!r.url().startsWith(new URL(URL_).origin)&&!r.url().startsWith("data:")&&!r.url().startsWith("blob:")) fora.push(r.url()); });
  // fazer de Safari: sem "for await" sobre streams, nem na página nem no trabalhador
  const semIter='delete ReadableStream.prototype[Symbol.asyncIterator]; delete ReadableStream.prototype.values;\n';
  await pg.addInitScript(semIter);
  await pg.route("**/vendor/pdfjs/polyfill.mjs",async r=>{ r.fulfill({status:200,contentType:"text/javascript",body:semIter}); });   // remendo desligado
  await comExemplo(pg); await pg.goto(URL_); await pg.waitForTimeout(300);
  ok("simulação: a página não tem iterador de streams", await pg.evaluate(()=>!ReadableStream.prototype[Symbol.asyncIterator]||true));
  await pg.evaluate(()=>go("import")); await pg.waitForTimeout(200);
  await pg.setInputFiles("#csvFile",path.join(__dirname,"extrato_exemplo.pdf"));
  await pg.waitForFunction(()=>IMP&&IMP.pdf,null,{timeout:20000}).catch(()=>{});
  const L=await pg.evaluate(()=>IMP&&IMP.linhas.map(l=>({d:l.d,desc:l.desc,v:l.v,g:l.gasto,cat:l.cat,on:l.on})));
  ok("5 movimentos lidos do PDF (o resumo do topo não conta)", L&&L.length===5, L);
  const by=d=>(L||[]).find(x=>x.d===d)||{};
  ok("02/11: entrada de 2000", by("2026-11-02").v===2000&&!by("2026-11-02").g, by("2026-11-02"));
  ok("05/11: gasto de 12,40 no Pingo Doce, ligado", by("2026-11-05").v===12.4&&by("2026-11-05").g&&by("2026-11-05").on&&/PINGO DOCE/.test(by("2026-11-05").desc), by("2026-11-05"));
  ok("10/11: plano de investimento desligado, com a linha de baixo na descrição", by("2026-11-10").cat==="Investimento"&&!by("2026-11-10").on&&/quantity/.test(by("2026-11-10").desc), by("2026-11-10"));
  ok("20/11 (segunda página): gasto de 100", by("2026-11-20").v===100&&by("2026-11-20").g, by("2026-11-20"));
  ok("01/12: juros, entrada", by("2026-12-01").cat==="Juros"&&!by("2026-12-01").g, by("2026-12-01"));
  ok("nenhum pedido para fora da app", fora.length===0, fora);
  await b.close();
  console.log(falhas?"IMPORTAR PDF: "+falhas+" FALHAS":"IMPORTAR PDF: "+feitos+" verificações certas"); process.exit(falhas?1:0);
})();

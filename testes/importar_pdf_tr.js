// Extrato da TR no formato real (cabeçalho e datas partidos em linhas). Ficheiro inventado.
// python3 -m http.server 8765  e depois  node testes/importar_pdf_tr.js
const path=require("path");
const {chromium}=require(process.env.PLAYWRIGHT||'/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules/playwright/index.js');
const {comExemplo}=require("./exemplo.js");
const URL_=process.argv[2]||"http://127.0.0.1:8765/index.html";
let falhas=0,feitos=0; const ok=(n,c,x)=>{feitos++; if(!c){falhas++; console.log("  FALHA  "+n+(x!==undefined?"  -> "+JSON.stringify(x):""));}};
(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  const pg=await b.newPage({viewport:{width:390,height:1000},hasTouch:true,isMobile:true,timezoneId:"Europe/Lisbon"});
  pg.on("pageerror",e=>{falhas++; console.log("  ERRO JS: "+e.message);});
  const semIter='delete ReadableStream.prototype[Symbol.asyncIterator]; delete ReadableStream.prototype.values;\n';
  await pg.addInitScript(semIter);
  await comExemplo(pg); await pg.goto(URL_); await pg.waitForTimeout(300);
  await pg.evaluate(()=>go("import"));
  await pg.setInputFiles("#csvFile",path.join(__dirname,"extrato_tr_formato_real.pdf"));
  await pg.waitForFunction(()=>(IMP&&IMP.pdf)||document.getElementById("pdfOk"),null,{timeout:20000}).catch(()=>{});
  const L=await pg.evaluate(()=>IMP&&IMP.pdf?IMP.linhas.map(l=>({d:l.d,desc:l.desc,v:l.v,g:l.gasto,cat:l.cat,on:l.on})):(document.getElementById("sheetIn")||{}).innerText);
  if(typeof L==="string") console.log(L);
  const by=(d,v)=>(Array.isArray(L)?L:[]).find(x=>x.d===d&&(v===undefined||x.v===v))||{};
  ok("6 movimentos (sem o resumo, sem o 0,00, sem as notas no fim)", Array.isArray(L)&&L.length===6, L);
  ok("01/11 juros 1,31: entrada", by("2026-11-01",1.31).cat==="Juros"&&!by("2026-11-01",1.31).g, by("2026-11-01",1.31));
  ok("01/11 transferência recebida 80: descrição de cima e de baixo", /Incoming transfer/.test(by("2026-11-01",80).desc)&&/PT50/.test(by("2026-11-01",80).desc)&&!by("2026-11-01",80).on, by("2026-11-01",80));
  ok("05/11 cartão 12,40: gasto ligado", by("2026-11-05").v===12.4&&by("2026-11-05").g&&by("2026-11-05").on&&/PINGO/.test(by("2026-11-05").desc), by("2026-11-05"));
  ok("10/11 plano 50: investimento desligado", by("2026-11-10").v===50&&by("2026-11-10").cat==="Investimento"&&!by("2026-11-10").on, by("2026-11-10"));
  ok("20/11 (2.ª página) transferência enviada 1 043,50: saída, desligada", by("2026-11-20").v===1043.5&&by("2026-11-20").g&&!by("2026-11-20").on, by("2026-11-20"));
  ok("30/11 entrada de 1 000", by("2026-11-30").v===1000&&!by("2026-11-30").g, by("2026-11-30"));
  await b.close();
  console.log(falhas?"PDF TR: "+falhas+" FALHAS":"PDF TR: "+feitos+" verificações certas"); process.exit(falhas?1:0);
})();

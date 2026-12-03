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
  await pg.evaluate(()=>{ IMP=null; go("import"); });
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
  // acertar a conta: a TR tinha 1000 € desde 01/10, sem juros; o extrato acaba com 675,41 € a 30/11.
  // Há um plano de 50 €/mês no VWCE a sair da TR, com a compra de 10/11 por preencher.
  await pg.evaluate(()=>{ const c=conta("tr"); c.subs=[{id:"a",valor:1000,data:"2026-10-01"}]; c.taxas=[{data:"2026-10-01",v:0}];
    conta("trinv").posicoes=[{id:"v",n:"VWCE",cat:"etf",un:0,pr:120,prData:"2026-10-01",custo:0,plano:{modo:"eur",qtd:50,per:"mes",inicio:"2026-11-10",fim:"2026-11-30",origem:"tr",comissao:0,precoAuto:true}}];
    save(); IMP=null; go("import"); });
  await pg.setInputFiles("#csvFile",path.join(__dirname,"extrato_tr_formato_real.pdf"));
  await pg.waitForFunction(()=>IMP&&IMP.pdf,null,{timeout:20000});
  ok("reconhece o banco do extrato", /Trade Republic/.test(await pg.$eval("#impCard",e=>e.textContent)));
  ok("encontra a compra do plano no extrato", /preenche 1 compra/.test(await pg.$eval("#impCard",e=>e.textContent)), await pg.$eval("#impCard",e=>e.textContent));
  ok("sugere a conta da Trade Republic", await pg.$eval("#impConta",e=>e.value)==="tr");
  const txt=await pg.$eval("#impAcerto",e=>e.textContent);
  ok("mostra o saldo do extrato, o da app (1000 − 50 do plano) e a diferença", /675,41/.test(txt)&&/950,00/.test(txt)&&/274,59/.test(txt), txt);
  ok("o botão diz que acerta a conta", /acertar a conta/.test(await pg.$eval("#impDo",e=>e.textContent)));
  await pg.tap("#impDo"); await pg.waitForTimeout(300);
  const tr=await pg.evaluate(()=>({v:estado(conta("tr"),new Date("2026-12-02T12:00:00")).valor,subs:conta("tr").subs.length,gastos:S.movs.length}));
  ok("a TR passa a valer 675,41 e guarda o histórico (2 movimentos)", Math.abs(tr.v-675.41)<0.001&&tr.subs===2, tr);
  const pl=await pg.evaluate(()=>{ const x=conta("trinv").posicoes[0]; const q=posEf(x,"2026-12-02"); return {comp:x.compras,un:q.un,pend:q.pend.length,pr:q.pr}; });
  ok("compra do plano preenchida: 0,4 unidades por 50 € (preço 125)", pl.comp&&pl.comp["2026-11-10"]&&pl.comp["2026-11-10"].un===0.4&&pl.pend===0&&pl.pr===125, pl);
  ok("o gasto ligado também entrou", tr.gastos>=1, tr);
  // conta à ordem, e extrato mais antigo do que o saldo registado
  await pg.evaluate(()=>{ IMP=null; go("import"); });
  await pg.setInputFiles("#csvFile",path.join(__dirname,"extrato_tr_formato_real.pdf"));
  await pg.waitForFunction(()=>IMP&&IMP.pdf,null,{timeout:20000});
  await pg.evaluate(()=>{ conta("cgd").saldo=10; conta("cgd").data="2026-11-01"; save(); });
  await pg.selectOption("#impConta","cgd"); await pg.waitForTimeout(100);
  await pg.tap("#impDo"); await pg.waitForTimeout(300);
  ok("conta à ordem: saldo e data do extrato", await pg.evaluate(()=>conta("cgd").saldo===675.41&&conta("cgd").data==="2026-11-30"));
  await pg.evaluate(()=>{ IMP=null; go("import"); });
  await pg.setInputFiles("#csvFile",path.join(__dirname,"extrato_tr_formato_real.pdf"));
  await pg.waitForFunction(()=>IMP&&IMP.pdf,null,{timeout:20000});
  await pg.evaluate(()=>{ conta("cgd").saldo=50; conta("cgd").data="2026-12-02"; save(); });
  await pg.selectOption("#impConta","cgd"); await pg.waitForTimeout(100);
  ok("saldo registado mais recente: não mexe", /mais recente/.test(await pg.$eval("#impAcerto",e=>e.textContent)));
  await b.close();
  console.log(falhas?"PDF TR: "+falhas+" FALHAS":"PDF TR: "+feitos+" verificações certas"); process.exit(falhas?1:0);
})();

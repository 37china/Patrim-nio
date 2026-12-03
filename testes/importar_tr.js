// Importar: aceita qualquer ficheiro, explica os PDF, e lê a exportação de transações da Trade Republic.
// O ficheiro abaixo é inventado, com as colunas que a TR publica; os valores não são de ninguém.
const path=require("path");
const {chromium}=require(process.env.PLAYWRIGHT||'/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules/playwright/index.js');
const {comExemplo}=require("./exemplo.js");
const FICHEIRO=process.argv[2]||path.join(__dirname,"..","index.html");
let falhas=0,feitos=0; const ok=(n,c,x)=>{feitos++; if(!c){falhas++; console.log("  FALHA  "+n+(x!==undefined?"  -> "+JSON.stringify(x):""));}};
const CSV=[
 "datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,original_amount,original_currency,fx_rate,description,transaction_id,counterparty_name,counterparty_iban,payment_reference,mcc_code",
 "2026-11-28T12:01:00Z,2026-11-28,DEFAULT,CASH,CARD_PAYMENT,,,,,,-12.40,,,EUR,,,,Pingo Doce Lisboa,t1,PINGO DOCE,,,5411",
 "2026-11-27T09:00:00Z,2026-11-27,DEFAULT,TRADING,BUY,ETF,Vanguard FTSE All-World,IE00BK5BQT80,0.4,125.00,-50.00,0,,EUR,,,,Savings plan,t2,,,,",
 "2026-12-01T00:00:00Z,2026-12-01,DEFAULT,CASH,INTEREST_PAYMENT,,,,,,2.16,,0.84,EUR,,,,Interest,t3,,,,",
 "2026-11-25T18:30:00Z,2026-11-25,DEFAULT,CASH,TRANSFER_INCOMING,,,,,,200.00,,,EUR,,,,Transferência,t4,Francisca Exemplo,PT50000000000000000000,,"
].join("\n");
(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  const pg=await b.newPage({viewport:{width:390,height:1000},hasTouch:true,isMobile:true,timezoneId:"Europe/Lisbon"});
  pg.on("pageerror",e=>{falhas++; console.log("  ERRO JS: "+e.message);});
  await comExemplo(pg); await pg.goto("file://"+path.resolve(FICHEIRO)); await pg.waitForTimeout(300);
  await pg.evaluate(()=>go("import")); await pg.waitForTimeout(250);
  ok("o seletor aceita qualquer ficheiro", await pg.$eval("#csvFile",e=>!e.hasAttribute("accept")));
  await pg.setInputFiles("#csvFile",{name:"extrato.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4")});
  await pg.waitForTimeout(250);
  ok("um PDF explica onde está o CSV", /Exportação de transações/.test(await pg.$eval("#sheetIn",e=>e.textContent).catch(()=>"")));
  await pg.evaluate(()=>closeSheet());
  await pg.setInputFiles("#csvFile",{name:"transactions.csv",mimeType:"text/csv",buffer:Buffer.from(CSV)});
  await pg.waitForTimeout(400);
  const L=await pg.evaluate(()=>IMP&&IMP.linhas.map(l=>({d:l.d,desc:l.desc,v:l.v,g:l.gasto,cat:l.cat,on:l.on})));
  ok("4 movimentos lidos", L&&L.length===4, L);
  const by=d=>L.find(x=>x.d===d)||{};
  ok("pagamento com cartão: gasto de 12,40, ligado, com o nome do comerciante", by("2026-11-28").v===12.4&&by("2026-11-28").g&&by("2026-11-28").on&&/PINGO DOCE/.test(by("2026-11-28").desc), by("2026-11-28"));
  ok("compra de ETF: não é gasto, vem desligada", by("2026-11-27").cat==="Investimento"&&!by("2026-11-27").on, by("2026-11-27"));
  ok("juros: entrada, categoria Juros", by("2026-12-01").cat==="Juros"&&!by("2026-12-01").g, by("2026-12-01"));
  ok("transferência recebida: entrada", !by("2026-11-25").g&&by("2026-11-25").v===200, by("2026-11-25"));
  await b.close();
  console.log(falhas?"IMPORTAR TR: "+falhas+" FALHAS":"IMPORTAR TR: "+feitos+" verificações certas"); process.exit(falhas?1:0);
})();

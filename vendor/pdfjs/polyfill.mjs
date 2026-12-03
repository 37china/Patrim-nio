// O Safari do iPhone ainda não deixa percorrer um ReadableStream com "for await",
// e o pdf.js usa isso para devolver o texto das páginas. Isto acrescenta-o, só se faltar.
if(typeof ReadableStream!=="undefined"&&!ReadableStream.prototype[Symbol.asyncIterator]){
  const it=async function*(){
    const r=this.getReader();
    try{ for(;;){ const {done,value}=await r.read(); if(done) return; yield value; } }
    finally{ try{ r.releaseLock(); }catch(e){} }
  };
  Object.defineProperty(ReadableStream.prototype,Symbol.asyncIterator,{value:it,configurable:true,writable:true});
  if(!ReadableStream.prototype.values) Object.defineProperty(ReadableStream.prototype,"values",{value:it,configurable:true,writable:true});
}

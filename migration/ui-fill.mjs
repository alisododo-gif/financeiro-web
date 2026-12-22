// Preenche os marcadores /*@inserir:nome*/ das telas com código compartilhado.
export function fill(source,parts){
 for(const [name,text] of Object.entries(parts)){
  const pieces=source.split('/*@inserir:'+name+'*/');
  if(pieces.length!==2)throw Error('Marcador ausente ou repetido: '+name);
  source=pieces.join(text);
 }
 const rest=source.match(/\/\*@inserir:[^*]*\*\//);if(rest)throw Error('Marcador sem conteúdo: '+rest[0]);
 return source;
}

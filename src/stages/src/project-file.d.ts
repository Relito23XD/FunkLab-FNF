export {};
declare global { interface Window { FunkLabProject: { encode(editor:string,payload:unknown):string; decode(text:string,editor?:string):unknown; download(editor:string,payload:unknown,name?:string):void }; } }

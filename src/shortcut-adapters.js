/* Runs inside the existing native closures; model data and export pipelines stay native. */
(() => {
  window.FunkLabShortcutAdapters = {
    notes: String.raw`(() => {
      let clipboard=null;
      const ids=new WeakMap();let serial=0;
      const token=image=>{if(!ids.has(image))ids.set(image,++serial);return ids.get(image);};
      const fields=slot=>({frames:slot.frames.slice(),box:{...slot.box},mode:slot.mode,custom:slot.custom,overrides:new Set(slot.overrides),anim:slot.anim});
      const read=()=>state.ready?{name:$('#skinName').value,fit:state.fit,palette:state.palette.map(r=>r.slice()),pixelPalette:state.pixelPalette.map(r=>r.slice()),grids:EDIT_KINDS.map(k=>state.grids[k].map(row=>row.map(fields)))}:null;
      const write=s=>{
        $('#skinName').value=s.name;$('#skinName').dispatchEvent(new Event('input',{bubbles:true}));
        state.fit=s.fit;$('#fitMode').value=s.fit;state.palette=s.palette.map(r=>r.slice());state.pixelPalette=s.pixelPalette.map(r=>r.slice());
        EDIT_KINDS.forEach((k,i)=>state.grids[k].forEach((row,l)=>row.forEach((slot,p)=>Object.assign(slot,fields(s.grids[i][l][p]),{token:slot.token+1}))));
        buildMatrix();rebuild();
      };
      const journal=window.FunkLabShortcuts.journal({read,write,limit:25,key:s=>JSON.stringify({...s,grids:s.grids.map(g=>g.map(r=>r.map(slot=>({...slot,frames:slot.frames.map(token),overrides:[...slot.overrides]}))))})});
      const rebuildNative=rebuild;rebuild=function(){rebuildNative();journal.record();};
      $('#skinName').addEventListener('change',()=>journal.record());
      const openNative=window.FunkLabProjectBridge.open;
      window.FunkLabProjectBridge.open=async data=>{await openNative(data);journal.reset();};
      const current=()=>{const [l,p]=state.selected[state.editing];return state.grids[state.editing][l][p];};
      window.FunkLabShortcutAdapter={supports:['undo','redo','copy','cut','paste','save','open','export'],run(action){
        if(!state.ready)return;
        flush();journal.record();
        if(action==='undo'||action==='redo')return journal.move(action==='undo'?-1:1)?(action==='undo'?'Cambio deshecho':'Cambio rehecho'):'No hay más cambios';
        if(action==='copy'||action==='cut'){
          clipboard=fields(current());
          if(action==='cut'){reset(current());buildMatrix();rebuild();}
          return action==='copy'?'Pieza copiada':'Pieza cortada';
        }
        if(action==='paste'){
          if(!clipboard)return 'Copia primero una pieza de Notas';
          const slot=current(),data=fields(clipboard);
          // Names/noteData belong to the destination lane, never to the copied artwork.
          data.anim=slot.anim;
          if(slot.fixed){const count=data.frames.length;data.box={...slot.box};data.frames=slot.def.frames.map((_,i)=>data.frames[Math.min(i,count-1)]);data.overrides=new Set(data.frames.map((_,i)=>i).filter(i=>clipboard.overrides.has(Math.min(i,count-1))));}
          else if(slot.splash&&data.frames.length===1){data.frames=Array(4).fill(data.frames[0]);data.overrides=clipboard.overrides.has(0)?new Set([0,1,2,3]):new Set();}
          if(!slot.splash&&slot.pi===0)data.mode='normal';
          Object.assign(slot,data,{custom:true,token:slot.token+1});buildMatrix();rebuild();return 'Pieza pegada';
        }
      }};
    })();`,
    sprites: String.raw`(() => {
      let clipboard=[];
      const ids=new WeakMap();let serial=0;const token=o=>{if(!o||typeof o!=='object')return o;if(!ids.has(o))ids.set(o,++serial);return ids.get(o);};
      const keys=['charName','padWidth','padding','maxWidth','addChar','trim','scaleAll','iconMode','iconsPerRow','adobeSrc','adobeImport'];
      const read=()=>({values:Object.fromEntries(keys.map(k=>[k,state[k]])),frames:state.frames.map(f=>({...f})),selected:new Set(state.selected)});
      const signature=s=>JSON.stringify({values:{...s.values,adobeSrc:token(s.values.adobeSrc),adobeImport:token(s.values.adobeImport)},frames:s.frames.map(f=>Object.fromEntries(Object.entries({...f,img:token(f.img),src:undefined}).filter(([k])=>!k.startsWith('_'))))});
      const write=s=>{stopPlay();Object.assign(state,s.values);state.frames=s.frames.map(f=>({...f}));state.selected=new Set(s.selected);state.lastSel=[...state.selected][0]||null;
        for(const k of keys){const input=$('#'+k);if(input&&['INPUT','SELECT'].includes(input.tagName)){if(input.type==='checkbox')input.checked=!!state[k];else input.value=state[k];}}
        renderAll();generateSheet();
      };
      const journal=window.FunkLabShortcuts.journal({read,write,key:signature,limit:25});
      journal.record();
      const renderNative=renderGrid;renderGrid=function(){renderNative();journal.queue();};
      const generateNative=generateSheet;generateSheet=function(){const result=generateNative();journal.queue();return result;};
      document.addEventListener('input',()=>journal.queue());document.addEventListener('change',()=>journal.queue());
      const openNative=window.FunkLabProjectBridge.open;window.FunkLabProjectBridge.open=async data=>{await openNative(data);journal.reset();};
      window.FunkLabShortcutAdapter={supports:['undo','redo','copy','cut','paste','duplicate','all','save','open','export'],run(action){
        journal.record();
        if(action==='undo'||action==='redo')return journal.move(action==='undo'?-1:1)?(action==='undo'?'Cambio deshecho':'Cambio rehecho'):'No hay más cambios';
        if(action==='all'){handleAct('select-all');return;}
        if(action==='copy'||action==='cut'){
          const frames=state.frames.filter(f=>state.selected.has(f.id));if(!frames.length)return 'Selecciona fotogramas para copiar';clipboard=frames.map(f=>({...f}));
          if(action==='cut'){handleAct('delete-sel');journal.record();}return clipboard.length+' fotograma(s) '+(action==='copy'?'copiado(s)':'cortado(s)');
        }
        if(action==='paste'||action==='duplicate'){
          const source=action==='duplicate'?state.frames.filter(f=>state.selected.has(f.id)):clipboard;
          if(!source.length)return 'No hay fotogramas copiados o seleccionados';
          if(state.frames.length+source.length>5000)return 'Máximo 5000 fotogramas';
          const frames=source.map(f=>({...f,id:uid()}));state.frames.push(...frames);state.selected=new Set(frames.map(f=>f.id));state.lastSel=frames[0].id;renderAll();generateSheet();journal.record();return frames.length+' fotograma(s) pegado(s)';
        }
      }};
    })();`,
    character: String.raw`(() => {
      window.FunkLabShortcutAdapter={supports:['undo','redo','copy','cut','paste','duplicate','save','open','export'],async run(action){
        if(!active)return;
        if(action==='undo'){await $('undo').onclick();return;}
        if(action==='redo'){
          const h=redoHistory.pop();if(!h)return 'No hay cambios que rehacer';
          const ch=characters.find(c=>c.id===h.id);if(!ch)return;
          history.push({id:ch.id,data:clone(ch.data),name:ch.name,geometry:clone(ch.engineGeometry||null)});
          ch.data=clone(h.data);ch.name=h.name;if(h.geometry)ch.engineGeometry=clone(h.geometry);
          if(active!==ch)await selectCharacter(ch);mark();refreshAll();return 'Cambio rehecho';
        }
        if(action==='copy'||action==='cut'){$('copyOffsets').click();if(action==='cut')$('resetOffsets').click();return action==='copy'?'Offsets copiados':'Offsets cortados';}
        if(action==='paste'){$('pasteOffsets').click();return 'Offsets pegados';}
        if(action==='duplicate'){
          const a=animation();if(!a)return 'Selecciona una animación';snapshot();const copy=clone(a);let i=1;const base=a.anim+'_copia';copy.anim=base;
          while(active.data.animations.some(a=>a.anim===copy.anim))copy.anim=base+'_'+(++i);
          active.data.animations.splice(animIndex+1,0,copy);animIndex++;frameIndex=0;mark();refreshAll();return 'Animación duplicada';
        }
      }};
    })();`,
  };
})();

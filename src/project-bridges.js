/* Small adapters injected into the original isolated engine closures. Export formats stay untouched. */
(() => {
  window.FunkLabProjectBridges = {
    notes: `
    window.FunkLabProjectBridge={
      async save(){
        if(!state.ready)throw Error('Espera a que termine de cargar el editor.');flush();
        const grids={};for(const kind of EDIT_KINDS)grids[kind]=state.grids[kind].map(row=>row.map(slot=>({frames:slot.frames.map(f=>f.toDataURL()),box:slot.box,mode:slot.mode,custom:slot.custom,overrides:[...slot.overrides],anim:slot.anim})));
        return {version:1,grids,fit:state.fit,palette:state.palette,pixelPalette:state.pixelPalette,editing:state.editing,selected:state.selected,ui:window.FunkLabProject.captureUI(document)};
      },
      async open(data){
        if(data?.version!==1||!data.grids||!['contain','stretch','cover'].includes(data.fit)||!EDIT_KINDS.includes(data.editing))throw Error('Proyecto de notas no válido.');
        for(const p of [data.palette,data.pixelPalette])if(!Array.isArray(p)||p.length!==4||p.some(row=>!Array.isArray(row)||row.length!==3||row.some(c=>!/^#[0-9a-f]{6}$/i.test(c))))throw Error('Paleta no válida.');
        const patches=[];
        for(const kind of EDIT_KINDS){const grid=data.grids[kind];if(!Array.isArray(grid)||grid.length!==4)throw Error('Faltan piezas.');for(let l=0;l<4;l++){if(grid[l]?.length!==state.grids[kind][l].length)throw Error('Piezas no válidas.');for(let p=0;p<grid[l].length;p++){
          const s=grid[l][p];if(!s||!Array.isArray(s.frames)||!s.frames.length||s.frames.length>120||!['normal','rgb-auto','rgb-ready'].includes(s.mode)||!['w','h'].every(k=>Number.isFinite(s.box?.[k])&&s.box[k]>=1&&s.box[k]<=4096))throw Error('Sprite de notas no válido.');
          const frames=await Promise.all(s.frames.map(async src=>{if(typeof src!=='string'||!src.startsWith('data:image/png;base64,'))throw Error('Recurso no válido.');const img=await load(src);if(img.width*img.height>16777216)throw Error('Imagen demasiado grande.');const c=canvas(img.width,img.height);c.getContext('2d').drawImage(img,0,0);return c;}));
          patches.push({slot:state.grids[kind][l][p],data:{frames,box:{w:s.box.w,h:s.box.h},mode:s.mode,custom:!!s.custom,overrides:new Set((s.overrides||[]).filter(n=>Number.isInteger(n)&&n>=0&&n<frames.length))}});
        }}}
        restart();for(const p of patches)Object.assign(p.slot,p.data);state.fit=data.fit;state.palette=data.palette;state.pixelPalette=data.pixelPalette;state.editing=data.editing;
        for(const kind of EDIT_KINDS){const pair=data.selected?.[kind];if(Array.isArray(pair)&&pair.length===2&&Number.isInteger(pair[0])&&Number.isInteger(pair[1])&&state.grids[kind][pair[0]]?.[pair[1]])state.selected[kind]=pair.slice();}
        window.FunkLabProject.restoreUI(document,data.ui);buildMatrix();rebuild();
        const view=Object.entries(VIEW_KIND).find(([,kind])=>kind===state.editing)?.[0];document.querySelector('[data-view="'+view+'"]')?.click();
      }
    };`,
    sprites: `
    window.FunkLabProjectBridge={
      async save(){const keys=['charName','frames','selected','lastSel','animLinkSel','padWidth','padding','maxWidth','addChar','trim','scaleAll','iconMode','iconsPerRow','adobeSrc','adobeImport'];const data={};for(const k of keys)if(state[k]!==undefined)data[k]=state[k];return {version:1,state:await window.FunkLabProject.pack(data),ui:window.FunkLabProject.captureUI(document)};},
      async open(data){
        if(data?.version!==1||!data.state)throw Error('Proyecto de sprites no válido.');
        const next=await window.FunkLabProject.unpack(data.state);
        if(!Array.isArray(next.frames)||next.frames.length>5000||typeof next.charName!=='string'||next.charName.length>200)throw Error('Fotogramas no válidos.');
        for(const f of next.frames){if(typeof f.id!=='string'||typeof f.prefix!=='string'||!(f.img instanceof HTMLImageElement)||!['w','h','frameW','frameH'].every(k=>Number.isFinite(f[k])&&f[k]>0&&f[k]<=20000)||!['frameX','frameY','scale'].every(k=>Number.isFinite(f[k])&&Math.abs(f[k])<=20000))throw Error('Geometría de fotograma no válida.');}
        for(const k of ['padWidth','padding','maxWidth','scaleAll','iconsPerRow'])if(!Number.isFinite(next[k])||next[k]<0||next[k]>20000)throw Error('Ajustes no válidos.');
        if(next.adobeSrc?.sprites)for(const [key,img]of Object.entries(next.adobeSrc.sprites)){if(!(img instanceof HTMLImageElement))throw Error('Pieza Adobe no válida.');const c=document.createElement('canvas');c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);next.adobeSrc.sprites[key]=c;}
        stopPlay();for(const k of ['charName','frames','lastSel','animLinkSel','padWidth','padding','maxWidth','addChar','trim','scaleAll','iconMode','iconsPerRow','adobeSrc','adobeImport'])state[k]=next[k];state.selected=next.selected instanceof Set?next.selected:new Set();
        window.FunkLabProject.restoreUI(document,data.ui);renderAll();generateSheet();window.FunkLabProject.restoreUI(document,data.ui);renderAnimFrame();setStatus('Proyecto .funklab restaurado.');
      }
    };`,
  };
})();

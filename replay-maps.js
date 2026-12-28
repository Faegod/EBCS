(() => {
  'use strict';
  // Origem no canto superior esquerdo, largura em unidades do mundo.
  // Os recortes da Glacon nem sempre coincidem com o radar quadrado do CS2.
  const maps = {
    ancient: [-2953,2164,5120], anubis: [-2796,3328,5345],
    cache: [-2010,3270,5703], dust2: [-2476,3239,4505.6],
    inferno: [-2072,3593,5004], mirage: [-3230,1713,5120],
    nuke: [-3453,2887,7168]
  };

  async function load(map) {
    if (!Object.hasOwn(maps,map)) throw Error('Radar indisponível.');
    const [left,top,width] = maps[map];
    const img = new Image();
    img.src = 'assets/radar/'+map+(map==='mirage'?'.webp':'.jpg');
    await img.decode();
    const nuke = map==='nuke';
    const w = img.naturalWidth, h = img.naturalHeight/(nuke?2:1);
    const offset = (w-h)/2;
    const floor = z => nuke && z < -495 ? 1 : 0;
    function project(x,y,z,size) {
      const u = (x-left)/width, v = (top-y)/width;
      if (!nuke) return [u*size,(v+offset/w)*size];
      // Na foto com os dois radares, o B (subsolo) vem primeiro.
      const [kx,dx,ky,dy] = floor(z)
        ? [.4389,-2.036,.4423,-124.29] : [.4382,-1.018,.4376,-115.034];
      return [(1024*u*kx+dx)*size/w,(1024*v*ky+dy+offset)*size/w];
    }

    // Composição feita uma vez por piso, mantendo os JPGs originais.
    const tiles = [];
    function draw(ctx,size,level=0) {
      const i = nuke && level===1 ? 1 : 0;
      if (!tiles[i]) {
        const tile = document.createElement('canvas');
        tile.width=w;
        tile.height=h;
        const c=tile.getContext('2d');
        c.drawImage(img,0,nuke && !i?h:0,w,h,0,0,w,h);
        if (nuke || map==='dust2' || map==='inferno') {
          const pixels=c.getImageData(0,0,w,h), p=pixels.data;
          for (let j=0;j<p.length;j+=4) {
            const white=Math.min(p[j],p[j+1],p[j+2]);
            if (white>190) p[j+3]=Math.max(0,(245-white)*4.6);
          }
          c.putImageData(pixels,0,0);
        }
        tiles[i]=tile;
      }
      ctx.drawImage(tiles[i],0,offset*size/w,size,size*h/w);
    }
    return {draw,project,floor,scale:width/1024};
  }
  globalThis.EBCSReplayMaps={load};
})();

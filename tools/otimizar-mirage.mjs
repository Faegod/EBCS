// node tools/otimizar-mirage.mjs caminho/para/mirage.glb  (modelo do Ângulo, meshoptimizer 1.x)
import {MeshoptSimplifier as mesh} from 'meshoptimizer'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
const input=readFileSync(process.argv[2])
const len=input.readUInt32LE(12)
const meta=JSON.parse(input.subarray(20,20+len))
function read(id,Type,n) {
  const a=meta.accessors[id],v=meta.bufferViews[a.bufferView]
  return new Type(input.buffer,input.byteOffset+28+len+(v.byteOffset||0)+(a.byteOffset||0),a.count*n)
}
const pos=read(0,Float32Array,3),normal=read(1,Float32Array,3),color=read(2,Uint8Array,4),index=read(3,Uint32Array,1)
await mesh.ready
const attrs=new Float32Array(pos.length*2)
for(let i=0;i<pos.length/3;i++) for(let j=0;j<3;j++) {
  attrs[i*6+j]=normal[3*i+j]
  attrs[i*6+3+j]=color[4*i+j]/255
}
// Mantém contornos, quinas e cores da maquete. Um único lote de desenho.
const [tri]=mesh.simplifyWithAttributes(index,pos,3,attrs,6,[.008,.008,.008,.025,.025,.025],null,540000,.0025,['Permissive','Prune'])
const [remap,n]=mesh.compactMesh(tri)
const xyz=new Int16Array(n*3+(n%2)),norm=new Int8Array(n*3+(n%4)),rgb=new Uint8Array(norm.length)
for(let i=0;i<remap.length;i++) {
  const k=remap[i]
  if(k>=n)continue
  for(let j=0;j<3;j++) {
    xyz[k*3+j]=Math.round(pos[i*3+j]*64)
    norm[k*3+j]=Math.round(normal[i*3+j]*127)
    rgb[k*3+j]=color[i*4+j]
  }
}
const packed=gzipSync(Buffer.concat([new Uint32Array([n,tri.length]),xyz,norm,rgb,tri].map(v=>Buffer.from(v.buffer,v.byteOffset,v.byteLength))),{level:9})
writeFileSync('assets/mirage/map.bin',packed)
console.log({vertices:n,triangles:tri.length/3,bytes:packed.length})

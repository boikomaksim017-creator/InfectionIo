import test from 'node:test';
import assert from 'node:assert/strict';
import { Layout,dimensions,footprint } from '../src/world/layout.js';
import { MapView } from '../src/editor/View.js';
import { MapStore } from '../src/editor/Storage.js';
import { MapDocument } from '../src/editor/Document.js';
import { Arena } from '../src/world/Arena.js';
import { textureCount } from '../src/config/textures.js';
import { places } from '../src/config/places.js';

const canvas={width:2100,height:1260};
const close=(a,b)=>assert(Math.hypot(a.x-b.x,a.y-b.y)<1e-6);
test('screen picking and pointer zoom match the diamond and flat view at all map sizes',()=>{
  for(const size of [2,3,4])for(const iso of [false,true]){
    const dims=dimensions(size),v=new MapView(canvas,dims,iso);
    assert.equal(v.contains(v.point(4,4)),!iso);
    for(const x of [0,dims.width])for(const y of [0,dims.height]){
      const p=v.screen({x,y});
      assert(p.x>=0&&p.x<=canvas.width&&p.y>=0&&p.y<=canvas.height);
      close(v.point(p.x,p.y),{x,y});
    }
    const a={x:dims.width*.4,y:dims.height*.47};
    const screen=v.screen(a);
    for(const zoom of [1.25,4,8,2,1]){
      v.magnify(zoom,a);
      close(v.screen(a),screen);close(v.point(screen.x,screen.y),a);
    }
    v.magnify(8);v.x=-1000;v.y=-1000;v.bound();
    assert(v.x>=0&&v.y>=0);v.magnify(1);
    close(v,{x:dims.width/2,y:dims.height/2});
  }
});
test('explicit variants keep their artwork through undo, export and arena creation',()=>{
  const doc=new MapDocument(Layout.empty(2));
  for(const p of places)for(const [key] of p.kit)assert.equal(textureCount(key),8);
  const a={t:'home',texture:23,x:500,y:500,turn:1,scale:1.5};
  assert.equal(doc.put(a),'');
  assert.equal(doc.put({...a,x:720,texture:0},a),'');
  doc.history(true);assert.deepEqual(doc.map.items[1],a);
  doc.history(false);
  const layout=Layout.read(JSON.parse(JSON.stringify(doc.map))),o=new Arena(layout).objects[1];
  assert.equal(o.texture,0);assert.equal(o.x,720);assert.deepEqual(footprint(o),footprint(a));
  for(const texture of [24,1.2,-1,null,'3',{}]){
    assert.throws(()=>Layout.read({...layout,items:[layout.items[0],{...a,texture}]}));
  }
  assert.throws(()=>Layout.read({...layout,items:[{...layout.items[0],texture:0}]}));
});
test('v2 is read without writing, edits only persist under v3',()=>{
  const m=Layout.empty(2);m.version=2;
  const data=new Map([['infectionio.maps.v2',JSON.stringify([m])]]);
  const old=globalThis.localStorage;
  try{
    globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
    const store=new MapStore(),[id]=store.maps.keys();
    assert.equal(data.size,1);assert.equal(store.get(id).version,3);
    store.update(id,{...store.get(id),name:'Тест'});
    assert.equal(data.get('infectionio.maps.v2'),JSON.stringify([m]));
    assert.equal(JSON.parse(data.get('infectionio.maps.v3'))[0].name,'Тест');
  }finally{globalThis.localStorage=old}
});

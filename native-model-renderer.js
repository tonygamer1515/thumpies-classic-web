(() => {
'use strict';
const align4=n=>(n+3)&~3;
class NativeModelRenderer {
  constructor(canvas){
    this.canvas=canvas;this.gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});this.models=new Map();
    if(!this.gl)return;
    const gl=this.gl;
    const vertex=`attribute vec3 aPosition;attribute vec2 aUV;uniform vec2 uViewport;uniform vec2 uCenter;uniform float uScale;uniform float uYaw;uniform float uRoll;uniform vec2 uSquash;varying vec2 vUV;void main(){float cy=cos(uYaw),sy=sin(uYaw);vec3 p=vec3(aPosition.x*cy+aPosition.z*sy,aPosition.y,-aPosition.x*sy+aPosition.z*cy);float cr=cos(uRoll),sr=sin(uRoll);vec2 q=vec2(p.x*cr-p.y*sr,p.x*sr+p.y*cr)*uSquash;vec2 pixel=uCenter+vec2(q.x,-q.y)*uScale;vec2 clip=vec2(pixel.x/uViewport.x*2.0-1.0,1.0-pixel.y/uViewport.y*2.0);gl_Position=vec4(clip,clamp(-p.z*.35,-.8,.8),1.0);vUV=aUV;}`;
    const fragment=`precision mediump float;uniform sampler2D uTexture;uniform float uElectric;varying vec2 vUV;void main(){vec4 c=texture2D(uTexture,vUV);if(c.a<.03)discard;c.rgb=mix(c.rgb,vec3(.35,1.0,1.0),uElectric*.32);gl_FragColor=c;}`;
    this.program=this.link(vertex,fragment);gl.useProgram(this.program);
    this.locations={position:gl.getAttribLocation(this.program,'aPosition'),uv:gl.getAttribLocation(this.program,'aUV'),viewport:gl.getUniformLocation(this.program,'uViewport'),center:gl.getUniformLocation(this.program,'uCenter'),scale:gl.getUniformLocation(this.program,'uScale'),yaw:gl.getUniformLocation(this.program,'uYaw'),roll:gl.getUniformLocation(this.program,'uRoll'),squash:gl.getUniformLocation(this.program,'uSquash'),electric:gl.getUniformLocation(this.program,'uElectric'),texture:gl.getUniformLocation(this.program,'uTexture')};
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.clearColor(0,0,0,0);
  }
  shader(type,source){const gl=this.gl,s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
  link(v,f){const gl=this.gl,p=gl.createProgram();gl.attachShader(p,this.shader(gl.VERTEX_SHADER,v));gl.attachShader(p,this.shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return p}
  async load(def){
    if(!this.gl)return null;if(this.models.has(def.id))return this.models.get(def.id);
    const promise=Promise.all([fetch(def.modelUrl).then(r=>{if(!r.ok)throw new Error(`${def.modelUrl}: ${r.status}`);return r.arrayBuffer()}),this.loadImage(def.texture)]).then(([bytes,image])=>this.decode(bytes,image));
    this.models.set(def.id,promise);const model=await promise;this.models.set(def.id,model);return model;
  }
  loadImage(path){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error(`Could not load ${path}`));im.src=path})}
  decode(bytes,image){
    const gl=this.gl,view=new DataView(bytes);let o=0;const u32=()=>{const v=view.getUint32(o,true);o+=4;return v};const string=()=>{const n=u32(),raw=new Uint8Array(bytes,o,n);o=align4(o+n);return new TextDecoder().decode(raw).replace(/\0.*$/s,'')};
    const count=u32(),geometries=[];let radius=.5;
    for(let n=0;n<count;n++){
      string();u32();const vertexCount=u32(),vertexOffset=o;for(let i=0;i<vertexCount;i++){const x=view.getFloat32(o,true),y=view.getFloat32(o+4,true),z=view.getFloat32(o+8,true);radius=Math.max(radius,Math.hypot(x,y,z));o+=24}
      const faceCount=u32(),indices=new Uint16Array(faceCount*3);for(let i=0;i<indices.length;i++){indices[i]=u32()};o=align4(o);const groups=u32();for(let g=0;g<groups;g++){u32();const c=u32();o=align4(o+c*4)}
      const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(bytes,vertexOffset,vertexCount*24),gl.STATIC_DRAW);const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);geometries.push({vb,ib,count:indices.length});
    }
    const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return{geometries,texture,radius};
  }
  resize(width,height,dpr){if(!this.gl)return;const w=Math.round(width*dpr),h=Math.round(height*dpr);if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h}this.gl.viewport(0,0,w,h)}
  render(instances,width,height,dpr,clip=null){
    const gl=this.gl;if(!gl)return false;gl.disable(gl.SCISSOR_TEST);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);if(clip){gl.enable(gl.SCISSOR_TEST);gl.scissor(Math.round(clip.x*dpr),Math.round((height-clip.y-clip.h)*dpr),Math.round(clip.w*dpr),Math.round(clip.h*dpr))}if(!instances.length)return true;gl.useProgram(this.program);gl.uniform2f(this.locations.viewport,width,height);gl.uniform1i(this.locations.texture,0);
    for(const item of instances){let model=this.models.get(item.id);if(model?.then||!model)continue;gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniform2f(this.locations.center,item.x,item.y);gl.uniform1f(this.locations.scale,item.radius/model.radius);gl.uniform1f(this.locations.yaw,item.yaw||0);gl.uniform1f(this.locations.roll,item.roll||0);gl.uniform2f(this.locations.squash,item.squashX||1,item.squashY||1);gl.uniform1f(this.locations.electric,item.electric?1:0);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,model.texture);
      for(const geom of model.geometries){gl.bindBuffer(gl.ARRAY_BUFFER,geom.vb);gl.enableVertexAttribArray(this.locations.position);gl.vertexAttribPointer(this.locations.position,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(this.locations.uv);gl.vertexAttribPointer(this.locations.uv,2,gl.FLOAT,false,24,12);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,geom.ib);gl.drawElements(gl.TRIANGLES,geom.count,gl.UNSIGNED_SHORT,0)}
    }return true;
  }
}
window.NativeModelRenderer=NativeModelRenderer;
})();

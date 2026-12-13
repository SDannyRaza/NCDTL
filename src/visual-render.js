// Deterministic orthographic software depth renderer. Presentation only; the
// underlying physical model, units and collision geometry are unchanged.
export function triangles(points){const out=[];for(let i=1;i+1<points.length;i++)out.push([points[0],points[i],points[i+1]]);return out;}
function weights(x,y,a,b,c){const d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(d)<1e-12)return null;const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/d,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/d,w=1-u-v;return u>=-1e-7&&v>=-1e-7&&w>=-1e-7?[u,v,w]:null;}
export function pickFace(faces,x,y){let best=-Infinity,part=null;for(const f of faces)for(const [a,b,c] of triangles(f.pts)){const w=weights(x,y,a,b,c);if(!w)continue;const z=w[0]*a[2]+w[1]*b[2]+w[2]*c[2];if(z>=best){best=z;part=f.part}}return part;}
export function rasterizeFaces(faces,width,height,viewWidth=780,viewHeight=560){
 const rgba=new Uint8ClampedArray(width*height*4),depth=new Float32Array(width*height);depth.fill(-Infinity);
 const scale=Math.min(width/viewWidth,height/viewHeight),ox=(width-viewWidth*scale)/2,oy=(height-viewHeight*scale)/2;
 for(const f of faces){const color=f.fill.slice(1).match(/../g).map(x=>parseInt(x,16));const pts=f.pts.map(([x,y,z])=>[x*scale+ox,y*scale+oy,z]);
  for(const [a,b,c] of triangles(pts)){
   const d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(d)<1e-12)continue;
   const left=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),right=Math.min(width-1,Math.ceil(Math.max(a[0],b[0],c[0]))),top=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),bottom=Math.min(height-1,Math.ceil(Math.max(a[1],b[1],c[1])));
   const du=(b[1]-c[1])/d,dv=(c[1]-a[1])/d;
   for(let y=top;y<=bottom;y++){
    let u=((b[1]-c[1])*(left+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/d,v=((c[1]-a[1])*(left+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/d;
    for(let x=left;x<=right;x++,u+=du,v+=dv){const w=1-u-v;if(u< -1e-7||v< -1e-7||w< -1e-7)continue;const z=u*a[2]+v*b[2]+w*c[2],i=y*width+x;if(z<depth[i])continue;depth[i]=z;const k=4*i;rgba[k]=color[0];rgba[k+1]=color[1];rgba[k+2]=color[2];rgba[k+3]=255;}
   }
  }
 }
 return rgba;
}
export function drawSoftware(canvas,faces,viewWidth=780,viewHeight=560){const ctx=canvas.getContext('2d');if(!ctx)return false;const w=canvas.width,h=canvas.height;if(!w||!h)return false;ctx.putImageData(new ImageData(rasterizeFaces(faces,w,h,viewWidth,viewHeight),w,h),0,0);return true;}

import React,{useState} from 'react';
import './imaging-lab.css';
import {HALF_FOV,RE} from './optimization.js';
import reference from './regional-reference-summary.json';

export default function ImagingLab({Equation,Term}){
 const [h,setH]=useState(reference.rows[0].h),[tilt,setTilt]=useState(reference.rows[0].tilt);
 const rad=Math.PI/180,alpha=HALF_FOV,a=RE+h;
 const beta=g=>Math.asin(a/RE*Math.sin(g))-g;
 const nadir=2*RE*beta(alpha),reach=2*RE*beta(alpha+tilt*rad);
 const footprint=RE*(beta(tilt*rad+alpha)-beta(tilt*rad-alpha));
 const ground=g=>300+RE*beta(g)*.23;
 const left=ground(tilt*rad-alpha),right=ground(tilt*rad+alpha);
 const steps=[
  ['01','Calculate the conservative camera FOV',String.raw`\alpha=\arctan(N_y p/(2f))`, `1024 pixels × 5.3 µm / (2 × 9.6 mm) gives half-FOV ${(alpha/rad).toFixed(6)}°; the smaller sensor axis defines the inscribed circular FOV.`],
  ['02','Calculate nadir GSD',String.raw`\mathrm{GSD}(h)=h\frac{5.3}{9.6}\;\mathrm{m}`,`${h.toFixed(3)} × 5.3 / 9.6 = ${(h*5.3/9.6).toFixed(3)} m per pixel. The pinhole approximation applies at nadir.`],
  ['03','Intersect a ray with spherical Earth',String.raw`a=R_E+h,\qquad \beta(g)=\arcsin\!\left(\frac{a}{R_E}\sin g\right)-g`, `a = ${a.toFixed(3)} km. Look angle g is measured at the spacecraft from nadir; β is the corresponding Earth-centred angle. Use radians and require |g| < arcsin(R_E/a).`],
  ['04','Separate image width from pointing reach',String.raw`W_0=2R_E\beta(\alpha),\quad W_\theta=R_E[\beta(\theta+\alpha)-\beta(\theta-\alpha)]`, `Nadir swath W₀ = ${nadir.toFixed(3)} km. A single tilted cross-section spans Wθ = ${footprint.toFixed(3)} km. Widths are calculated along a spherical cross-section. Rectangular footprint orientation and terrain are outside the model.`],
  ['05','Calculate accessible field of regard',String.raw`W_{\rm FOR}=2R_E\beta(\theta_{\max}+\alpha)`, `Sweeping between ±${tilt.toFixed(2)}° can reach a ${reach.toFixed(3)} km diameter. This diameter describes the total pointing envelope. The regional model assumes that the camera can turn in any azimuth.`]
 ];
 return <section className="imaging-lab" aria-labelledby="imaging-lab-title">
  <div className="kicker">VISUAL LAB / CAMERA GEOMETRY</div><h3 id="imaging-lab-title">Ground sampling distance and camera footprint</h3>
  <p>Adjust altitude and tilt to see how they affect pixel spacing, instantaneous swath and total pointing reach. The initial settings come from the stored reference orbit.</p>
  <div className="geometry-controls"><label>Nominal altitude h <strong>{h.toFixed(3)} km</strong><input aria-label="Geometry altitude" type="range" min="400" max="800" step="0.001" value={h} onChange={e=>setH(+e.target.value)}/></label><label>Exploratory tilt θ <strong>{tilt.toFixed(2)}°</strong><input aria-label="Geometry tilt" type="range" min="0" max="35.48" step="0.01" value={tilt} onChange={e=>setTilt(+e.target.value)}/></label></div>
  <figure className="geometry-canvas"><svg viewBox="0 0 680 290" role="img" aria-label="Schematic of nadir direction, tilted camera footprint and accessible pointing range">
   <path d="M30 225 H650 V270 H30Z" fill="#19394a"/><path d="M30 225 H650" stroke="#648fa1"/>
   <path d={`M300 45 L${ground(-alpha-tilt*rad)} 225 L${ground(alpha+tilt*rad)} 225 Z`} fill="#72ddd70d" stroke="#72ddd7" strokeDasharray="5 5"/>
   <path d={`M300 45 L${left} 225 L${right} 225 Z`} fill="#f4bb5c30" stroke="#f4bb5c" strokeWidth="2"/>
   <path d="M300 45 V225" stroke="#a3b9cd" strokeDasharray="4 4"/><rect x="286" y="25" width="28" height="22" rx="4" fill="#c3e9ef"/><path d="M260 36 H282 M318 36 H340" stroke="#79ddd7" strokeWidth="9"/>
   <text x="315" y="98" fill="#c7d9e6">h</text><text x="242" y="210" fill="#c7d9e6">Nadir</text>
   <path d={`M${left} 237 H${right}`} stroke="#f4bb5c" strokeWidth="5"/>
   <text x="24" y="22" fill="#79ddd7">Dashed: accessible pointing envelope</text><text x="24" y="282" fill="#f4bb5c">Gold: one tilted footprint · schematic, not to scale</text>
  </svg><figcaption>The schematic uses a flat surface for illustration. The reported widths use spherical geometry.</figcaption></figure>
  <div className="geometry-metrics">{[['Nadir GSD',(h*5.3/9.6).toFixed(2),'m / pixel'],['Nadir swath',nadir.toFixed(2),'km'],['Tilted swath',footprint.toFixed(2),'km'],['Accessible diameter',reach.toFixed(2),'km']].map(([label,v,u])=><div key={label}><span>{label}</span><strong>{v}</strong><small>{u}</small></div>)}</div>
  <div className="geometry-symbols">{['h','RE','a','alpha','theta','beta','GSD','swath'].map(id=><Term key={id} id={id}/>)}</div>
  <ol className="geometry-steps">{steps.map(([n,title,tex,body])=><li key={n}><span className="geometry-step-number">{n}</span><div><h4>{title}</h4><Equation tex={tex}/><p>{body}</p></div></li>)}</ol>
  <p className="academic-muted">R_E = {RE} km. Ground sampling distance (GSD) is the ground spacing represented by one pixel. Resolved detail also depends on optics, motion and imaging conditions. The model uses the XCAM C3D standard lens and an inscribed circular field of view. The 35.48° slider limit comes from the paper’s example.</p>
 </section>;
}

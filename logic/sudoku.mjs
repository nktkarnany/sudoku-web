export const peers = i => [...Array(81).keys()].filter(j => j!==i &&
  (j%9===i%9 || (j/9|0)===(i/9|0) || ((j/27|0)===(i/27|0) && ((j%9)/3|0)===((i%9)/3|0))));
const P = [...Array(81).keys()].map(peers);
const shuffle = (a,r) => { for (let i=a.length-1;i>0;i--){const j=r()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]} return a };
export const rng = s => () => { s=(s+0x6D2B79F5)|0; let t=Math.imul(s^(s>>>15),1|s); t^=t+Math.imul(t^(t>>>7),61|t); return ((t^(t>>>14))>>>0)/4294967296 };
export function solve(g, limit=2, r=null){
  let best=-1, opts;
  for(let i=0;i<81;i++){ if(g[i]) continue;
    const used=new Set(P[i].map(j=>g[j])); const o=[1,2,3,4,5,6,7,8,9].filter(n=>!used.has(n));
    if(best<0||o.length<opts.length){best=i;opts=o} }
  if(best<0) return 1;
  let found=0; if(r) shuffle(opts,r);
  for(const n of opts){ g[best]=n; found+=solve(g,limit-found,r);
    if(found>=limit){ if(!r) g[best]=0; return found } g[best]=0 }
  return found;
}
export function generate(seed, clues=32){
  const r=rng(seed), full=Array(81).fill(0); solve(full,1,r);
  const p=[...full];
  let left=81;
  for(const i of shuffle([...Array(81).keys()],r)){ if(left<=clues) break;
    const k=p[i]; p[i]=0; if(solve([...p])!==1) p[i]=k; else left-- }
  return {puzzle:p, solution:full};
}

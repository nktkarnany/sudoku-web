import {generate,solve,peers} from './sudoku.mjs';
const t=Date.now();
for(const s of [20261130,1,2,3,99]){const {puzzle,solution}=generate(s);
  const ok=peers(0).length===20 && solve([...puzzle])===1 && puzzle.every((v,i)=>!v||v===solution[i]) && solution.every((v,i)=>peers(i).every(j=>solution[j]!==v));
  const again=generate(s); console.log(s,ok,JSON.stringify(again)===JSON.stringify({puzzle,solution}),puzzle.filter(Boolean).length)}
console.log('ms',Date.now()-t);
const g=generate(20261130); console.log(g.puzzle.join(''));console.log(g.solution.join(''));

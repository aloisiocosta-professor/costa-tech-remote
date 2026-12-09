export function createFrameMeter(limit=30) {
  if (!Number.isSafeInteger(limit) || limit<1) throw new RangeError('Janela inválida');
  const intervals=[];
  let lastSeq,lastAt;
  return {
    reset() { intervals.length=0; lastSeq=lastAt=undefined; },
    observe(seq,at) {
      if (typeof seq!=='string' || !/^\d+$/.test(seq) || !Number.isFinite(at) ||
          seq===lastSeq || (lastAt!==undefined && at<=lastAt)) return null;
      const delta=lastAt===undefined ? null : at-lastAt;
      lastSeq=seq; lastAt=at;
      if (delta===null) return null;
      intervals.push(delta);
      if (intervals.length>limit) intervals.shift();
      const sorted=[...intervals].sort((a,b)=>a-b);
      const average=intervals.reduce((a,b)=>a+b,0)/intervals.length;
      return {samples:intervals.length,fps:Number((1000/average).toFixed(2)),
        p95:Number(sorted[Math.ceil(sorted.length*0.95)-1].toFixed(1))};
    }
  };
}

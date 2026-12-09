function ipLiteral(value) {
  if(typeof value!=='string')return null;
  const s=value.trim();
  if(s.length>45)return null;
  if(/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(s)) {
    const octets=s.split('.');
    return octets.every(x=>String(Number(x))===x&&Number(x)<=255) ? s : null;
  }
  if(!s.includes(':')||!/^[0-9a-f:.]+$/i.test(s))return null;
  try{return new URL('http://['+s+']/').hostname;}catch{return null;}
}

// Só uma categoria sai do diagnóstico. O chamador não persiste nem transmite os dados.
export function checkMediaRoute(report,role,{confirmed=false,local,remote}={}) {
  const expectedLocal=ipLiteral(local),expectedRemote=ipLiteral(remote);
  if(!confirmed||!expectedLocal||!expectedRemote||expectedLocal===expectedRemote)return 'NEEDS_CONFIRMATION';
  if((role!=='host'&&role!=='viewer')||!report)return 'INCONCLUSIVE';
  const viewer=role==='viewer';
  const rtpType=viewer?'inbound-rtp':'outbound-rtp',counter=viewer?'framesDecoded':'framesEncoded';
  const transports=new Set();
  for(const row of report.values()) {
    if(row.type===rtpType&&row.kind==='video'&&row.transportId&&Number.isFinite(row[counter])&&row[counter]>0){
      transports.add(row.transportId);
    }
  }
  if(transports.size!==1)return 'INCONCLUSIVE';
  const transport=report.get(transports.values().next().value);
  if(transport?.type!=='transport'||transport.dtlsState!=='connected')return 'INCONCLUSIVE';
  const pair=report.get(transport.selectedCandidatePairId);
  if(pair?.type!=='candidate-pair'||pair.state!=='succeeded')return 'INCONCLUSIVE';
  const onThisDevice=report.get(pair.localCandidateId),onPeer=report.get(pair.remoteCandidateId);
  if(onThisDevice?.type!=='local-candidate'||onPeer?.type!=='remote-candidate')return 'INCONCLUSIVE';
  if(!onThisDevice.candidateType||!onPeer.candidateType)return 'INCONCLUSIVE';
  if(onThisDevice.candidateType!=='host'||onPeer.candidateType!=='host')return 'OTHER_PATH';
  const actualLocal=ipLiteral(onThisDevice.address),actualRemote=ipLiteral(onPeer.address);
  if(!actualLocal||!actualRemote)return 'INCONCLUSIVE';
  return actualLocal===expectedLocal&&actualRemote===expectedRemote ? 'MATCH' : 'DIFFERENT';
}

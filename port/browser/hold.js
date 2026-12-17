  const presses=new Map();
  const hold = (c, src, down) => {
    const set = (c[0] === "k" ? keySrc : btnSrc)[+c.slice(1)];
    if(!set)return;
    const id=c+':'+src;
    if(down){
      if(!node||$('running').hidden){status('Press Start first to enable sound.');return}
      if(guided&&index<lesson.length&&src==='latch'){status('Use a regular click during the lesson.');return}
      if(!guideInput(c))return;
      if(audio?.state==='suspended')audio.resume();
      const entry={start:performance.now()};
      presses.set(id,entry);set.add(src);publish();
    }else{
      const entry=presses.get(id);
      if(!entry)return;
      const release=()=>{
        if(presses.get(id)!==entry)return;
        presses.delete(id);set.delete(src);publish();advance();
      };
      const min=c[0]==='b'?70:guided&&lesson[index]?.[5]||145;
      const wait=min-(performance.now()-entry.start);
      if(wait>0)setTimeout(release,wait);else release();
    }
  };
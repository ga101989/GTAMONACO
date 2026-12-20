// Compte-tours anguleux du HUD, gradué selon le moteur du véhicule occupé.
export function exteriorTachometer(canvas) {
  const ctx=canvas.getContext("2d");
  const ramp=Math.hypot(150,194);
  const length=ramp+460;
  let previous;
  function point(fraction) {
    const distance=fraction*length;
    if(distance<ramp) return [40+150*distance/ramp,260-194*distance/ramp];
    return [190+distance-ramp,66];
  }
  function track(color,width,start=0,end=1) {
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.lineJoin="bevel";
    ctx.beginPath();
    ctx.moveTo(...point(start));
    if(start<ramp/length && end>ramp/length)ctx.lineTo(190,66);
    ctx.lineTo(...point(end));
    ctx.stroke();
  }
  return (rpm,limit) => {
    const key=Math.round(rpm/50)+"/"+limit;
    if(key===previous)return;
    previous=key;
    const maximum=Math.ceil(limit/1000)*1000;
    const yellow=limit*.65/maximum;
    const redline=limit*.88/maximum;
    ctx.clearRect(0,0,720,300);
    ctx.fillStyle="#07121cd9";
    ctx.beginPath();
    ctx.moveTo(40,280);ctx.lineTo(195,83);ctx.lineTo(675,83);
    ctx.lineTo(654,117);ctx.lineTo(238,117);ctx.lineTo(113,280);ctx.closePath();ctx.fill();
    track("#06101de8",42);
    track("#d6e7ec",34);
    const fill=Math.min(1,Math.max(0,rpm/maximum));
    for(const [start,end,background,active] of [
      [0,yellow,"#183c33","#57e69b"],
      [yellow,redline,"#494125","#ffd257"],
      [redline,1,"#541e30","#ff4c62"]
    ]) {
      track(background,26,start,end);
      if(fill>start)track(active,23,start,Math.min(fill,end));
    }
    const step=maximum>9000 ? 2000 : 1000;
    ctx.font="italic bold 27px Arial";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    for(let value=0;value<=maximum;value+=step) {
      const fraction=value/maximum;
      const [x,y]=point(fraction);
      const rising=fraction*length<ramp;
      ctx.strokeStyle=value>=limit*.88 ? "#ff6175" : value>=limit*.65 ? "#ffd872" : "#dcefe5";
      ctx.fillStyle=ctx.strokeStyle;
      ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(x,y-15);
      ctx.lineTo(x-(rising ? 8 : 0),y-27);ctx.stroke();
      ctx.fillText(value/1000,x-(rising ? 26 : 0),y-43);
    }
    ctx.font="13px Arial";
    ctx.textAlign="right";
    ctx.fillStyle="#a5becb";
    ctx.fillText("tr/min × 1000",646,105);
  };
}

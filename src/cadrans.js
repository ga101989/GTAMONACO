// Graphismes originaux adaptés au caractère de chaque habitacle.
const paper="#deded4", orange="#f2733c", red="#ed3b3c";
function text(ctx,value,x,y,size,color=paper,font="Arial") {
  ctx.fillStyle=color;
  ctx.font=`${size}px ${font}`;
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.fillText(String(value),x,y);
}
function line(ctx,x1,y1,x2,y2,width,color) {
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
}
function face(ctx,x,y,r) {
  const bevel=ctx.createRadialGradient(x-3,y-5,r*.80,x,y,r);
  bevel.addColorStop(0,"#121415");bevel.addColorStop(.91,"#020303");
  bevel.addColorStop(.94,"#101314");bevel.addColorStop(.965,"#101314");bevel.addColorStop(1,"#08090a");
  ctx.fillStyle=bevel;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
}
function needle(ctx,x,y,r,fraction,color=orange,start=.75*Math.PI,sweep=1.5*Math.PI) {
  ctx.save();ctx.translate(x,y);ctx.rotate(start+sweep*Math.max(0,Math.min(1,fraction)));
  ctx.fillStyle=color;
  ctx.beginPath();ctx.moveTo(-r*.14,-2);ctx.lineTo(r*.82,-1);ctx.lineTo(r*.88,0);ctx.lineTo(r*.82,1);ctx.lineTo(-r*.14,2);ctx.closePath();ctx.fill();
  ctx.fillStyle="#232627";ctx.beginPath();ctx.arc(0,0,r*.075,0,Math.PI*2);ctx.fill();ctx.restore();
}
function dial(ctx,{x,y=150,r,value,max,step,title,color=paper,redFrom=Infinity,needleColor=orange}) {
  face(ctx,x,y,r);
  const start=.75*Math.PI,sweep=1.5*Math.PI;
  const divisions=Math.round(max/step)*5;
  for(let i=0;i<=divisions;i++) {
    const angle=start+sweep*i/divisions, major=i%5===0, tick=max*i/divisions;
    const outer=r*.88, inner=outer-(major ? r*.11 : r*.045);
    line(ctx,x+Math.cos(angle)*inner,y+Math.sin(angle)*inner,x+Math.cos(angle)*outer,y+Math.sin(angle)*outer,major ? 2 : 1,tick>=redFrom ? red : color);
    if(major) text(ctx,Math.round(tick*10)/10,x+Math.cos(angle)*r*.64,y+Math.sin(angle)*r*.64,r*.155,color);
  }
  text(ctx,title,x,y+r*.48,r*.12,color);
  needle(ctx,x,y,r,value/max,needleColor);
}
function clock(ctx,x,y,r,hour,color) {
  face(ctx,x,y,r);
  for(let i=0;i<60;i++) {
    const a=i/60*Math.PI*2-Math.PI/2;
    const inner=r*(i%5 ? .80 : .72);
    line(ctx,x+Math.cos(a)*inner,y+Math.sin(a)*inner,x+Math.cos(a)*r*.88,y+Math.sin(a)*r*.88,1.3,color);
  }
  for(const [label,dx,dy] of [[12,0,-.55],[3,.55,0],[6,0,.55],[9,-.55,0]]) text(ctx,label,x+r*dx,y+r*dy,r*.17,color);
  needle(ctx,x,y,r*.64,(hour%12)/12,color,-Math.PI/2,Math.PI*2);
  needle(ctx,x,y,r*.91,(hour%1),color,-Math.PI/2,Math.PI*2);
}
export function turboDials(ctx,{speed,rpm,boost,gear,hour,night}) {
  ctx.clearRect(0,0,960,300);
  const ink=night ? "#dfb89a" : paper;
  face(ctx,82,163,72);
  // Les capteurs d'huile ne sont pas simulés. Leurs cadrans restent au repos.
  for(const y of [142,184]) {
    line(ctx,42,y,122,y,1,"#4d5150");
    text(ctx,"—",82,y,16,ink);
  }
  text(ctx,"OIL",82,207,12,ink);
  dial(ctx,{x:252,y:155,r:88,value:boost,max:1,step:.2,title:"BOOST",color:ink});
  dial(ctx,{x:480,y:150,r:138,value:rpm/1000,max:8,step:1,title:"1/min × 1000",color:ink,redFrom:6.8});
  dial(ctx,{x:710,y:155,r:88,value:speed,max:280,step:40,title:"km/h",color:ink});
  clock(ctx,883,163,72,hour,ink);
  ctx.fillStyle="#0b0e0d";ctx.fillRect(438,229,84,29);
  text(ctx,gear<0 ? "R" : gear,480,244,20,ink,"Courier New");
}
export function golfDials(ctx,{speed,rpm,gear,night}) {
  ctx.clearRect(0,0,960,300);
  const ink=night ? "#f2f4ff" : "#d9dcdf";
  dial(ctx,{x:222,r:144,value:rpm/1000,max:8,step:1,title:"1/min × 1000",color:ink,redFrom:6.5,needleColor:red});
  dial(ctx,{x:737,r:144,value:speed,max:300,step:30,title:"km/h",color:ink,needleColor:red});
  const gradient=ctx.createLinearGradient(0,55,0,263);
  gradient.addColorStop(0,"#151c22");gradient.addColorStop(1,"#060b11");
  ctx.fillStyle=gradient;ctx.beginPath();ctx.roundRect(384,54,192,209,5);ctx.fill();
  text(ctx,"GTI",480,79,22,"#c9ced3");
  line(ctx,401,98,559,98,2,"#a41e27");
  text(ctx,gear<0 ? "R" : "D"+gear,480,124,23,ink);
  text(ctx,speed,480,174,65,"#f1f5f8");
  text(ctx,"km/h",480,217,18,"#bac3ce");
  line(ctx,405,238,555,238,1,"#47515c");
}
export function formulaDials(ctx,{speed,rpm,gear,limit,boost}) {
  ctx.clearRect(0,0,960,300);
  ctx.fillStyle="#050809";ctx.fillRect(0,0,960,300);
  const fraction=Math.min(1,rpm/limit);
  for(let i=0;i<20;i++) {
    ctx.fillStyle=fraction>=.45+i*.025 ? (i<9 ? "#42eb69" : i<15 ? "#ffd64b" : "#43caff") : "#1b2629";
    ctx.beginPath();ctx.roundRect(20+i*46,12,35,18,6);ctx.fill();
  }
  line(ctx,370,60,370,279,2,"#344047");
  line(ctx,650,60,650,279,2,"#344047");
  text(ctx,"SPEED",177,78,24,"#a0b1bd");
  text(ctx,speed,177,163,108,"#f4f6f7");
  text(ctx,"km/h",177,250,27,"#a0b1bd");
  text(ctx,"GEAR",510,72,24,"#a0b1bd");
  text(ctx,gear<0 ? "R" : gear,510,190,185,"#f8f8f2");
  text(ctx,"RPM",805,78,24,"#a0b1bd");
  text(ctx,rpm,805,128,51,"#75edcc","Courier New");
  text(ctx,"BOOST",805,203,22,"#a0b1bd");
  text(ctx,Math.round(boost*100)+" %",805,249,36,"#f4f6f7");
}

// Le compte-tours analogique et les deux écrans épousent les surfaces du GLB 992.
export function gt3Dials(ctx,{speed,rpm,gear,night}) {
  ctx.fillStyle="#090b0d";ctx.fillRect(0,0,960,300);
  const ink=night ? "#edf1ee" : "#dce0dd";
  dial(ctx,{x:480,y:149,r:105,value:rpm/1000,max:9,step:1,title:"1/min × 1000",color:ink,redFrom:8.5,needleColor:red});
  text(ctx,speed,300,144,52,ink);
  text(ctx,"km/h",300,193,17,"#9ca5a6");
  text(ctx,"GT3 RS",270,88,15,"#aeb4b6");
  text(ctx,gear<0 ? "R" : "D"+gear,660,142,49,ink);
  text(ctx,"PDK",686,88,16,"#aeb4b6");
  text(ctx,"SPORT",660,194,16,"#9ca5a6");
  ctx.fillStyle="#0e1213";ctx.fillRect(448,214,64,28);
  text(ctx,gear<0 ? "R" : gear,480,228,22,ink);
}

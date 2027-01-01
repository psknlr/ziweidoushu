/**
 * The Hall of Twelve Stars. All positions are in room coordinates. Project the
 * floor, steps, railings, pillars and suspended lights from the same moving eye.
 * Render on demand, including on browsers without a hardware WebGL context.
 */
type Ink = string | CanvasGradient;
type Point = [number, number];

export function drawPalace(c: CanvasRenderingContext2D, w: number, h: number, eyeX: number, eyeY: number) {
  const lens = Math.min(h * 1.1, w * 1.02);
  const horizon = Math.min(h * .52, h * .20 + lens * .34);
  const x = (a: number, z: number) => w * .5 + (a - eyeX) * lens / z;
  const y = (a: number, z: number) => horizon + (a - eyeY) * lens / z;
  const pt = (a: number, b: number, z: number): Point => [x(a,z), y(b,z)];
  const tau = 2 * Math.PI;
  const stops = (g: CanvasGradient, colors: string[]) => {
    colors.forEach((s,i) => g.addColorStop(i/(colors.length-1), s));
    return g;
  };
  const grad = (x: number, y: number, u: number, v: number, ...colors: string[]) =>
    stops(c.createLinearGradient(x,y,u,v), colors);
  const box = (x: number, y: number, w: number, h: number, ink: Ink) => {
    c.fillStyle = ink; c.fillRect(x,y,w,h);
  };
  const line = (p: Point[], ink: Ink, size: number, fill?: Ink) => {
    c.beginPath();
    p.forEach(([u,v],i) => { if (i) c.lineTo(u,v); else c.moveTo(u,v); });
    if (fill) { c.closePath(); c.fillStyle = fill; c.fill(); }
    if (size) { c.strokeStyle = ink; c.lineWidth = size; c.stroke(); }
  };
  const oval = (u: number,v: number,a: number,b: number,ink: Ink, size = 0, angle = 0) => {
    c.beginPath(); c.ellipse(u,v,a,b,angle,0,tau);
    if (size) { c.strokeStyle = ink; c.lineWidth = size; c.stroke(); }
    else { c.fillStyle = ink; c.fill(); }
  };
  const glow = (u: number,v: number,r: number,color: string) => {
    const g = c.createRadialGradient(u,v,0,u,v,r);
    g.addColorStop(0,color); g.addColorStop(1,'rgba(255,155,114,0)');
    box(u-r,v-r,r*2,r*2,g);
  };
  const bronze = ['#352937','#ae8871','#fff0cd','#b48e69','#846369','#e0bd87','#513e4b'];
  const gold = '#f3c58a';
  const glass = ['#a8bbe9','#869ad7','#e5c9e6','#8fbad2','#f1d4b2'];
  let seed=7681;
  const rnd = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296);
  c.save();
  c.lineJoin = c.lineCap = 'round';
  box(0,0,w,h,grad(0,0,0,h,'#0a142e','#243252','#394563','#23253c','#121d36'));
  for(let i=0;i<210;i++){
    const u=rnd()*w, v=rnd()*h*.34, r=.2+rnd()*.92;
    oval(u,v,r,r,'#fff1d591');
  }
  // A pointed window, rose tracery, gold mullions and starlight beyond the glass.
  function windowAt(a: number,z: number, width: number) {
    const u=x(a,z), v=y(-2.64,z), r=width*lens/z, base=y(1.3,z);
    c.save(); c.translate(u,v);
    const bottom = base-v;
    const arch = (k: number) => {
      const b = k*r;
      c.beginPath(); c.moveTo(-b,bottom); c.lineTo(-b,0);
      c.bezierCurveTo(-b,-.82*b,-.48*b,-1.17*b,0,-1.5*b);
      c.bezierCurveTo(.48*b,-1.17*b,b,-.82*b,b,0); c.lineTo(b,bottom);
    };
    arch(1);
    c.fillStyle=grad(0,-1.3*r,0,bottom,'#08132f','#1b3862','#7485ac','#f2c2ac','#324a66'); c.fill();
    c.save(); c.clip();
    for (let i=0;i<64;i++) {
      const px=(rnd()*2-1)*r,py=rnd()*(bottom+r)-r;
      oval(px,py,rnd()*.013*r,.009*r,'#efe7faad');
    }
    // A crescent over distant ridges. The narrow brass bars sit in front of the view.
    const lake=bottom*.56;
    // Use the inner bay so the foreground colonnade cannot split the crescent.
    const west = Math.abs(a + 3.1) < .1;
    const moonX = -r*.23, moonY = -r*.52;
    if (west) {
      glow(moonX,moonY,r*1.1,'#ffe6b655');
      c.beginPath();
      c.arc(moonX,moonY,r*.29,-1.23,2.24);
      c.bezierCurveTo(moonX+.069*r,moonY+.19*r,moonX+.17*r,moonY-.036*r,moonX+.097*r,moonY-.274*r);
      c.fillStyle='#ffedc8'; c.fill();
    }
    for (let j=0;j<3;j++) {
      const ridge:Point[]=[[-r,lake]];
      for (let i=0;i<=60;i++) {
        const distance=(1+Math.cos(a*.55+i*.09+j))*.35+.18*Math.sin(i*.32+j);
        ridge.push([-r+2*r*i/60,lake-r*(.12+distance*.72+rnd()*.055)*(1-j*.33)]);
      }
      ridge.push([r,lake]);
      line(ridge,'#948ba4',0,['#7882a6','#465f8e','#2a3f67'][j]!);
    }
    box(-r,lake,2*r,bottom-lake,grad(0,lake,0,bottom,'#c8bdc9','#5d80a4','#203c61','#192d4d'));
    for(let j=0;j<105;j++){
      const u=(rnd()*2-1)*r, v=lake+rnd()*(bottom-lake);
      box(u,v,r*.18*rnd(),r*.008,Math.abs(u-moonX)<r*.26?'#ffeacd97':'#e5f4ff42');
    }
    for (const k of [-.69,-.63,.63,.69]) {
      const dx=k*r;
      line([[dx,-r*.74],[dx,bottom]],'#1d2842',.037*r);
      line([[dx,-r*.74],[dx,bottom]],'#edcda2',.010*r);
    }
    if (!west) {
      c.save(); c.translate(0,-.018*r);
      for(const [k,color,weight] of [[.79,'#152545',.075],[.82,gold,.014],[.73,'#ffe6cb',.014]] as const)
        oval(0,0,k*r,k*r,color,weight*r);
      for(let i=0;i<12;i++) {
        c.save(); c.rotate(i*tau/12);
        line([[0,-r*.73],[r*.12,-r*.53],[0,-r*.12],[-.12*r,-.53*r]],'#ffd89eb0',r*.012,glass[i%glass.length]!+'75');
        line([[0,-.22*r],[0,-.73*r]],'#ffeecc88',.008*r);
        c.restore();
      }
      oval(0,0,.15*r,.15*r,'#303957'); oval(0,0,.15*r,.15*r,'#ffdd90',r*.015);
      for(let i=0;i<4;i++) { c.rotate(tau/4); line([[0,-r*.24],[r*.042,0],[-.042*r,0]],gold,0,'#fff1c9'); }
      glow(0,0,r*.98,'#ffcb982a');
      c.restore();
    }
    c.restore();
    for (const [k,ink,weight] of [[1.08,'#321933',.115],[1.075,'#ab6c5d',.041],[1.03,'#553355',.042],[1,gold,.019],[.942,'#ba865e',.01]] as const) {
      arch(k); c.lineWidth=r*weight; c.strokeStyle=ink; c.stroke();
    }
    c.restore();
  }

  // Fluted amethyst stone with several turned mouldings in polished brass.
  function pillar(a:number,z:number,radius:number,top:number,base:number) {
    const u=x(a,z), t=y(top,z), b=y(base,z), r=lens*radius/z;
    const band = (v:number,k:number,l:number) => {
      box(u-r*k,v-r*l,r*k*2,r*l,grad(u-r*k,v,u+r*k,v,...bronze));
      oval(u,v-r*l,r*k,r*.12,'#ffda9c');oval(u,v,r*k,r*.12,'#462442');
    };
    box(u-r,t,r*2,b-t,grad(u-r,t,u+r,t,'#22263b','#696883','#ede0cf','#a89eb1','#575877','#292c45'));
    for(let i=0;i<=8;i++){
      const dx=r*Math.sin((i-4)*.337);
      box(u+dx,t,.044*r,b-t,'#2d174b84');
      box(u+dx-r*.038,t,.019*r,b-t,'#ffd9bf8c');
    }
    band(b,1.46,.48);band(b-.5*r,1.25,.27);band(b-.85*r,1.09,.14);
    band(t+1.4*r,1.08,.18);band(t+1.1*r,1.14,.15);band(t+.63*r,1.55,.55);
    for(let i=-2;i<=2;i++){
      const px=u+i*.46*r, ty=t+.53*r;
      line([[px-.27*r,ty],[px,ty+.67*r],[px+.27*r,ty]],'#f1bc74',r*.026,i%2?'#294662':'#cc804b');
    }
    band(t,1.65,.14);
  }
  const lamp=(u:number,v:number,s:number) => {
    glow(u,v,s*4.8,'#ff9e5077');
    oval(u,v,.61*s,s,'#ffae49');oval(u,v,.45*s,.92*s,'#fff7cf');oval(u,v,.27*s,.8*s,'#fff');
    line([[u-s*.85,v+.32*s],[u+s*.85,v+.32*s],[u+s*.31,v+1.04*s],[u-.31*s,v+1.04*s]],gold,.05*s,grad(u-s,v,u+s,v,...bronze));
  };
  function chandelier(u:number,v:number,s:number) {
    const rod=grad(u-s*.085,v,u+s*.085,v,...bronze);
    box(u-.06*s,0,s*.12,v+s*.45,rod);
    glow(u,v,s*1.6,'#fd8f6533');
    for(let i=0;i<15;i++){
      const t=tau*i/15, px=u+Math.sin(t)*s, py=v+Math.cos(t)*s*.13;
      c.beginPath();c.moveTo(u,v-s*.85);c.quadraticCurveTo(u+(px-u)*.28,py+s*.42,px,py);
      c.strokeStyle=gold;c.lineWidth=.019*s;c.stroke();
      const tip=py+s*(.23+(i%3)*.079);
      line([[px,py],[px,tip]],'#ffba80',.009*s);
      line([[px,tip-.05*s],[px+.063*s,tip+.074*s],[px,tip+.27*s],[px-.063*s,tip+.074*s]],'#ffe4b9',.009*s,'#dab7f4');
      line([[px,tip-.05*s],[px,tip+.27*s],[px-.063*s,tip+.074*s]],gold,0,'#fff9d9');
      if (i%2) lamp(px,py-.155*s,.126*s);
    }
    for(const k of [.025,.084,.18])oval(u,v+s*k,s,s*.13,k===.084?'#b76b3b':gold,k===.084?s*.097:s*.024);
    for(let i=0;i<7;i++) oval(u,v+s*(.2+i*.07),s*(.44-i*.053),s*.085,rod);
    oval(u,v+s*.76,.079*s,.178*s,'#fff1df');glow(u,v+s*.7,s*.26,'#fff2e3bb');
  }

  for(let i=-6;i<=6;i++) if (x(3.1*i,12)>-w*.3 && x(3.1*i,12)<w*1.3) windowAt(i*3.1,12,1.32);
  for(let i=-6;i<6;i++) pillar((i+.5)*3.1,11.82,.166,-4.76,1.17);
  // A stone gallery, a vaulted ceiling, and concentric gilded ribs.
  for(const side of [-1,1]) for (let i=0;i<5;i++) {
    const start=pt(side*(1.55+i*3.1),-4.68,11.82);
    line([start,[w*.5+side*w*(.09+i*.3),-5]],'#a2696555',2);
  }
  for(let i=0;i<3;i++) {
    const lev=1.05+i*.124;
    box(0,y(lev,11.6),w,lens*.17/11.6,i===1?'#c48b5c':'#251735');
  }
  const floor=2.52, foot=y(floor,12);
  box(0,y(1.42,11.6),w,h,grad(0,foot,0,h,'#171e37','#394666','#172137'));
  for(let row=11;row>=1;row--) {
    for(let n=-10;n<10;n++) {
      const a=1.35*n;
      line([pt(a,floor,row+1),pt(a+1.35,floor,row+1),pt(a+1.35,floor,row),pt(a,floor,row)],'#b77e7255',.86,
        (row+n)%2?'#384461':'#232d47');
    }
  }
  // Each tread and each riser is separate. The runner widens as the staircase flares.
  const step=(i:number)=>[10.8-.33*i,1.05+.105*i,3.14+.0069*i*i] as const;
  for(let i=0;i<14;i++){
    const [z,t,r]=step(i),[front,b,k]=step(i+1);
    for(const [size,up,down] of [[1,'#eadcca','#7b7583'],[.68,'#dab275','#865135'],[.668,'#a9a8c9','#635885'],[.63,'#f7ab67','#aa6743'],[.624,'#545486','#252946']] as const){
      const l=x(-k*size,front), rt=x(k*size,front);
      line([pt(-r*size,t,z),pt(r*size,t,z),pt(k*size,t,front),pt(-k*size,t,front)],up,0,up);
      box(l,y(t,front),rt-l,y(b,front)-y(t,front)+1,grad(0,y(t,front),0,y(b,front),down,down,up));
    }
  }
  for(const side of [-1,1]) {
    const rail:Point[]=[];
    for(let i=0;i<=14;i++){
      const [z,t,r]=step(i);
      const px=x(side*(r-.08),z), w=lens/z;
      rail.push([px,y(t-.73,z)]);
      pillar(side*(r-.08),z,i%7?.034:.115,t-.75,t);
      if (!(i%7))lamp(px,y(t-.96,z),w*.156);
    }
    line(rail,'#533048',lens*.015);line(rail,'#eab47c',lens*.008);
    line(rail.map(([u,v])=>[u,v-2] as Point),'#fff1bc',1);
    for(let j=0;j<3;j++) {
      const z=10.85-j*2.45;
      pillar(side*5.34,z,.296,-4.02,floor);
      const u=x(side*5.34,z),v=y(-4.02,z);
      const rad=lens*5.34/z;
      c.beginPath(); c.moveTo(u,v); c.bezierCurveTo(u,v-rad*.58,w/2+side*rad*.5,v-rad*.8,w/2,v-rad*.83);
      for(const [color,weight] of [['#230f2a',.068],['#8c5860',.049],['#e9aa79',.019]] as const) {
        c.strokeStyle=color; c.lineWidth=weight*rad;c.stroke();
      }
    }
    chandelier(x(side*3.48,8.1),y(-2.97,8.1),lens*.096);
    chandelier(x(side*5.75,8.3),y(-2.16,8.3),lens*.072);
  }
  // Low pools of reflected chandelier light in the polished floor.
  for(const side of [-1,1]){
    const u=x(side*3.48,8.1), v=y(2.52,5.5);
    c.save();c.translate(u,v);c.scale(.28,1);
    glow(0,0,lens*.45,'#ffd4a84a');c.restore();
    for(let j=0;j<56;j++){
      const t=rnd(), d=(rnd()-.5)*lens*.11;
      box(u+d,v+t*lens*.37,lens*.04*rnd(),1.05,'#ffe5af38');
    }
  }
  // Edge falloff and candlelight on the marble floor.
  for(const sign of [-1,1])glow(x(4.4*sign,6.3),y(2.53,6.3),lens*.18,'#ffae4e46');
  const shade=c.createRadialGradient(w/2,h*.48,lens*.24,w/2,h*.48,Math.hypot(w,h)*.57);
  shade.addColorStop(0,'rgba(11,6,33,.14)');shade.addColorStop(.61,'rgba(16,9,42,.19)');shade.addColorStop(1,'rgba(4,6,28,.84)');
  box(0,0,w,h,shade);
  c.restore();
}

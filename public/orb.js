// Slowly drifting strands of light. Audio levels stay in the browser.
export function animateOrb(canvas,level){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const w=canvas.width=canvas.height=420
  const g=canvas.getContext('2d',{alpha:false})
  if(!g)return
  let last=0,time=0,amplitude=0,zoom=1
  const color=(x,y,r,a,b)=>{
    const glow=g.createRadialGradient(x,y,0,x,y,r)
    glow.addColorStop(0,a);glow.addColorStop(1,b)
    g.fillStyle=glow;g.fillRect(0,0,w,w)
  }
  function draw(now){
    if(!canvas.isConnected)return
    requestAnimationFrame(draw)
    if(document.hidden||now-last<(reduced?320:42))return
    const state=canvas.parentElement.dataset.state
    const talking=state==='talking',listening=state==='hearing'
    const dt=Math.min(.1,(now-last)/1000);last=now
    amplitude+=.28*((reduced?0:Math.min(1,level()*5))-amplitude)
    if(!reduced&&state!=='paused')time+=dt*(.36+(talking?.86:listening?.55:state==='thinking'?.68:0)+amplitude)
    const t=time,s=Math.sin,c=Math.cos
    zoom+=.23*((state==='paused'?.78:state==='thinking'?.89:.96)+(reduced?0:.016*s(t*2)+amplitude*.105)-zoom)
    canvas.style.transform='scale('+zoom+')'
    const base=g.createLinearGradient(80,0,290,415)
    ;['#d7f0ff','#99d4ff','#64aeff','#0958ea','#0525a2'].forEach((v,i)=>base.addColorStop(i/4,v))
    g.fillStyle=base;g.fillRect(0,0,w,w)
    color(88+75*s(t),120+80*c(t*.8),235,'#ffffff','#ffffff00')
    color(365+56*s(t*1.1),213+95*c(t*.73),185,'#00a4ffcd','#4ea2ff00')
    color(98,356+70*s(t),210,'#0e36baf0','#0038d200')
    const wave=(x,i)=>174+47*s(x*.011+t+i*.35)+25*c(x*.019-t*.71-i*.2)+15*s(t*1.3+x*.027)+i*9
    for(let i=12;i>=-10;i--){
      g.beginPath();g.moveTo(-2,-2)
      for(let x=-2;x<=424;x+=4)g.lineTo(x,wave(x,i))
      g.lineTo(425,-2);g.closePath()
      const band=g.createLinearGradient(0,40,50,290)
      band.addColorStop(0,'#f8fcff00');band.addColorStop(.64,'#ffffff1d');band.addColorStop(1,'#e1faff0b')
      g.fillStyle=band;g.fill()
    }
    color(130+100*s(t),165+60*c(t),103,'#ffffffcd','#ffffff00')
    color(318,356+28*s(t),145,'#29ccff99','#46bdff00')
    color(92,30,224,'#ffffff8a','#ffffff00')
  }
  requestAnimationFrame(draw)
}

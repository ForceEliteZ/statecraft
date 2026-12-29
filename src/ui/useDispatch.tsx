import { useEffect, useRef, type PointerEvent } from "react";
import { defsOf, nationName, type GameState } from "../engine";
import { projection } from "./atlas";
import { deploymentPreview, routePath } from "./dispatch";

type Event = PointerEvent<SVGSVGElement>;
type Trip = { pointer:number; ids:string[]; from:string; startX:number; startY:number; moving:boolean };

export function useDispatch(game:GameState,order:(ids:string[],id:string)=>void,clear:()=>void) {
  const active=useRef<Trip|null>(null);
  const blockClick=useRef(false);
  const route=useRef<SVGPathElement>(null);
  const dot=useRef<SVGCircleElement>(null);
  const caption=useRef<HTMLOutputElement>(null);
  const lit=useRef<Element|null>(null);
  function reset() {
    lit.current?.classList.remove("drop-zone");
    lit.current=null;
    active.current=null;
    route.current?.removeAttribute("d");
    dot.current?.setAttribute("visibility","hidden");
    if (caption.current) caption.current.hidden=true;
  }
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{
      if(e.key==="Escape" && active.current) {
        e.stopPropagation();
        blockClick.current=true;
        reset();
      }
    };
    document.addEventListener("keydown",escape);
    window.addEventListener("blur",reset);
    return ()=>{ document.removeEventListener("keydown",escape);window.removeEventListener("blur",reset); };
  },[]);
  useEffect(()=>{
    if(active.current && (game.pendingAutoPause || game.launch || game.gameOver)) {
      blockClick.current=true;
      reset();
    }
  },[game.pendingAutoPause,game.launch,game.gameOver]);
  function start(e:Event) {
    if(active.current) { e.stopPropagation();return; }
    if(!e.isPrimary || e.button!==0) return;
    blockClick.current=false;
    const stack=(e.target as Element).closest<SVGGElement>("[data-formation]");
    if(!stack) return;
    e.stopPropagation();
    stack.setPointerCapture(e.pointerId);
    active.current={pointer:e.pointerId,ids:JSON.parse(stack.dataset.formation!),from:stack.dataset.from!,
      startX:e.clientX,startY:e.clientY,moving:false};
  }
  function preview(e:Event) {
    const trip=active.current;
    if (!trip || trip.pointer!==e.pointerId) return;
    e.stopPropagation();
    if (!trip.moving && Math.hypot(e.clientX-trip.startX,e.clientY-trip.startY)<7) return;
    if (!trip.moving) {clear();trip.moving=true;blockClick.current=true;}
    const map=e.currentTarget;
    const hit=document.elementFromPoint(e.clientX,e.clientY);
    const region=hit?.closest("[data-country]");
    const id=region && map.contains(region) ? region.getAttribute("data-country") : null;
    const plan=deploymentPreview(game,trip.from,trip.ids,id);
    const def=defsOf(game)[trip.from];
    const [x,y]=projection([def.lon,def.lat])!;
    const local=new DOMPoint(e.clientX,e.clientY).matrixTransform(route.current!.getScreenCTM()!.inverse());
    const dest=plan && defsOf(game)[plan.destination];
    const to=dest && projection([dest.lon,dest.lat]);
    const end=to ? {x:to[0],y:to[1]} : local;
    route.current!.setAttribute("d",routePath({x,y},end));
    const color=plan?"#87ffe0":"#f4c576";
    route.current!.setAttribute("stroke",color);
    dot.current!.setAttribute("cx",String(end.x));
    dot.current!.setAttribute("cy",String(end.y));
    dot.current!.setAttribute("visibility","visible");
    const glow=plan ? map.querySelector('.country[data-country="'+id+'"]') : null;
    if (lit.current!==glow) {
      lit.current?.classList.remove("drop-zone");
      glow?.classList.add("drop-zone");
      lit.current=glow;
    }
    const label=caption.current!;
    label.hidden=false;
    label.style.color=color;
    label.textContent=plan ? (plan.tension?"Deploy":"Recall")+" "+trip.ids.length+" → "+nationName(game,plan.destination)+
      " · "+plan.days+(plan.tension?" · +"+plan.tension+" tension":"") :
      "Drop on an active nation · Release here to cancel";
    return plan;
  }
  function release(e:Event) {
    if(active.current?.pointer!==e.pointerId) return;
    const plan=preview(e);
    reset();
    if(plan) order(plan.ids,plan.destination);
  }
  function cancel(e:Event) {
    if (active.current?.pointer===e.pointerId) reset();
  }
  return {
    events:{onPointerDownCapture:start,onPointerMoveCapture:preview,onPointerUpCapture:release,
      onPointerCancelCapture:cancel,onLostPointerCapture:cancel},
    suppress:()=>blockClick.current,
    overlay:<g className="route-preview" pointerEvents="none">
      <path ref={route} fill="none" vectorEffect="non-scaling-stroke" strokeWidth="2.5" strokeDasharray="6 5"/>
      <circle ref={dot} r="5" visibility="hidden" fill="#123742" stroke="#97ffe0" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    </g>,
    caption:<output ref={caption} aria-live="polite" hidden className="route-caption"/>,
  };
}

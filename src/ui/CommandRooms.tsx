import { useEffect, useRef, useState, type ReactNode } from "react";
import { type GameAction, type GameState } from "../engine";
import { Icon } from "./Icon";
import { Works } from "./Works";
import { Theater } from "./Theater";
import { Signals } from "./Signals";

export type Room = "works"|"war"|"signals";
const rooms = {
  works:{title:"National works",icon:"energy"},
  war:{title:"War room",icon:"military"},
  signals:{title:"Signals",icon:"intel"},
} as const;
export type RoomProps = {game:GameState; act:(a:GameAction)=>void};

export function useRooms() {
  const [stack,setStack] = useState<Room[]>([]);
  const [minimized,setMinimized] = useState<Room[]>([]);
  const [front,setFront] = useState<string>();
  const focus = (id:Room) => {
    setStack(list => list.at(-1)===id ? list : [...list.filter(i=>i!==id),id]);
    setMinimized(list => list.includes(id) ? list.filter(i=>i!==id) : list);
  };
  const openFront = (warId:string) => { setFront(warId); focus("war"); };
  const close = (id:Room) => {
    setStack(list=>list.filter(i=>i!==id));
    setMinimized(list=>list.filter(i=>i!==id));
  };
  const hide = (id:Room) => setMinimized(list=>list.includes(id)?list:[...list,id]);
  const active = stack.filter(id=>!minimized.includes(id)).at(-1);
  return {stack,minimized,focus,hide,close,front,openFront,active};
}
type Rooms = ReturnType<typeof useRooms>;

export function CommandDock({game,rooms:desk}:{game:GameState;rooms:Rooms}) {
  const live = game.exposures.filter(c=>!c.response && game.dayIndex<c.day+12).length;
  const task = game.industry.queue[0];
  const stats = {works:task ? game.industry.queue.length+" queued" : "Build",
    war:Math.floor(game.industry.supplies)+" supply",signals:live ? live+" cases" : "Intel"};
  return <nav className="cmd-dock" aria-label="Command windows">
    {(Object.keys(rooms) as Room[]).map(id=><button key={id} data-room={id}
      aria-pressed={desk.stack.includes(id) && !desk.minimized.includes(id)}
      onClick={()=>desk.active===id?desk.hide(id):desk.focus(id)}>
      <Icon name={rooms[id].icon}/><strong>{rooms[id].title}</strong>
      <small>{desk.minimized.includes(id)?"Restore":stats[id]}</small>
    </button>)}
  </nav>;
}

function Frame({id,desk,children}:{id:Room;desk:Rooms;children:ReactNode}) {
  const panel=useRef<HTMLElement>(null);
  const drag=useRef<{dx:number;dy:number}|null>(null);
  const title=rooms[id].title;
  const visible=!desk.minimized.includes(id);
  function position(x:number,y:number) {
    const el=panel.current;
    if(!el) return;
    el.style.left=Math.max(6,Math.min(innerWidth-el.offsetWidth-6,x))+"px";
    el.style.top=Math.max(6,Math.min(innerHeight-el.offsetHeight-6,y))+"px";
  }
  useEffect(()=>{
    if (!visible) return;
    function fit() {
      const el=panel.current;
      if (!el) return;
      const rect=el.getBoundingClientRect();
      position(rect.left,rect.top);
    }
    fit();
    window.addEventListener("resize",fit);
    return ()=>window.removeEventListener("resize",fit);
  },[visible]);
  return <section ref={panel} role="dialog" aria-label={title} hidden={!visible}
    data-room={id} data-front={desk.active===id} className="cmd-frame"
    onPointerDownCapture={e=>{if (!(e.target as Element).closest(".cmd-title button")) desk.focus(id);}}
    onFocusCapture={e=>{if (!e.target.closest(".cmd-title button")) desk.focus(id);}}
    style={{zIndex:16+desk.stack.indexOf(id)}}>
    <header className="cmd-title">
      <div onPointerDown={e=>{
        const rect=panel.current!.getBoundingClientRect();
        drag.current={dx:e.clientX-rect.left,dy:e.clientY-rect.top};
        e.currentTarget.setPointerCapture(e.pointerId);
      }} onPointerMove={e=>{
        if (drag.current) position(e.clientX-drag.current.dx,e.clientY-drag.current.dy);
      }} onLostPointerCapture={()=>{drag.current=null;}}>
        <Icon name={rooms[id].icon}/><strong>{title}</strong><i aria-hidden="true"/>
      </div>
      {(Object.keys(rooms) as Room[]).filter(other=>other!==id).map(other=>
        <button key={other} title={rooms[other].title} aria-label={"Switch to "+rooms[other].title}
          onClick={()=>desk.focus(other)}><Icon name={rooms[other].icon}/></button>)}
      <button aria-label={"Minimize "+title} onClick={()=>desk.hide(id)}>−</button>
      <button aria-label={"Close "+title} onClick={()=>desk.close(id)}>×</button>
    </header>
    <div className="cmd-body">{children}</div>
  </section>;
}

export function CommandRooms({game,act,desk,target,resolve,launch}:RoomProps & {
  desk:Rooms; target:string|null; resolve:(warId:string)=>void; launch:(id:string)=>void;
}) {
  return <>{(Object.keys(rooms) as Room[]).filter(id=>desk.stack.includes(id)).map(id=><Frame id={id} desk={desk} key={id}>
    {id==="works" ? <Works game={game} act={act}/> : id==="war" ?
      <Theater game={game} act={act} target={target} desk={desk} resolve={resolve} launch={launch}/> :
      <Signals game={game} act={act} target={target}/>}
  </Frame>)}</>;
}

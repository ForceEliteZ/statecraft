import type { Crisis, Relief, StatEffects } from "./types";

export const reliefTeams = {
  clinic:{name:"Field clinic",cost:8,bonus:"Approval +2",effects:{approval:2}},
  shelter:{name:"Shelters",cost:6,bonus:"Stability +2",effects:{stability:2}},
  transport:{name:"Road crews",cost:10,bonus:"Economy +2",effects:{economy:2}},
} satisfies Record<Relief,{name:string;cost:number;bonus:string;effects:StatEffects}>;

const disasters=["earthquake","wildfire","drought","landslide","heatwave","winter_storm","industrial_fire","local_disaster"];
export function canDispatch(c:Crisis) {
  return c.playerFacing && c.civilian && (disasters.includes(c.templateId) ||
    (c.templateId==="local_echo" && c.options.some(option=>option.id==="mutual_aid")));
}

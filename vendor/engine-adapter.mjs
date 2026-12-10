// Local host for Krillion's public descent renderer. See NOTICE.md.
import {register} from './descent-source.js';

export const tierIds={p:'plankton',c:'tooclever',s:'schooler',r:'rare',d:'deepcut',k:'krillion'};
const tiers={TIERS:{},TIER_IDS:Object.values(tierIds)};
const modules=new Map();
const noSubscription=()=>()=>{};
const dependencies={
  940806:{seasonalKrillSprite:path=>path},
  299363:{subscribeKrillSeason:noSubscription,watchSeasonalKrillImages:noSubscription},
  271645:{},
  86062:tiers,
};
register({
  i(id){if(dependencies[id])return dependencies[id];if(modules.has(id))return modules.get(id);throw new Error(`Missing renderer module ${id}`);},
  s(entries,id=948992){
    const exported=modules.get(id)||{};
    for(let i=0;i<entries.length;i+=3)exported[entries[i]]=entries[i+2];
    modules.set(id,exported);
  }
});

export function configureTiers(game){
  for(const [key,id] of Object.entries(tierIds)){
    tiers.TIERS[id]={name:game.tiers[key].n,score:game.tiers[key].pts,blurb:{p:'The answer everyone blurts out.',c:'A famously “obscure” pick. Everyone reaches for it.',s:'Solid — swims with the school.',r:'Genuinely uncommon. Nice pull.',d:'True obscurity. Few go this deep.',k:'The designated gem. Trench floor.'}[key]};
  }
}
export const createDescentEngine=modules.get(948992).createDescentEngine;
export const preferences=modules.get(912260);
export const tierBlurb=key=>tiers.TIERS[tierIds[key]].blurb;
export const playSfx=modules.get(366732).playSfx;

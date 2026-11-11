/** HMAC-authenticated stock research snapshots. Does not grant execution authority. */
import {createHmac, timingSafeEqual} from 'node:crypto';
const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const level=v=>typeof v==='number'?v:v&&typeof v==='object'?v.price:undefined;
const target=s=>level(s?.target)??level(s?.targets?.[0])??level(s?.targetsDetailed?.[0]);
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const secret=()=>{const key=process.env.AEMA_STOCK_PROOF_SECRET;if(!key||key.length<32)throw Error('STOCK_PROOF_SECRET_NOT_CONFIGURED');return key};
const sign=s=>createHmac('sha256',secret()).update(s).digest('base64url');
export function canonicalStockSetup(row){
 const s=row?.setup??{},direction=row?.researchDirection??row?.direction??s?.setupType;
 const symbol=String(row?.symbol??'').toUpperCase(),horizon=row?.horizon;
 const entry=level(s.entry),stop=level(s.stop),goal=target(s);
 if(!/^[A-Z][A-Z0-9.-]{0,9}$/.test(symbol)||!['INTRADAY','SWING'].includes(horizon)||!['BULL','BEAR'].includes(direction)||s.approved!==true||row.crossHorizonConflict||![entry,stop,goal].every(valid)||!(direction==='BULL'?stop<entry&&entry<goal:goal<entry&&entry<stop))return null;
 return {symbol,horizon,researchDirection:direction,setup:{approved:true,entry,stop,target:goal},crossHorizonConflict:false};
}
export function issueStockProof(row,owner,{now=Date.now(),ttlMs=30*60_000}={}){
 if(!owner||typeof owner!=='string')throw Error('STOCK_PROOF_IDENTITY_REQUIRED');
 const canonical=canonicalStockSetup(row);if(!canonical)return null;
 const payload=encode({v:1,owner,issuedAt:now,expiresAt:now+ttlMs,row:canonical});
 return `${payload}.${sign(payload)}`;
}
export function verifyStockProof(token,owner,{now=Date.now()}={}){
 if(typeof token!=='string'||token.length>8192||!owner)throw Error('STOCK_PROOF_INVALID');
 const parts=token.split('.');if(parts.length!==2)throw Error('STOCK_PROOF_INVALID');
 const expected=Buffer.from(sign(parts[0]));const received=Buffer.from(parts[1]);
 if(expected.length!==received.length||!timingSafeEqual(expected,received))throw Error('STOCK_PROOF_INVALID');
 let data;try{data=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'))}catch{throw Error('STOCK_PROOF_INVALID')}
 if(data.v!==1||data.owner!==owner||!Number.isFinite(data.expiresAt)||now>data.expiresAt||data.issuedAt>now+60_000||!canonicalStockSetup(data.row))throw Error('STOCK_PROOF_INVALID');
 return data.row;
}

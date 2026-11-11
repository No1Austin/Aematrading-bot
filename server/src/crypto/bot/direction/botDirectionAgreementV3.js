/** Direction evidence agreement diagnostic. Does not override the existing direction engine. */
export function evaluateDirectionAgreementV3({direction,signals=[],minimumSignals=2,minimumAgreement=0.67}={}){
 const side=String(direction||'').toUpperCase();const expected=['LONG','BULL'].includes(side)?1:['SHORT','BEAR'].includes(side)?-1:0;
 const valid=(Array.isArray(signals)?signals:[]).map(x=>({source:x?.source,side:String(x?.direction||'').toUpperCase(),weight:Number(x?.weight??1)})).filter(x=>x.source&&Number.isFinite(x.weight)&&x.weight>0&&['LONG','BULL','SHORT','BEAR'].includes(x.side));
 const total=valid.reduce((a,x)=>a+x.weight,0);const agreeing=valid.filter(x=>expected===1?['LONG','BULL'].includes(x.side):['SHORT','BEAR'].includes(x.side)).reduce((a,x)=>a+x.weight,0);
 const ratio=total>0&&expected?agreeing/total:null;
 return {status:ratio===null||valid.length<minimumSignals?'UNAVAILABLE':ratio>=minimumAgreement?'AGREED':'CONFLICT',agreementRatio:ratio,signalCount:valid.length,signals:valid,paperOnly:true};
}
export default evaluateDirectionAgreementV3;

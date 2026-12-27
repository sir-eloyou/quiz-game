// Local presentation gate only; server remains authoritative for all transitions.
export type RoundReviewGate={key:string;startedAt:number|null};
export function nextRoundReview(previous:RoundReviewGate|null,key:string|null,presentationComplete:boolean,now:number):RoundReviewGate|null{
 if(!key)return null;
 if(previous?.key===key){if(previous.startedAt===null&&presentationComplete)return {key,startedAt:now};return previous;}
 return {key,startedAt:presentationComplete?now:null};
}
// Open rounds do not need this additional gate. Reveals always hold until the
// review is actually visible, plus the configured reading delay.
export function reviewWait(review:RoundReviewGate|null,key:string|null,delay:number|null|undefined,now:number):number{
 if(!key)return 0;
 if(review?.key!==key||review.startedAt===null)return Infinity;
 const seconds=delay===5||delay===8||delay===12?delay:8;
 return Math.max(0,seconds*1000-Math.max(0,now-review.startedAt));
}

// Hand-directed key poses from Bob's first studio session. The original tracks
// are only used to identify an unmodified pre-polish save during migration.
const key=(t,r)=>({t,r});
const zero=[0,0,0];
export const ORIGINAL_POSES={
  coffee:{
    RightForeArm:[key(4.55,[-2.9166666666666665,101,-5]),key(4.68,[-3,82,-2])],
    RightArm:[key(4.55,[0,0,-13])],
    LeftForeArm:[key(4.55,[0,0,0])],
    RightShoulder:[key(3.62,[0,0,0])],
    Neck:[key(3.62,[-11,0,0])]
  },
  fire:{
    LeftArm:[key(1.44,[0,0,0])],
    LeftForeArm:[key(1.44,[0,0,-56])],
    RightForeArm:[key(1.44,[0,0,6])],
    LeftHand:[key(1.44,[-83,-63,0])],
    RightHand:[key(1.44,[-50,0,0])]
  }
};
const hold=(r)=>[key(0,zero),key(.35,zero),key(1.44,r),key(18.75,r),key(20,zero)];
// Preserve the user's signature grip/neck/hand poses; hold them through their
// interaction phase instead of letting the automatic endpoint ramp fade early.
// Restore the original grip BEFORE setting the mug down on the crate.
export const POLISHED_POSES={
  coffee:{
    RightForeArm:[
      key(0,zero),key(1.5,zero),key(2.55,[-2,42,-2]),
      key(3.65,[-3,90,-4]),key(4.55,[-2.9166666666666665,101,-5]),
      key(5.13,[-3,82,-2]),key(6.45,zero),key(9,zero)
    ],
    RightArm:[key(0,zero),key(1.5,zero),key(3.65,[0,0,-13]),key(4.55,[0,0,-13]),key(6.45,zero),key(9,zero)],
    Neck:[key(0,zero),key(2,zero),key(3.62,[-11,0,0]),key(4.55,[-11,0,0]),key(5.9,zero),key(9,zero)]
  },
  fire:{
    LeftForeArm:hold([0,0,-56]),
    RightForeArm:hold([0,0,6]),
    LeftHand:hold([-83,-63,0]),
    RightHand:hold([-50,0,0])
  }
};
export const PRESET_REVISION=1;
// The fire routine has a randomized dwell time, including accelerated demo.
// Keep arrival and exit anchored to real seconds and stretch only the hold.
export function firePoseTime(elapsed,duration){
  if(!Number.isFinite(duration)||duration<=0)return 0;
  const t=Math.max(0,Math.min(duration,elapsed));
  const inTime=Math.min(1.44,duration*.34),outTime=Math.min(1.25,duration*.30);
  if(t<=inTime)return 1.44*t/inTime;
  if(t>=duration-outTime)return 18.75+1.25*(t-duration+outTime)/outTime;
  return 1.44+(18.75-1.44)*(t-inTime)/(duration-inTime-outTime);
}

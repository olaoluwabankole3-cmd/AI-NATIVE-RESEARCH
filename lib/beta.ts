export const version = "2026-12-18.1";
export const preferenceKey="converge.preference.v1";
export const positionKey="converge.mobileNavigationPosition";
export function rememberPosition(){
  try{return localStorage.getItem(preferenceKey)==="remember"}catch{return false}
}
export const preview=process.env.NEXT_PUBLIC_BETA_PREVIEW==="demo";
export const policies=["privacy","terms","cookies","refunds"] as const;
export function isPublicPath(path:string){
  return ["/","/beta","/privacy","/terms","/cookies","/refunds","/sign-in","/sign-up","/auth/callback","/forgot-password","/reset-password","/api/health","/api/ready","/api/account/delete","/about","/platform","/how-it-works","/contact","/ai-research","/for-organizations","/medical-intelligence"].includes(path);
}

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createCommunityAdminClient,getCommunityAccess } from "@/lib/community-access";

export const dynamic="force-dynamic";
type Params={params:Promise<{id:string}>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fields="id,community_id,title,objectives,material,position,covered,created_at,updated_at";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const field=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max+1):"";
async function authorize(id:string){
  if(!uuid.test(id))return {error:reply({error:"Invalid classroom."},400)};
  const auth=await createClient();
  const {data:{user}}=await auth.auth.getUser();
  if(!user)return {error:reply({error:"Sign in to continue."},401)};
  const admin=await createCommunityAdminClient();
  if(!admin)return {error:reply({error:"Classroom storage unavailable."},503)};
  const access=await getCommunityAccess(admin,id,user.id);
  if(access.error)return {error:reply({error:"Could not verify classroom access."},503)};
  if(!access.community||access.community.purpose!=="TRAINING")return {error:reply({error:"Classroom not found."},404)};
  if(!access.canParticipate)return {error:reply({error:"Approved classroom membership required."},403)};
  return {admin,user,canEdit:access.isOwner};
}
export async function GET(_request:Request,{params}:Params){
  const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
  const {data,error}=await ctx.admin!.from("training_modules").select(fields).eq("community_id",id).order("position").order("created_at").limit(201);
  if(error||!data||data.length>200)return reply({error:"Complete curriculum could not be loaded."},503);
  return reply({modules:data,canEdit:ctx.canEdit});
}
export async function POST(request:Request,{params}:Params){
  const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
  if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
  if(!ctx.canEdit)return reply({error:"Only the lecturer who owns this classroom can manage the syllabus."},403);
  const p=await request.json().catch(()=>null);
  if(!p||typeof p!=="object"||Array.isArray(p))return reply({error:"Invalid curriculum request."},400);
  const moduleId=field(p.moduleId,64),title=field(p.title,180),objectives=field(p.objectives,4000),material=field(p.material,12000);
  const position=p.position;
  if((moduleId&&!uuid.test(moduleId))||!title||title.length>180||!objectives||objectives.length>4000||material.length>12000||!Number.isInteger(position)||position<1||position>200||typeof p.covered!=="boolean")return reply({error:"Provide a title, objectives, valid module order and covered status."},400);
  const values={title,objectives,material,position,covered:p.covered,updated_at:new Date().toISOString()};
  const result=moduleId?await ctx.admin!.from("training_modules").update(values).eq("id",moduleId).eq("community_id",id).select(fields).maybeSingle():
    await ctx.admin!.from("training_modules").insert({...values,community_id:id,created_by:ctx.user!.id}).select(fields).single();
  if(result.error?.code==="23505")return reply({error:"That module number is already used."},409);
  if(result.error||!result.data)return reply({error:"Could not save this module."},503);
  return reply({module:result.data},moduleId?200:201);
}

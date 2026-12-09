import { groupCallHandlers } from "@/lib/group-call-handlers";

export const dynamic = "force-dynamic";
export const { GET, POST, DELETE } = groupCallHandlers("community");

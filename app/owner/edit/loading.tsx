import { PageSkeleton } from "@/components/Skeleton";

/** 이 화면을 받아 오는 동안 보여 주는 뼈대 (ADR-031). 어떤 화면에 뼈대가 있는지는 lib/skeleton.ts */
export default function Loading() {
  return <PageSkeleton view="storeEdit" />;
}

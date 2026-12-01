"use client";

import { useSearchParams } from "next/navigation";
import { createContext, useContext } from "react";
import { categoryById } from "@/lib/categories";
import { BottomNav } from "./BottomNav";
import { StoreListHead } from "./StoreListHead";

/**
 * 뼈대가 어느 주소의 화면을 대신하고 있는가.
 * 화면의 loading.tsx 로 뜬 뼈대는 주소가 이미 그 화면이라 비워 둔다(null).
 * 화면을 옮기기 시작하자마자 지금 화면 위에 미리 띄운 뼈대(components/NavLoading)는 주소가 아직 바뀌기 전이라, 가는 주소를 여기로 알려 준다
 */
export const SkeletonTarget = createContext<{ pathname: string; search: string } | null>(null);

/**
 * 가게 목록 뼈대의 머리. 제목과 고른 카테고리는 주소(?cat=)만 보면 알 수 있어서,
 * 목록을 받아 오기 전에도 실제 화면과 같은 머리를 그린다 (카테고리가 없으면 "전체 가게")
 */
export function SkeletonStoreListHead({ title }: { title: string }) {
  const target = useContext(SkeletonTarget);
  const here = useSearchParams();
  const cat = (target ? new URLSearchParams(target.search) : here).get("cat");
  const category = categoryById(cat ?? undefined);
  return <StoreListHead title={category?.name ?? title} current={category?.id ?? "all"} />;
}

/** 뼈대의 아래 탭 줄: 가는 화면의 탭이 켜져 있다 */
export function SkeletonBottomNav() {
  const target = useContext(SkeletonTarget);
  return <BottomNav at={target?.pathname} />;
}

import { Suspense } from "react";
import { MatchScreen } from "@/components/catalog";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<main>Loading seats…</main>}>
      <MatchScreen id={(await params).id} browse />
    </Suspense>
  );
}

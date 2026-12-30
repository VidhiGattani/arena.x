import { MatchScreen } from "@/components/catalog";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <MatchScreen id={(await params).id} />;
}


"use client";

import { useSearchParams } from "next/navigation";

import SearchClient from "@/app/search/SearchClient";

export default function SearchClientWrapper() {
  const searchParams = useSearchParams();
  const city = searchParams.get("city") ?? "Any";

  return <SearchClient initialCity={city} />;
}

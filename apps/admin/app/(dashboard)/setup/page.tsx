import { Suspense } from "react";
import { SetupPage } from "@/components/setup/setup-page";

export default function Page() {
  return (
    <Suspense>
      <SetupPage />
    </Suspense>
  );
}

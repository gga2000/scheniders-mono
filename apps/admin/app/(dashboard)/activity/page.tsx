import { Suspense } from "react";
import { ActivityLog } from "@/components/activity/activity-log";

/** The Activity log. Its filters are read from the address, which a static page reads inside Suspense. */
export default function ActivityLogPage() {
  return (
    <Suspense>
      <ActivityLog />
    </Suspense>
  );
}
